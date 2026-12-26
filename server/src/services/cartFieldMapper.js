import { parseMoney } from '../utils/parseMoney.js';

/**
 * Canonical key alias table.
 * Because saved Sarvam extraction configuration 01a2a98c-4337-74eb-9b30-26bf75db2739
 * may define snake_case, camelCase, or human-readable labels, keys are normalized
 * (lowercased, non-alphanumerics stripped) before matching.
 *
 * Missing fields ALWAYS remain null — never auto-converted to 0.
 * Unmatched keys are returned in `unmappedFields` so nothing from Sarvam is lost.
 */
const CANONICAL_ALIASES = {
  originalItemsTotal: [
    'originalitemstotal',
    'originalitemtotal',
    'originalsubtotal',
    'mrptotal',
    'itemmrptotal',
    'itemsmrp',
    'mrpsubtotal',
    'originalcartvalue',
    'originalcarttotal',
    'itemtotalbeforeddiscount',
    'itemtotalbeforediscount',
    'beforediscounttotal',
    'subtotalmrp',
  ],
  discountedItemsTotal: [
    'discounteditemstotal',
    'discounteditemtotal',
    'discountedsubtotal',
    'itemstotal',
    'itemtotal',
    'cartsubtotal',
    'itemsubtotal',
    'subtotal',
    'discountedcartvalue',
    'discountedcarttotal',
    'afterdiscounttotal',
    'sellingpricetotal',
  ],
  grandTotal: [
    'grandtotal',
    'totalpayable',
    'amountpayable',
    'topay',
    'billtotal',
    'finaltotal',
    'netpayable',
    'payableamount',
    'currenttotal',
    'ordergrandtotal',
    'checkouttotal',
    'totalamount',
    'total',
  ],
  deliveryCharge: [
    'deliverycharge',
    'deliveryfee',
    'shippingcharge',
    'shippingfee',
    'deliverycharges',
    'deliveryfees',
    'deliverypartnerfee',
    'deliverycost',
  ],
  handlingCharge: [
    'handlingcharge',
    'handlingfee',
    'platformfee',
    'handlingcharges',
    'handlingandplatformfee',
    'packagingandhandlingfee',
    'conveniencefee',
    'servicefee',
  ],
  surgeCharge: [
    'surgecharge',
    'surgefee',
    'rainfee',
    'peakhourfee',
    'highdemandcharge',
    'smallcartsurge',
    'surgecharges',
    'surcharge',
    'rainandsurgefee',
    'surge',
  ],
  otherFees: [
    'otherfees',
    'othercharges',
    'otherfee',
    'miscfees',
    'miscellaneousfees',
    'taxesandcharges',
    'taxesandfees',
    'smallcartfee',
    'packagingcharge',
    'packagingfee',
    'platformcharge',
    'gst',
    'tax',
    'tip',
  ],
  offerConditions: [
    'offerconditions',
    'offercondition',
    'offerterms',
    'offerdescription',
    'offers',
    'applicableoffers',
    'waivercondition',
    'waiverconditions',
    'promotionconditions',
    'promotext',
    'offertext',
    'condition',
    'conditions',
  ],
  surgeWaiverThreshold: [
    'surgewaiverthreshold',
    'surgewaiverminorder',
    'surgethreshold',
    'surgefreeabove',
    'minorderforsurgewaiver',
    'minimumcartforsurgewaiver',
    'surgewaiveramount',
    'freesurgethreshold',
    'nosurgethreshold',
  ],
  freeDeliveryThreshold: [
    'freedeliverythreshold',
    'freedeliveryminorder',
    'deliverywaiverthreshold',
    'deliveryfreeabove',
    'minorderforfreedelivery',
    'minimumcartforfreedelivery',
    'freedeliveryamount',
    'freeshippingthreshold',
  ],
  advertisedSavings: [
    'advertisedsavings',
    'totalsavings',
    'savings',
    'yousave',
    'yousaved',
    'savedamount',
    'discountamount',
    'totaldiscount',
    'claimedsavings',
  ],
};

const FEE_FIELDS = new Set(['deliveryCharge', 'handlingCharge', 'surgeCharge', 'otherFees']);

const ALIAS_TO_CANONICAL = new Map();
for (const [canonical, aliases] of Object.entries(CANONICAL_ALIASES)) {
  ALIAS_TO_CANONICAL.set(normalizeKey(canonical), canonical);
  for (const alias of aliases) {
    ALIAS_TO_CANONICAL.set(normalizeKey(alias), canonical);
  }
}

function normalizeKey(key) {
  return String(key || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Flatten nested result objects (keeping dotted paths) so grouped schemas
 * (e.g. { fees: { surge_charge: 30 } }) still map accurately without losing structure.
 */
function flattenLeaves(obj, annotationsObj, prefix = '') {
  const entries = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return entries;
  }

  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const annotationNode =
      annotationsObj && typeof annotationsObj === 'object' ? annotationsObj[key] : undefined;

    const isPlainNestedObject =
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      !('value' in value && ('confidence' in value || 'sources' in value));

    if (isPlainNestedObject) {
      entries.push(...flattenLeaves(value, annotationNode, path));
    } else {
      entries.push({
        key,
        path,
        value,
        annotation: annotationNode && typeof annotationNode === 'object' ? annotationNode : null,
      });
    }
  }
  return entries;
}

