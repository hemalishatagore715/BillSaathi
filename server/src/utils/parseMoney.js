const MISSING_STRINGS = new Set([
  '',
  'null',
  'none',
  'n/a',
  'na',
  'not available',
  'not shown',
  'not specified',
  'not applicable',
  'unknown',
  '-',
  '--',
  '—',
]);

/**
 * Round monetary values to 2 decimal places without IEEE-754 drift.
 */
export function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Format INR cleanly for server-side explanation strings (e.g. ₹189, ₹1,299.50).
 */
export function formatInr(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '₹—';
  }
  const rounded = roundMoney(value);
  const hasDecimals = Math.abs(rounded - Math.round(rounded)) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

/**
 * Safely parse a monetary value.
 * - Treats missing/empty/NA strings and null/undefined as null (never 0).
 * - Strips INR currency symbols, "Rs.", "INR", commas, and surrounding whitespace.
 * - Rejects negative amounts, NaN, Infinity, and arbitrary non-numeric strings.
 *
 * Returns { ok: boolean, value: number | null, error?: string }.
 */
export function parseMoney(raw, { fieldLabel = 'Amount', allowZeroLiteral = false } = {}) {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { ok: false, value: null, error: `${fieldLabel} must be a finite number.` };
    }
    if (raw < 0) {
      return { ok: false, value: null, error: `${fieldLabel} cannot be negative.` };
    }
    return { ok: true, value: roundMoney(raw) };
  }

  if (typeof raw === 'boolean') {
    return { ok: false, value: null, error: `${fieldLabel} must be a valid amount.` };
  }

  if (typeof raw !== 'string') {
    return { ok: false, value: null, error: `${fieldLabel} must be a valid amount.` };
  }

  const trimmed = raw.trim();
  const lowered = trimmed.toLowerCase();

  if (MISSING_STRINGS.has(lowered)) {
    return { ok: true, value: null };
  }

  if (allowZeroLiteral && (lowered === 'free' || lowered === 'waived' || lowered === '₹0 free')) {
    return { ok: true, value: 0, normalizedFromLiteral: trimmed };
  }

  // Strip currency prefixes/markers and thousand-separator commas
  const cleaned = trimmed
    .replace(/^(?:inr|rs\.?|rupees?)\s*/i, '')
    .replace(/₹/g, '')
    .replace(/,/g, '')
    .replace(/\s*(?:inr|rs\.?|rupees?)$/i, '')
    .trim();

  if (!cleaned) {
    return { ok: true, value: null };
  }

  if (cleaned.startsWith('-') || /^\([\d.]+\)$/.test(cleaned)) {
    return { ok: false, value: null, error: `${fieldLabel} cannot be negative.` };
  }

  if (!/^\d+(?:\.\d{1,4})?$/.test(cleaned)) {
    return {
      ok: false,
      value: null,
      error: `${fieldLabel} ("${trimmed}") is not a valid non-negative amount.`,
    };
  }

  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return { ok: false, value: null, error: `${fieldLabel} must be a valid non-negative number.` };
  }

  return { ok: true, value: roundMoney(numeric) };
}
