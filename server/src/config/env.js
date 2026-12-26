import dotenv from 'dotenv';

dotenv.config();

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number.parseInt(String(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const DEFAULT_SARVAM_CONFIG_ID = '01a2a98c-4337-74eb-9b30-26bf75db2739';
export const DEFAULT_SARVAM_BASE_URL = 'https://api.sarvam.ai';

export function getEnvConfig() {
  const apiKey = (process.env.SARVAM_API_KEY || '').trim();
  const isPlaceholder =
    !apiKey ||
    apiKey.toLowerCase().includes('your_sarvam_api') ||
    apiKey.toLowerCase().includes('replace_me');

  const uploadModeRaw = (process.env.SARVAM_UPLOAD_MODE || 'presigned').trim().toLowerCase();
  const uploadMode = uploadModeRaw === 'direct' ? 'direct' : 'presigned';

  const maxUploadMb = parsePositiveInt(process.env.MAX_UPLOAD_MB, 10);

  return {
    port: parsePositiveInt(process.env.PORT, 3001),
    corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    maxUploadMb,
    maxUploadBytes: maxUploadMb * 1024 * 1024,
    sarvam: {
      apiKey: isPlaceholder ? '' : apiKey,
      configured: !isPlaceholder,
      configId: (process.env.SARVAM_CONFIG_ID || DEFAULT_SARVAM_CONFIG_ID).trim(),
      baseUrl: (process.env.SARVAM_BASE_URL || DEFAULT_SARVAM_BASE_URL).trim().replace(/\/+$/, ''),
      uploadMode,
      language: (process.env.SARVAM_LANGUAGE || '').trim() || null,
      mode: (process.env.SARVAM_MODE || '').trim() || null,
      requestTimeoutMs: parsePositiveInt(process.env.SARVAM_REQUEST_TIMEOUT_MS, 20000),
      pollIntervalMs: parsePositiveInt(process.env.SARVAM_POLL_INTERVAL_MS, 2000),
      maxPollAttempts: parsePositiveInt(process.env.SARVAM_MAX_POLL_ATTEMPTS, 30),
      totalTimeoutMs: parsePositiveInt(process.env.SARVAM_TOTAL_TIMEOUT_MS, 90000),
    },
  };
}