function formatOfferText(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || ['null', 'none', 'n/a', 'na', '-'].includes(trimmed.toLowerCase())) {
      return null;
    }
    return trimmed;
  }
  if (Array.isArray(raw)) {
    const parts = raw
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (item && typeof item === 'object') {
          return Object.values(item)
            .filter((v) => typeof v === 'string' || typeof v === 'number')
            .join(' — ')
            .trim();
        }
        return '';
      })
      .filter(Boolean);
    return parts.length > 0 ? parts.join(' | ') : null;
  }
  if (typeof raw === 'number') return String(raw);
  return null;
}

/**
 * Map Sarvam Document AI `result` and `annotations` objects into Cart Optimizer's
 * canonical 11-field schema.
 */
export function mapSarvamResultToCart(rawResult, rawAnnotations = {}) {
  const fields = {
    originalItemsTotal: null,
    discountedItemsTotal: null,
    grandTotal: null,
    deliveryCharge: null,
    handlingCharge: null,
    surgeCharge: null,
    otherFees: null,
    offerConditions: null,
    surgeWaiverThreshold: null,
    freeDeliveryThreshold: null,
    advertisedSavings: null,
  };

  const annotations = {};
  const fieldWarnings = [];
  const unmappedFields = {};
  const matchedPaths = {};

  if (!rawResult || typeof rawResult !== 'object' || Array.isArray(rawResult)) {
    return {
      fields,
      annotations,
      fieldWarnings: [
        'Sarvam returned no structured JSON object in `result`. Enter values manually or check the saved extraction configuration.',
      ],
      unmappedFields,
      matchedPaths,
      rawResult: rawResult ?? null,
    };
  }

  const leaves = flattenLeaves(rawResult, rawAnnotations);

  for (const leaf of leaves) {
    const canonical =
      ALIAS_TO_CANONICAL.get(normalizeKey(leaf.key)) ||
      ALIAS_TO_CANONICAL.get(normalizeKey(leaf.path));

    if (!canonical) {
      if (leaf.value !== null && leaf.value !== undefined && leaf.value !== '') {
        unmappedFields[leaf.path] = leaf.value;
      }
      continue;
    }

    // Extract value if Sarvam wrapped { value, confidence }
    const unwrappedValue =
      leaf.value !== null && typeof leaf.value === 'object' && !Array.isArray(leaf.value) && 'value' in leaf.value
        ? leaf.value.value
        : leaf.value;

    // Avoid overwriting an already populated canonical field with null
    if (fields[canonical] !== null && (unwrappedValue === null || unwrappedValue === undefined || unwrappedValue === '')) {
      continue;
    }

    // If two distinct keys map to the same canonical field and both have values, keep the first
    // and place the extra key into unmappedFields so nothing is silently discarded.
    if (fields[canonical] !== null && unwrappedValue !== null && unwrappedValue !== undefined && unwrappedValue !== '') {
      unmappedFields[leaf.path] = unwrappedValue;
      fieldWarnings.push(
        `Multiple extracted fields matched "${canonical}". Kept "${matchedPaths[canonical]}"; review "${leaf.path}" (${String(unwrappedValue)}).`
      );
      continue;
    }

    const normalizedAnnotation = leaf.annotation
      ? {
          confidence:
            typeof leaf.annotation.confidence === 'number' ? leaf.annotation.confidence : null,
          sources: Array.isArray(leaf.annotation.sources) ? leaf.annotation.sources : [],
          sourceKey: leaf.path,
        }
      : { confidence: null, sources: [], sourceKey: leaf.path };

    if (canonical === 'offerConditions') {
      const formatted = formatOfferText(unwrappedValue);
      fields.offerConditions = formatted;
      annotations.offerConditions = normalizedAnnotation;
      matchedPaths.offerConditions = leaf.path;
      continue;
    }

    const parsed = parseMoney(unwrappedValue, {
      fieldLabel: canonical,
      allowZeroLiteral: FEE_FIELDS.has(canonical),
    });

    if (!parsed.ok) {
      fields[canonical] = null;
      unmappedFields[leaf.path] = unwrappedValue;
      annotations[canonical] = normalizedAnnotation;
      matchedPaths[canonical] = leaf.path;
      fieldWarnings.push(
        `Could not parse "${leaf.path}" value (${String(unwrappedValue)}) as a non-negative amount; left blank for manual confirmation.`
      );
      continue;
    }

    if (parsed.normalizedFromLiteral) {
      fieldWarnings.push(
        `"${leaf.path}" was extracted as "${parsed.normalizedFromLiteral}" and normalized to ₹0. Confirm if accurate.`
      );
    }

    fields[canonical] = parsed.value;
    annotations[canonical] = normalizedAnnotation;
    matchedPaths[canonical] = leaf.path;
  }

  return {
    fields,
    annotations,
    fieldWarnings,
    unmappedFields,
    matchedPaths,
    rawResult,
  };
}
