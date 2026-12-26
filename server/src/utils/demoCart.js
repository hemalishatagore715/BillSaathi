/**
 * Clearly labelled Demo Mode sample cart matching the exact specification example.
 * Used ONLY when a user explicitly launches Demo Mode — never as an error fallback.
 *
 * Missing fields remain null (never silently defaulted to 0).
 */
export const DEMO_CART_SAMPLE = {
  isDemo: true,
  label: 'Sample Cart — Surge Fee Waiver Trap',
  description:
    'Illustrative quick-commerce cart where adding ₹310 of items unlocks a ₹30 surge waiver, increasing total spend by ₹280.',
  fields: {
    originalItemsTotal: null,
    discountedItemsTotal: 189,
    grandTotal: 233,
    deliveryCharge: null,
    handlingCharge: 14,
    surgeCharge: 30,
    otherFees: null,
    offerConditions: 'Add items worth ₹499 or more to waive the surge charge.',
    surgeWaiverThreshold: 499,
    freeDeliveryThreshold: null,
    advertisedSavings: null,
  },
  confirmations: {
    thresholdBasis: 'discounted',
    surgeThresholdBasis: 'discounted',
    deliveryThresholdBasis: null,
    surgeWaivedFees: ['surge'],
    deliveryWaivedFees: null,
    assumeMissingFeesZero: false,
  },
  annotations: {},
  rawResult: null,
  unmappedFields: {},
};
