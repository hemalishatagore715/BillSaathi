export const ALLOWED_TYPES = ['image/png', 'image/jpeg'];
export const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg'];
export const DEFAULT_MAX_UPLOAD_MB = 10;

export function validateScreenshotFile(file, maxMb = DEFAULT_MAX_UPLOAD_MB) {
  if (!file) {
    return 'Please select a screenshot file.';
  }

  const name = (file.name || '').toLowerCase();
  const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));
  const hasValidType = ALLOWED_TYPES.includes(file.type);

  if (!hasValidType || !hasValidExt) {
    return 'Unsupported file format. Please upload a PNG, JPG, or JPEG screenshot.';
  }

  if (file.size <= 0) {
    return 'The selected file is empty. Please choose a valid screenshot.';
  }

  if (file.size > maxMb * 1024 * 1024) {
    return `File is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum allowed size is ${maxMb} MB.`;
  }

  return null;
}

export const EMPTY_FORM_FIELDS = {
  originalItemsTotal: '',
  discountedItemsTotal: '',
  grandTotal: '',
  deliveryCharge: '',
  handlingCharge: '',
  surgeCharge: '',
  otherFees: '',
  offerConditions: '',
  surgeWaiverThreshold: '',
  freeDeliveryThreshold: '',
  advertisedSavings: '',
};

export const EMPTY_CONFIRMATIONS = {
  thresholdBasis: null,
  surgeThresholdBasis: null,
  deliveryThresholdBasis: null,
  surgeWaivedFees: null,
  deliveryWaivedFees: null,
  assumeMissingFeesZero: false,
};

export const NUMERIC_FIELD_KEYS = [
  'originalItemsTotal',
  'discountedItemsTotal',
  'grandTotal',
  'deliveryCharge',
  'handlingCharge',
  'surgeCharge',
  'otherFees',
  'surgeWaiverThreshold',
  'freeDeliveryThreshold',
  'advertisedSavings',
];

export const FIELD_META = {
  originalItemsTotal: { label: 'Original items total', group: 'totals', placeholder: 'e.g. 240' },
  discountedItemsTotal: { label: 'Discounted items total', group: 'totals', placeholder: 'e.g. 189' },
  grandTotal: { label: 'Grand total (payable)', group: 'totals', placeholder: 'e.g. 233' },
  deliveryCharge: { label: 'Delivery charge', group: 'fees', placeholder: 'e.g. 25' },
  handlingCharge: { label: 'Handling charge', group: 'fees', placeholder: 'e.g. 14' },
  surgeCharge: { label: 'Surge charge', group: 'fees', placeholder: 'e.g. 30' },
  otherFees: { label: 'Other fees', group: 'fees', placeholder: 'e.g. 5' },
  surgeWaiverThreshold: { label: 'Surge waiver threshold', group: 'offers', placeholder: 'e.g. 499' },
  freeDeliveryThreshold: { label: 'Free delivery threshold', group: 'offers', placeholder: 'e.g. 499' },
  advertisedSavings: { label: 'Advertised savings', group: 'offers', placeholder: 'e.g. 51' },
};

export const FEE_OPTIONS = [
  { key: 'delivery', label: 'Delivery charge', field: 'deliveryCharge' },
  { key: 'handling', label: 'Handling charge', field: 'handlingCharge' },
  { key: 'surge', label: 'Surge charge', field: 'surgeCharge' },
  { key: 'other', label: 'Other fees', field: 'otherFees' },
];

export function fieldsFromApiToForm(apiFields = {}) {
  const form = { ...EMPTY_FORM_FIELDS };
  for (const key of NUMERIC_FIELD_KEYS) {
    const val = apiFields[key];
    form[key] = val === null || val === undefined ? '' : String(val);
  }
  form.offerConditions =
    apiFields.offerConditions === null || apiFields.offerConditions === undefined
      ? ''
      : String(apiFields.offerConditions);
  return form;
}

export function formToOptimizationCart(formFields) {
  const cart = {};
  const fieldErrors = {};

  for (const key of NUMERIC_FIELD_KEYS) {
    const raw = (formFields[key] ?? '').toString().trim();
    if (raw === '') {
      cart[key] = null;
      continue;
    }
    const cleaned = raw.replace(/₹/g, '').replace(/,/g, '').trim();
    const num = Number(cleaned);
    if (!Number.isFinite(num) || !/^-?\d+(?:\.\d{1,4})?$/.test(cleaned)) {
      fieldErrors[key] = 'Enter a valid number.';
      cart[key] = null;
    } else if (num < 0) {
      fieldErrors[key] = 'Price cannot be negative.';
      cart[key] = num;
    } else {
      cart[key] = Math.round((num + Number.EPSILON) * 100) / 100;
    }
  }

  const offerText = (formFields.offerConditions ?? '').toString().trim();
  cart.offerConditions = offerText ? offerText : null;

  return { cart, fieldErrors };
}
