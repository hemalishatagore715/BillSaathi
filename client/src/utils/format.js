export function formatInr(value, { signed = false, empty = 'Missing' } = {}) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    return empty;
  }
  const num = Number(value);
  const abs = Math.abs(num);
  const hasDecimals = Math.abs(abs - Math.round(abs)) > 0.001;
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  });

  if (signed) {
    if (num > 0) return `+₹${formatted}`;
    if (num < 0) return `−₹${formatted}`;
    return `₹0`;
  }
  return num < 0 ? `−₹${formatted}` : `₹${formatted}`;
}

export function formatConfidence(confidence) {
  if (typeof confidence !== 'number' || !Number.isFinite(confidence)) return null;
  const pct = Math.round(confidence * 100);
  return `${pct}%`;
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
