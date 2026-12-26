import { parseMoney } from './parseMoney.js';

export const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg']);
export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg']);

export const FEE_KEYS = ['delivery', 'handling', 'surge', 'other'];

export const FEE_KEY_TO_FIELD = {
  delivery: 'deliveryCharge',
  handling: 'handlingCharge',
  surge: 'surgeCharge',
  other: 'otherFees',
};

export const FEE_LABELS = {
  delivery: 'Delivery charge',
  handling: 'Handling charge',
  surge: 'Surge charge',
  other: 'Other fees',
};

export const NUMERIC_FIELD_LABELS = {
  originalItemsTotal: 'Original items total',
  discountedItemsTotal: 'Discounted items total',
  grandTotal: 'Grand total',
  deliveryCharge: 'Delivery charge',
  handlingCharge: 'Handling charge',
  surgeCharge: 'Surge charge',
  otherFees: 'Other fees',
  surgeWaiverThreshold: 'Surge waiver threshold',
  freeDeliveryThreshold: 'Free delivery threshold',
  advertisedSavings: 'Advertised savings',
};

export const NUMERIC_FIELDS = Object.keys(NUMERIC_FIELD_LABELS);

/**
 * Verify PNG or JPEG file signature (magic bytes) so renamed non-image files are rejected.
 */
export function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return null;
  }

  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG signature: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

function normalizeBasis(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string') {
    return { ok: false, value: null, error: 'Threshold basis must be "discounted" or "original".' };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'discounted' || normalized === 'original') {
    return { ok: true, value: normalized };
  }
  return { ok: false, value: null, error: 'Threshold basis must be "discounted" or "original".' };
}

function normalizeWaivedFees(raw, label) {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, value: null, error: `${label} must be an array of fee keys.` };
  }
  const unique = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !FEE_KEYS.includes(item)) {
      return {
        ok: false,
        value: null,
        error: `${label} contains unsupported fee key "${String(item)}". Allowed: ${FEE_KEYS.join(', ')}.`,
      };
    }
    if (!unique.includes(item)) {
      unique.push(item);
    }
  }
  return { ok: true, value: unique };
}

/**
 * Validate and normalize an optimization request payload.
 * Never mutates missing numeric fields into 0.
 */
export function validateOptimizationInput(payload) {
  const errors = [];

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {
      ok: false,
      errors: [{ field: 'body', message: 'Request body must be a JSON object.' }],
      data: null,
    };
  }

  // Support either flat fields or nested { cart, confirmations }
  const source = payload.cart && typeof payload.cart === 'object' ? payload.cart : payload;
  const rawConfirmations =
    payload.confirmations && typeof payload.confirmations === 'object'
      ? payload.confirmations
      : {};

  const cart = {};
  for (const field of NUMERIC_FIELDS) {
    const parsed = parseMoney(source[field], { fieldLabel: NUMERIC_FIELD_LABELS[field] });
    if (!parsed.ok) {
      errors.push({ field, message: parsed.error });
      cart[field] = null;
    } else {
      cart[field] = parsed.value;
    }
  }

  if (source.offerConditions === null || source.offerConditions === undefined) {
    cart.offerConditions = null;
  } else if (typeof source.offerConditions === 'string') {
    const trimmed = source.offerConditions.trim();
    cart.offerConditions = trimmed.length > 0 ? trimmed.slice(0, 2000) : null;
  } else {
    errors.push({
      field: 'offerConditions',
      message: 'Offer conditions must be text or null.',
    });
    cart.offerConditions = null;
  }

  const thresholdBasis = normalizeBasis(rawConfirmations.thresholdBasis);
  if (!thresholdBasis.ok) {
    errors.push({ field: 'confirmations.thresholdBasis', message: thresholdBasis.error });
  }

  const surgeThresholdBasis = normalizeBasis(rawConfirmations.surgeThresholdBasis);
  if (!surgeThresholdBasis.ok) {
    errors.push({
      field: 'confirmations.surgeThresholdBasis',
      message: surgeThresholdBasis.error,
    });
  }

  const deliveryThresholdBasis = normalizeBasis(rawConfirmations.deliveryThresholdBasis);
  if (!deliveryThresholdBasis.ok) {
    errors.push({
      field: 'confirmations.deliveryThresholdBasis',
      message: deliveryThresholdBasis.error,
    });
  }

  const surgeWaivedFees = normalizeWaivedFees(
    rawConfirmations.surgeWaivedFees,
    'Surge waived fees'
  );
  if (!surgeWaivedFees.ok) {
    errors.push({ field: 'confirmations.surgeWaivedFees', message: surgeWaivedFees.error });
  }

  const deliveryWaivedFees = normalizeWaivedFees(
    rawConfirmations.deliveryWaivedFees,
    'Delivery waived fees'
  );
  if (!deliveryWaivedFees.ok) {
    errors.push({ field: 'confirmations.deliveryWaivedFees', message: deliveryWaivedFees.error });
  } else if (
    Array.isArray(deliveryWaivedFees.value) &&
    deliveryWaivedFees.value.includes('surge')
  ) {
    errors.push({
      field: 'confirmations.deliveryWaivedFees',
      message: 'A surge charge waiver cannot be assigned to a free delivery rule.',
    });
  } else if (
    Array.isArray(deliveryWaivedFees.value) &&
    deliveryWaivedFees.value.some((k) => k !== 'delivery')
  ) {
    errors.push({
      field: 'confirmations.deliveryWaivedFees',
      message: 'A free delivery rule can only waive the delivery charge.',
    });
  }

  const assumeMissingFeesZero = rawConfirmations.assumeMissingFeesZero === true;

  if (errors.length > 0) {
    return { ok: false, errors, data: null };
  }

  return {
    ok: true,
    errors: [],
    data: {
      cart,
      confirmations: {
        thresholdBasis: thresholdBasis.value,
        surgeThresholdBasis: surgeThresholdBasis.value,
        deliveryThresholdBasis: deliveryThresholdBasis.value,
        surgeWaivedFees: surgeWaivedFees.value,
        deliveryWaivedFees: deliveryWaivedFees.value,
        assumeMissingFeesZero,
      },
    },
  };
}
