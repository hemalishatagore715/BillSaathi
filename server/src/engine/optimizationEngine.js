import { formatInr, roundMoney } from '../utils/parseMoney.js';
import {
  FEE_KEY_TO_FIELD,
  FEE_KEYS,
  FEE_LABELS,
  NUMERIC_FIELD_LABELS,
  validateOptimizationInput,
} from '../utils/validation.js';

function formatFeeNames(feeKeys) {
  const names = feeKeys.map((k) => FEE_LABELS[k].toLowerCase());
  if (names.length === 0) return 'no fees';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/**
 * Deterministic Cart Optimizer engine.
 *
 * Rules:
 * - Missing fee fields (delivery, handling, surge, other) default to ₹0 for calculation,
 *   while preserving their original extracted value as `null` in `extractedFees` and listing
 *   them in `defaultedFeeFields`.
 * - Missing essential cart totals (items subtotal / grand total) are NEVER defaulted to ₹0.
 * - Missing or ₹0 offer thresholds never create an offer.
 * - A surge waiver can NEVER be assigned to a free delivery rule (validated upstream too).
 * - Only confirmed, applicable offers are evaluated.
 */
export function optimizeCart(payload) {
  const validated = validateOptimizationInput(payload);
  if (!validated.ok) {
    return {
      status: 'invalid_input',
      errors: validated.errors,
      missingFields: [],
      confirmationPrompts: [],
      warnings: [],
      defaultedFeeFields: [],
      extractedFees: {},
      effectiveFees: {},
      recommendation: null,
      scenarioA: null,
      scenarioB: null,
      candidateScenarios: [],
      offerEvaluations: [],
      excludedOffers: [],
      reconciliation: null,
      breakdown: [],
      explanation: {
        headline: 'Please fix invalid input values',
        summary: validated.errors.map((e) => e.message).join(' '),
      },
    };
  }

  const { cart, confirmations } = validated.data;
  const missingFields = [];
  const confirmationPrompts = [];
  const warnings = [];

  // Preserve original extracted fees (null stays null) and build effective fee map (null -> 0).
  const extractedFees = {};
  const effectiveFees = {};
  const defaultedFeeFields = [];
  let effectiveFeesTotal = 0;

  for (const feeKey of FEE_KEYS) {
    const fieldName = FEE_KEY_TO_FIELD[feeKey];
    const originalValue = cart[fieldName];
    extractedFees[feeKey] = originalValue;

    if (originalValue === null) {
      effectiveFees[feeKey] = 0;
      defaultedFeeFields.push(fieldName);
    } else {
      effectiveFees[feeKey] = originalValue;
      effectiveFeesTotal = roundMoney(effectiveFeesTotal + originalValue);
    }
  }

  const preferredItemsSubtotal =
    cart.discountedItemsTotal !== null ? cart.discountedItemsTotal : cart.originalItemsTotal;
  const preferredItemsLabel =
    cart.discountedItemsTotal !== null ? 'discounted items total' : 'original items total';

  // Never default essential cart totals to zero.
  if (cart.originalItemsTotal === null && cart.discountedItemsTotal === null) {
    missingFields.push('discountedItemsTotal');
    confirmationPrompts.push({
      code: 'missing_items_subtotal',
      field: 'discountedItemsTotal',
      message: 'Enter the discounted items total (or original items total) to calculate.',
    });
  }

  const currentTotal = cart.grandTotal;
  if (currentTotal === null) {
    missingFields.push('grandTotal');
    confirmationPrompts.push({
      code: 'missing_grand_total',
      field: 'grandTotal',
      message: 'Enter the grand total shown at checkout.',
    });
  }

  // Only treat strictly positive thresholds (> 0) as detected offers.
  // Missing (null) or ₹0 thresholds must never generate an offer.
  const rawOffers = [];

  if (cart.surgeWaiverThreshold !== null && cart.surgeWaiverThreshold > 0) {
    rawOffers.push({
      id: 'surge_waiver',
      label: 'Surge waiver',
      thresholdField: 'surgeWaiverThreshold',
      threshold: cart.surgeWaiverThreshold,
      basis: confirmations.surgeThresholdBasis ?? confirmations.thresholdBasis,
      waivedFees: confirmations.surgeWaivedFees,
      basisConfirmField: 'surgeThresholdBasis',
      waivedFeesConfirmField: 'surgeWaivedFees',
      allowedFeeKeys: FEE_KEYS,
      defaultFeeKey: 'surge',
    });
  }

  if (cart.freeDeliveryThreshold !== null && cart.freeDeliveryThreshold > 0) {
    rawOffers.push({
      id: 'free_delivery',
      label: 'Free delivery',
      thresholdField: 'freeDeliveryThreshold',
      threshold: cart.freeDeliveryThreshold,
      basis: confirmations.deliveryThresholdBasis ?? confirmations.thresholdBasis,
      waivedFees: confirmations.deliveryWaivedFees,
      basisConfirmField: 'deliveryThresholdBasis',
      waivedFeesConfirmField: 'deliveryWaivedFees',
      // A surge waiver can NEVER be assigned to a free delivery rule.
      allowedFeeKeys: ['delivery'],
      defaultFeeKey: 'delivery',
    });
  }

  // Separate applicable offers (have a positive target fee to waive) from excluded / non-applicable ones.
  const activeOffers = [];
  const excludedOffers = [];
  for (const offer of rawOffers) {
    const defaultFeeValue = roundMoney(effectiveFees[offer.defaultFeeKey] || 0);

    // If the user explicitly unchecked/excluded the fee waiver ([]), record it transparently
    // rather than silently claiming "No applicable fee-waiver offer found".
    if (Array.isArray(offer.waivedFees) && offer.waivedFees.length === 0) {
      if (defaultFeeValue > 0) {
        excludedOffers.push({
          id: offer.id,
          label: offer.label,
          threshold: offer.threshold,
          feeKey: offer.defaultFeeKey,
          feeAmount: defaultFeeValue,
          reason: 'excluded_by_user',
        });
        warnings.push(
          `${offer.label} (${formatInr(offer.threshold)}) is unchecked, so it was excluded from this comparison. Check "Waives ${formatFeeNames([offer.defaultFeeKey])} only" to include it.`
        );
      }
      continue;
    }

    const candidateFees = Array.isArray(offer.waivedFees)
      ? offer.waivedFees.filter((k) => offer.allowedFeeKeys.includes(k))
      : [offer.defaultFeeKey];

    const totalCandidateFeeValue = roundMoney(
      candidateFees.reduce((sum, feeKey) => sum + (effectiveFees[feeKey] || 0), 0)
    );

    // If the relevant fee is ₹0 (or missing -> assumed ₹0), this offer waives nothing.
    // Do not nag the user for confirmation on an offer with no active fee to waive.
    if (totalCandidateFeeValue <= 0) {
      continue;
    }

    activeOffers.push(offer);
  }

  // Require confirmation only for detected, applicable offers.
  for (const offer of activeOffers) {
    if (offer.basis === null) {
      confirmationPrompts.push({
        code: 'confirm_threshold_basis',
        offerId: offer.id,
        field: offer.basisConfirmField,
        message: `Confirm whether the ${offer.label.toLowerCase()} threshold (${formatInr(offer.threshold)}) applies to the discounted or original total.`,
      });
    } else {
      const basisField =
        offer.basis === 'original' ? 'originalItemsTotal' : 'discountedItemsTotal';
      if (cart[basisField] === null) {
        if (!missingFields.includes(basisField)) {
          missingFields.push(basisField);
        }
        confirmationPrompts.push({
          code: 'missing_basis_subtotal',
          offerId: offer.id,
          field: basisField,
          message: `The ${offer.label.toLowerCase()} threshold uses the ${offer.basis} total, but ${NUMERIC_FIELD_LABELS[basisField].toLowerCase()} is missing.`,
        });
      }
    }

    if (offer.waivedFees === null) {
      confirmationPrompts.push({
        code: 'confirm_waived_fees',
        offerId: offer.id,
        field: offer.waivedFeesConfirmField,
        message: `Confirm that the ${offer.label.toLowerCase()} threshold (${formatInr(offer.threshold)}) waives the ${formatFeeNames([offer.defaultFeeKey])}.`,
      });
    }
  }

  const reconciliation = buildReconciliation({
    preferredItemsSubtotal,
    preferredItemsLabel,
    effectiveFeesTotal,
    currentTotal,
    defaultedFeeFields,
  });

  if (reconciliation.hasDiscrepancy) {
    warnings.push(
      `Calculated total (${formatInr(reconciliation.reconciledTotal)}) differs from grand total (${formatInr(currentTotal)}) by ${formatInr(Math.abs(reconciliation.difference))}. Check the amounts above.`
    );
  }

  if (confirmationPrompts.length > 0) {
    return {
      status: 'needs_confirmation',
      errors: [],
      missingFields: [...new Set(missingFields)],
      confirmationPrompts,
      warnings,
      defaultedFeeFields,
      extractedFees,
      effectiveFees,
      recommendation: null,
      scenarioA: null,
      scenarioB: null,
      candidateScenarios: [],
      offerEvaluations: [],
      excludedOffers,
      reconciliation,
      breakdown: [],
      explanation: {
        headline: 'Quick confirmation needed',
        summary: 'Confirm the highlighted details before calculating.',
      },
    };
  }

  // Evaluate each confirmed, applicable offer.
  const offerEvaluations = activeOffers.map((offer) => {
    const basisField =
      offer.basis === 'original' ? 'originalItemsTotal' : 'discountedItemsTotal';
    const currentBasisValue = cart[basisField];
    const gap = roundMoney(offer.threshold - currentBasisValue);
    const additionalRequired = gap > 0 ? gap : 0;
    const alreadyReached = gap <= 0;

    const nonZeroWaivedFeeKeys = (offer.waivedFees || []).filter(
      (feeKey) => offer.allowedFeeKeys.includes(feeKey) && (effectiveFees[feeKey] || 0) > 0
    );
    const waiverAmountIfSolo = roundMoney(
      nonZeroWaivedFeeKeys.reduce((sum, feeKey) => sum + effectiveFees[feeKey], 0)
    );

    if (alreadyReached && nonZeroWaivedFeeKeys.length > 0) {
      warnings.push(
        `Your cart already meets the ${formatInr(offer.threshold)} ${offer.label.toLowerCase()} threshold, but ${formatFeeNames(nonZeroWaivedFeeKeys)} (${formatInr(waiverAmountIfSolo)}) is still charged.`
      );
    }

    return {
      id: offer.id,
      label: offer.label,
      threshold: offer.threshold,
      basis: offer.basis,
      currentBasisValue,
      additionalRequired,
      alreadyReached,
      waivedFeeKeys: nonZeroWaivedFeeKeys,
      nonZeroWaivedFeeKeys,
      waiverAmountIfSolo,
      isActionable: !alreadyReached && waiverAmountIfSolo > 0,
    };
  });

  // Guard: waived fees cannot exceed the grand total.
  const allActionableFees = new Set();
  for (const offer of offerEvaluations) {
    if (offer.isActionable) {
      for (const feeKey of offer.nonZeroWaivedFeeKeys) {
        allActionableFees.add(feeKey);
      }
    }
  }

  const maxPossibleWaiver = roundMoney(
    [...allActionableFees].reduce((sum, feeKey) => sum + (effectiveFees[feeKey] || 0), 0)
  );
  if (maxPossibleWaiver > currentTotal) {
    return {
      status: 'invalid_input',
      errors: [
        {
          field: 'grandTotal',
          message: `Waived fees (${formatInr(maxPossibleWaiver)}) cannot exceed the grand total (${formatInr(currentTotal)}).`,
        },
      ],
      missingFields: [],
      confirmationPrompts: [],
      warnings,
      defaultedFeeFields,
      extractedFees,
      effectiveFees,
      recommendation: null,
      scenarioA: null,
      scenarioB: null,
      candidateScenarios: [],
      offerEvaluations,
      excludedOffers,
      reconciliation,
      breakdown: [],
      explanation: {
        headline: 'Fee values exceed grand total',
        summary: `The selected waived fees (${formatInr(maxPossibleWaiver)}) are higher than the grand total (${formatInr(currentTotal)}).`,
      },
    };
  }

  const scenarioA = {
    id: 'checkout_now',
    label: 'Checkout now',
    currentPayable: roundMoney(currentTotal),
    additionalItemsRequired: 0,
    feesWaived: 0,
    waivedFeeKeys: [],
    waivedFeeBreakdown: [],
    newPayable: roundMoney(currentTotal),
    netDifference: 0,
    extraSpending: 0,
    actualSavings: 0,
    knownFeesRemaining: effectiveFeesTotal,
    itemsPaidTotal: preferredItemsSubtotal !== null ? roundMoney(preferredItemsSubtotal) : null,
  };

  // Deduplicated candidate spend tiers from actionable offers.
  const candidateDeltas = [
    ...new Set(
      offerEvaluations
        .filter((offer) => offer.isActionable)
        .map((offer) => offer.additionalRequired)
    ),
  ].sort((a, b) => a - b);

  const candidateScenarios = candidateDeltas.map((delta, index) => {
    const unlockedOffers = offerEvaluations.filter(
      (offer) => offer.isActionable && offer.additionalRequired <= delta
    );

    const uniqueWaivedKeys = new Set();
    const waivedSources = {};
    for (const offer of unlockedOffers) {
      for (const feeKey of offer.nonZeroWaivedFeeKeys) {
        if (!uniqueWaivedKeys.has(feeKey)) {
          uniqueWaivedKeys.add(feeKey);
          waivedSources[feeKey] = [];
        }
        waivedSources[feeKey].push(offer.label);
      }
    }

    const waivedFeeKeys = [...uniqueWaivedKeys];
    const waivedFeeBreakdown = waivedFeeKeys.map((feeKey) => ({
      key: feeKey,
      label: FEE_LABELS[feeKey],
      amount: effectiveFees[feeKey],
      unlockedBy: waivedSources[feeKey],
    }));

    const feesWaived = roundMoney(
      waivedFeeBreakdown.reduce((sum, item) => sum + item.amount, 0)
    );
    const newPayable = roundMoney(currentTotal + delta - feesWaived);
    const netDifference = roundMoney(newPayable - currentTotal);
    const extraSpending = netDifference > 0 ? netDifference : 0;
    const actualSavings = netDifference < 0 ? roundMoney(Math.abs(netDifference)) : 0;
    const knownFeesRemaining = roundMoney(Math.max(0, effectiveFeesTotal - feesWaived));

    return {
      id: `tier_${index + 1}`,
      label:
        unlockedOffers.length === 1
          ? `Unlock ${unlockedOffers[0].label.toLowerCase()}`
          : `Unlock ${unlockedOffers.length} offers`,
      unlockedOfferIds: unlockedOffers.map((o) => o.id),
      unlockedOfferLabels: unlockedOffers.map((o) => o.label),
      triggerThresholds: unlockedOffers.map((o) => ({
        offerId: o.id,
        label: o.label,
        threshold: o.threshold,
        basis: o.basis,
      })),
      currentPayable: roundMoney(currentTotal),
      additionalItemsRequired: delta,
      feesWaived,
      waivedFeeKeys,
      waivedFeeBreakdown,
      newPayable,
      netDifference,
      extraSpending,
      actualSavings,
      isLowerCost: netDifference < 0,
      knownFeesRemaining,
      itemsPaidTotal:
        preferredItemsSubtotal !== null ? roundMoney(preferredItemsSubtotal + delta) : null,
      doubleCountPrevented:
        unlockedOffers.reduce((count, offer) => count + offer.nonZeroWaivedFeeKeys.length, 0) >
        waivedFeeKeys.length,
    };
  });

  let scenarioB = null;
  if (candidateScenarios.length > 0) {
    scenarioB = [...candidateScenarios].sort((a, b) => {
      if (a.newPayable !== b.newPayable) return a.newPayable - b.newPayable;
      return a.additionalItemsRequired - b.additionalItemsRequired;
    })[0];
  }

  let action = 'checkout_now';
  let reasonCode = 'no_applicable_offer';
  let label = 'Checkout now';
  let summary = '';

  if (!scenarioB) {
    const anyAlreadyReached = offerEvaluations.some((offer) => offer.alreadyReached);
    if (anyAlreadyReached) {
      reasonCode = 'threshold_already_reached';
      summary = `Your cart already meets the offer threshold. Checkout now for ${formatInr(scenarioA.currentPayable)}.`;
    } else if (excludedOffers.length > 0) {
      reasonCode = 'offer_excluded';
      const first = excludedOffers[0];
      summary = `The ${formatInr(first.threshold)} ${first.label.toLowerCase()} is currently unchecked, so it was not evaluated. Checkout now for ${formatInr(scenarioA.currentPayable)}.`;
    } else {
      reasonCode = 'no_applicable_offer';
      summary = `No applicable fee-waiver offer found. Checkout now for ${formatInr(scenarioA.currentPayable)}.`;
    }
  } else {
    const feePhrase = formatFeeNames(scenarioB.waivedFeeKeys);
    if (scenarioB.netDifference < 0) {
      action = 'add_items';
      reasonCode = 'lower_total_cost';
      label = 'Add items';
      summary = `Adding ${formatInr(scenarioB.additionalItemsRequired)} of items waives ${formatInr(scenarioB.feesWaived)} in ${feePhrase} and lowers your total by ${formatInr(scenarioB.actualSavings)}.`;
    } else if (scenarioB.netDifference === 0) {
      action = 'checkout_now';
      reasonCode = 'break_even';
      label = 'Checkout now';
      summary = `Adding ${formatInr(scenarioB.additionalItemsRequired)} of items waives ${formatInr(scenarioB.feesWaived)} in ${feePhrase}, leaving your total unchanged at ${formatInr(scenarioB.newPayable)}.`;
    } else {
      action = 'checkout_now';
      reasonCode = 'extra_spending_exceeds_waiver';
      label = 'Checkout now';
      summary = `Adding ${formatInr(scenarioB.additionalItemsRequired)} of items to waive a ${formatInr(scenarioB.feesWaived)} ${feePhrase} increases your total by ${formatInr(scenarioB.extraSpending)}.`;
    }
  }

  const breakdown = buildBreakdown({
    cart,
    effectiveFees,
    scenarioA,
    scenarioB,
    preferredItemsLabel,
  });

  return {
    status: 'complete',
    errors: [],
    missingFields: [],
    confirmationPrompts: [],
    warnings,
    defaultedFeeFields,
    extractedFees,
    effectiveFees,
    recommendation: {
      action,
      reasonCode,
      label,
      recommendedScenarioId: action === 'add_items' ? scenarioB.id : scenarioA.id,
      recommendedTotal: action === 'add_items' ? scenarioB.newPayable : scenarioA.currentPayable,
      netDifference: scenarioB ? scenarioB.netDifference : 0,
      extraSpending: scenarioB ? scenarioB.extraSpending : 0,
      actualSavings: scenarioB ? scenarioB.actualSavings : 0,
      feesAvoided: scenarioB ? scenarioB.feesWaived : 0,
      additionalSpendingRequired: scenarioB ? scenarioB.additionalItemsRequired : 0,
    },
    scenarioA,
    scenarioB,
    candidateScenarios,
    offerEvaluations,
    excludedOffers,
    reconciliation,
    breakdown,
    explanation: {
      headline: label,
      summary,
    },
  };
}

function buildReconciliation({
  preferredItemsSubtotal,
  preferredItemsLabel,
  effectiveFeesTotal,
  currentTotal,
  defaultedFeeFields,
}) {
  if (preferredItemsSubtotal === null || currentTotal === null) {
    return {
      preferredItemsSubtotal,
      preferredItemsLabel,
      knownFeesTotal: effectiveFeesTotal,
      reconciledTotal: null,
      grandTotal: currentTotal,
      difference: null,
      hasDiscrepancy: false,
      defaultedFeeFields,
    };
  }
  const reconciledTotal = roundMoney(preferredItemsSubtotal + effectiveFeesTotal);
  const difference = roundMoney(currentTotal - reconciledTotal);
  return {
    preferredItemsSubtotal,
    preferredItemsLabel,
    knownFeesTotal: effectiveFeesTotal,
    reconciledTotal,
    grandTotal: currentTotal,
    difference,
    hasDiscrepancy: Math.abs(difference) > 0.01,
    defaultedFeeFields,
  };
}

function buildBreakdown({ cart, effectiveFees, scenarioA, scenarioB, preferredItemsLabel }) {
  const steps = [];
  const itemsLabel =
    preferredItemsLabel === 'discounted items total'
      ? 'Discounted items total'
      : 'Original items total';
  const itemsValue =
    preferredItemsLabel === 'discounted items total'
      ? cart.discountedItemsTotal
      : cart.originalItemsTotal;

  if (itemsValue !== null) {
    steps.push({ id: 'items', label: itemsLabel, value: itemsValue, kind: 'base' });
  }

  for (const feeKey of FEE_KEYS) {
    if (effectiveFees[feeKey] > 0) {
      steps.push({
        id: `fee_${feeKey}`,
        label: FEE_LABELS[feeKey],
        value: effectiveFees[feeKey],
        kind: 'fee',
      });
    }
  }

  steps.push({
    id: 'total_a',
    label: 'Current total (Scenario A)',
    value: scenarioA.currentPayable,
    kind: 'total',
  });

  if (scenarioB) {
    steps.push({
      id: 'add_items',
      label: 'Additional items required',
      value: scenarioB.additionalItemsRequired,
      kind: 'add',
    });
    steps.push({
      id: 'fees_waived',
      label: 'Fees waived',
      value: -scenarioB.feesWaived,
      kind: 'waiver',
    });
    steps.push({
      id: 'total_b',
      label: 'Alternative total (Scenario B)',
      value: scenarioB.newPayable,
      kind: 'total',
    });
    steps.push({
      id: 'net',
      label:
        scenarioB.netDifference > 0
          ? 'Net extra spending'
          : scenarioB.netDifference < 0
            ? 'Net savings'
            : 'Net difference',
      value: scenarioB.netDifference,
      kind:
        scenarioB.netDifference < 0
          ? 'savings'
          : scenarioB.netDifference > 0
            ? 'cost'
            : 'neutral',
    });
  }

  return steps;
}
