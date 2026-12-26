import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { optimizeCart } from '../src/engine/optimizationEngine.js';
import { DEMO_CART_SAMPLE } from '../src/utils/demoCart.js';

describe('optimizeCart', () => {
  it('matches the exact sample cart (current ₹233, discounted ₹189, handling ₹14, surge ₹30, threshold ₹499)', () => {
    const result = optimizeCart({
      cart: DEMO_CART_SAMPLE.fields,
      confirmations: DEMO_CART_SAMPLE.confirmations,
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.recommendation.action, 'checkout_now');
    assert.equal(result.scenarioA.currentPayable, 233);
    assert.equal(result.scenarioB.additionalItemsRequired, 310);
    assert.equal(result.scenarioB.feesWaived, 30);
    assert.equal(result.scenarioB.newPayable, 513);
    assert.equal(result.scenarioB.netDifference, 280);
    assert.equal(result.scenarioB.extraSpending, 280);
    assert.equal(result.scenarioB.actualSavings, 0);
    assert.equal(result.reconciliation.hasDiscrepancy, false);

    // Original null fees remain null while effective fees default to 0.
    assert.equal(result.extractedFees.delivery, null);
    assert.equal(result.extractedFees.other, null);
    assert.equal(result.effectiveFees.delivery, 0);
    assert.equal(result.effectiveFees.other, 0);
    assert.ok(result.defaultedFeeFields.includes('deliveryCharge'));
    assert.ok(result.defaultedFeeFields.includes('otherFees'));
    assert.equal(result.defaultedFeeFields.includes('handlingCharge'), false);
  });

  it('defaults missing fees to ₹0 while keeping original extracted values as null', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 189,
        grandTotal: 233,
        handlingCharge: 14,
        surgeCharge: null,
        deliveryCharge: null,
        otherFees: null,
        surgeWaiverThreshold: 499,
      },
      confirmations: {},
    });

    // Since surgeCharge is missing (defaulted to ₹0), surge waiver is not applicable
    // and must not block the user asking for confirmation.
    assert.equal(result.status, 'complete');
    assert.equal(result.extractedFees.surge, null);
    assert.equal(result.effectiveFees.surge, 0);
    assert.equal(result.scenarioB, null);
    assert.equal(result.recommendation.action, 'checkout_now');
    // Also warns that 189 + 14 (203) != grandTotal (233) by ₹30.
    assert.equal(result.reconciliation.hasDiscrepancy, true);
    assert.equal(result.reconciliation.difference, 30);
    assert.ok(result.warnings.some((w) => /differs from grand total/i.test(w)));
  });

  it('never defaults essential cart totals to zero', () => {
    const missingGrandTotal = optimizeCart({
      cart: {
        discountedItemsTotal: 189,
        handlingCharge: 14,
        surgeCharge: 30,
        grandTotal: null,
      },
      confirmations: {},
    });
    assert.equal(missingGrandTotal.status, 'needs_confirmation');
    assert.ok(missingGrandTotal.missingFields.includes('grandTotal'));

    const missingSubtotal = optimizeCart({
      cart: {
        discountedItemsTotal: null,
        originalItemsTotal: null,
        grandTotal: 233,
      },
      confirmations: {},
    });
    assert.equal(missingSubtotal.status, 'needs_confirmation');
    assert.ok(missingSubtotal.missingFields.includes('discountedItemsTotal'));
  });

  it('never creates a free delivery offer when freeDeliveryThreshold is missing or ₹0', () => {
    for (const threshold of [null, 0]) {
      const result = optimizeCart({
        cart: {
          discountedItemsTotal: 200,
          grandTotal: 240,
          deliveryCharge: 40,
          freeDeliveryThreshold: threshold,
        },
        confirmations: {},
      });

      assert.equal(result.status, 'complete');
      assert.equal(result.offerEvaluations.length, 0);
      assert.equal(result.scenarioB, null);
      assert.equal(result.recommendation.action, 'checkout_now');
    }
  });

  it('never allows assigning a surge waiver to a free delivery rule', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 200,
        grandTotal: 270,
        deliveryCharge: 40,
        surgeCharge: 30,
        freeDeliveryThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        deliveryWaivedFees: ['surge'],
      },
    });

    assert.equal(result.status, 'invalid_input');
    assert.ok(result.errors.some((e) => /surge charge waiver cannot be assigned/i.test(e.message)));
  });

  it('does not silently drop a detected ₹499 surge waiver when unchecked (explains exclusion)', () => {
    const excluded = optimizeCart({
      cart: {
        discountedItemsTotal: 189,
        grandTotal: 233,
        handlingCharge: 14,
        surgeCharge: 30,
        surgeWaiverThreshold: 499,
      },
      confirmations: {
        surgeThresholdBasis: 'discounted',
        surgeWaivedFees: [],
      },
    });

    assert.equal(excluded.status, 'complete');
    assert.equal(excluded.recommendation.reasonCode, 'offer_excluded');
    assert.equal(excluded.excludedOffers.length, 1);
    assert.equal(excluded.excludedOffers[0].id, 'surge_waiver');
    assert.doesNotMatch(excluded.explanation.summary, /No applicable fee-waiver offer found/i);
    assert.match(excluded.explanation.summary, /unchecked/i);

    const confirmed = optimizeCart({
      cart: {
        discountedItemsTotal: 189,
        grandTotal: 233,
        handlingCharge: 14,
        surgeCharge: 30,
        surgeWaiverThreshold: 499,
      },
      confirmations: {
        surgeThresholdBasis: 'discounted',
        surgeWaivedFees: ['surge'],
      },
    });

    assert.equal(confirmed.status, 'complete');
    assert.equal(confirmed.recommendation.action, 'checkout_now');
    assert.equal(confirmed.scenarioB.newPayable, 513);
    assert.equal(confirmed.scenarioB.extraSpending, 280);
    assert.equal(confirmed.offerEvaluations.length, 1);
    assert.equal(confirmed.offerEvaluations[0].id, 'surge_waiver');
  });

  it('does not ask for confirmation when no offer is detected', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 300,
        grandTotal: 314,
        handlingCharge: 14,
      },
      confirmations: {},
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.confirmationPrompts.length, 0);
    assert.equal(result.recommendation.action, 'checkout_now');
    assert.equal(result.scenarioB, null);
  });

  it('recommends add_items when fee waiver exceeds additional items required', () => {
    const result = optimizeCart({
      cart: {
        originalItemsTotal: 520,
        discountedItemsTotal: 480,
        grandTotal: 530,
        deliveryCharge: 40,
        handlingCharge: 10,
        freeDeliveryThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        deliveryWaivedFees: ['delivery'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.recommendation.action, 'add_items');
    assert.equal(result.scenarioB.additionalItemsRequired, 19);
    assert.equal(result.scenarioB.feesWaived, 40);
    assert.equal(result.scenarioB.newPayable, 509);
    assert.equal(result.scenarioB.netDifference, -21);
    assert.equal(result.scenarioB.actualSavings, 21);
    assert.equal(result.recommendation.recommendedTotal, 509);
  });

  it('handles break-even clearly as checkout_now without overstating savings', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 469,
        grandTotal: 509,
        deliveryCharge: 30,
        handlingCharge: 10,
        freeDeliveryThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        deliveryWaivedFees: ['delivery'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.recommendation.action, 'checkout_now');
    assert.equal(result.recommendation.reasonCode, 'break_even');
    assert.equal(result.scenarioB.netDifference, 0);
  });

  it('uses originalItemsTotal when user confirms original basis', () => {
    const result = optimizeCart({
      cart: {
        originalItemsTotal: 480,
        discountedItemsTotal: 390,
        grandTotal: 440,
        deliveryCharge: 40,
        handlingCharge: 10,
        freeDeliveryThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'original',
        deliveryWaivedFees: ['delivery'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.scenarioB.additionalItemsRequired, 19);
    assert.equal(result.scenarioB.newPayable, 419);
    assert.equal(result.recommendation.action, 'add_items');
  });

  it('requests confirmation when an applicable detected offer is unconfirmed', () => {
    const ambiguous = optimizeCart({
      cart: {
        originalItemsTotal: 510,
        discountedItemsTotal: 400,
        grandTotal: 444,
        handlingCharge: 14,
        surgeCharge: 30,
        surgeWaiverThreshold: 499,
      },
      confirmations: {},
    });

    assert.equal(ambiguous.status, 'needs_confirmation');
    const codes = ambiguous.confirmationPrompts.map((p) => p.code);
    assert.ok(codes.includes('confirm_threshold_basis'));
    assert.ok(codes.includes('confirm_waived_fees'));
  });

  it('handles threshold already reached without suggesting extra purchases', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 550,
        grandTotal: 564,
        handlingCharge: 14,
        surgeCharge: 0,
        deliveryCharge: 0,
        surgeWaiverThreshold: 499,
        freeDeliveryThreshold: 299,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        surgeWaivedFees: ['surge'],
        deliveryWaivedFees: ['delivery'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.recommendation.action, 'checkout_now');
    assert.equal(result.scenarioB, null);
  });

  it('emits warning when threshold is already reached while fee is still charged', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 520,
        grandTotal: 550,
        surgeCharge: 30,
        surgeWaiverThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        surgeWaivedFees: ['surge'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.recommendation.reasonCode, 'threshold_already_reached');
    assert.ok(result.warnings.some((w) => /already meets/i.test(w)));
  });

  it('handles multiple fees and overlapping thresholds without double counting', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 450,
        grandTotal: 530,
        deliveryCharge: 40,
        surgeCharge: 30,
        handlingCharge: 10,
        freeDeliveryThreshold: 480,
        surgeWaiverThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        deliveryWaivedFees: ['delivery'],
        // Surge rule includes delivery too — delivery must still only be waived once.
        surgeWaivedFees: ['delivery', 'surge'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.candidateScenarios.length, 2);

    const tier2 = result.candidateScenarios[1];
    assert.equal(tier2.additionalItemsRequired, 49);
    assert.equal(tier2.feesWaived, 70);
    assert.equal(tier2.doubleCountPrevented, true);
    assert.equal(tier2.newPayable, 509);
    assert.equal(tier2.netDifference, -21);
    assert.equal(result.recommendation.action, 'add_items');
  });

  it('rejects negative prices, non-numeric strings, unknown fee keys, and fees > grand total', () => {
    assert.equal(
      optimizeCart({ cart: { discountedItemsTotal: -50, grandTotal: 100 } }).status,
      'invalid_input'
    );
    assert.equal(
      optimizeCart({ cart: { discountedItemsTotal: 'two hundred', grandTotal: 200 } }).status,
      'invalid_input'
    );
    assert.equal(
      optimizeCart({
        cart: {
          discountedItemsTotal: 200,
          grandTotal: 220,
          deliveryCharge: 20,
          freeDeliveryThreshold: 499,
        },
        confirmations: {
          thresholdBasis: 'discounted',
          deliveryWaivedFees: ['imaginary_fee'],
        },
      }).status,
      'invalid_input'
    );
    assert.equal(
      optimizeCart({
        cart: {
          discountedItemsTotal: 10,
          grandTotal: 20,
          surgeCharge: 50,
          surgeWaiverThreshold: 100,
        },
        confirmations: {
          thresholdBasis: 'discounted',
          surgeWaivedFees: ['surge'],
        },
      }).status,
      'invalid_input'
    );
  });

  it('handles decimal currency values cleanly without floating-point drift', () => {
    const result = optimizeCart({
      cart: {
        discountedItemsTotal: 498.1,
        grandTotal: 528.3,
        deliveryCharge: 29.9,
        handlingCharge: 0.3,
        freeDeliveryThreshold: 499,
      },
      confirmations: {
        thresholdBasis: 'discounted',
        deliveryWaivedFees: ['delivery'],
      },
    });

    assert.equal(result.status, 'complete');
    assert.equal(result.scenarioB.additionalItemsRequired, 0.9);
    assert.equal(result.scenarioB.newPayable, 499.3);
    assert.equal(result.scenarioB.netDifference, -29);
  });
});
