import crypto from 'node:crypto';

const TERMINAL_STATES = new Set([
  'completed',
  'partially_completed',
  'failed',
  'rejected',
  'cancelled',
]);

const SUCCESS_STATES = new Set(['completed', 'partially_completed']);

export class SarvamApiError extends Error {
  constructor(message, { code = 'UPSTREAM_ERROR', httpStatus = 502, jobId = null, details = null } = {}) {
    super(message);
    this.name = 'SarvamApiError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.jobId = jobId;
    this.details = details;
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeMessage(message, secret) {
  const text = String(message || 'Unexpected Sarvam API error.');
  if (secret && secret.length > 0) {
    return text.split(secret).join('[REDACTED]');
  }
  return text;
}

function extractUpstreamErrorMessage(payload, fallbackText) {
  if (payload && typeof payload === 'object') {
    if (typeof payload.detail === 'string') return payload.detail;
    if (payload.detail && typeof payload.detail === 'object') {
      if (typeof payload.detail.message === 'string') return payload.detail.message;
      if (typeof payload.detail.error === 'string') return payload.detail.error;
    }
    if (payload.error && typeof payload.error === 'object' && typeof payload.error.message === 'string') {
      return payload.error.message;
    }
    if (typeof payload.error === 'string') return payload.error;
    if (typeof payload.message === 'string') return payload.message;
  }
  if (fallbackText && fallbackText.trim().length > 0) {
    return fallbackText.trim().slice(0, 300);
  }
  return 'Upstream request failed.';
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs, secret) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new SarvamApiError(
        `Request to Sarvam Document AI timed out after ${Math.round(timeoutMs / 1000)}s.`,
        { code: 'JOB_TIMEOUT', httpStatus: 504 }
      );
    }
    throw new SarvamApiError(
      `Network error communicating with Sarvam Document AI: ${sanitizeMessage(err?.message, secret)}`,
      { code: 'NETWORK_ERROR', httpStatus: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readResponseBody(response) {
  const contentType = response.headers?.get?.('content-type') || '';
  const text = await response.text();
  if (contentType.includes('application/json')) {
    try {
      return { json: JSON.parse(text), text };
    } catch {
      return { json: null, text };
    }
  }
  try {
    return { json: JSON.parse(text), text };
  } catch {
    return { json: null, text };
  }
}

function mapHttpStatus(upstreamStatus) {
  if (upstreamStatus === 401 || upstreamStatus === 403) return 502;
  if (upstreamStatus === 402) return 402;
  if (upstreamStatus === 413) return 413;
  if (upstreamStatus === 429) return 429;
  if (upstreamStatus === 400 || upstreamStatus === 422) return 422;
  return 502;
}

/**
 * Create a Sarvam Document AI Extract client implementing the documented async workflow:
 *   1. POST /doc-ai/v1/job/upload        (presigned slot creation)
 *   2. PUT  <presigned storage url>      (binary upload; NEVER sends api-subscription-key)
 *   3. POST /doc-ai/v1/job/extract       (multipart form-data with upload_ids + config_id)
 *   4. GET  /doc-ai/v1/job/{id}/status   (bounded polling until terminal state)
 *   5. GET  /doc-ai/v1/job/{id}/results  (fetch extracted JSON + annotations)
 *
 * Also supports uploadMode === 'direct' (skipping steps 1-2 and sending multipart `file`
 * straight to POST /doc-ai/v1/job/extract), which is documented for files up to 100 MiB.
 */
export function createSarvamClient(config, { fetchImpl = globalThis.fetch, sleepImpl = defaultSleep } = {}) {
  const {
    apiKey,
    configured,
    configId,
    baseUrl,
    uploadMode = 'presigned',
    language = null,
    mode = null,
    requestTimeoutMs = 20000,
    pollIntervalMs = 2000,
    maxPollAttempts = 30,
    totalTimeoutMs = 90000,
  } = config;

  function ensureConfigured() {
    if (!configured || !apiKey) {
      throw new SarvamApiError(
        'Sarvam API key is not configured on the server. Set SARVAM_API_KEY in server/.env to run live extraction.',
        { code: 'NOT_CONFIGURED', httpStatus: 503 }
      );
    }
    if (!configId) {
      throw new SarvamApiError(
        'Sarvam extraction configuration ID is missing. Set SARVAM_CONFIG_ID in server/.env.',
        { code: 'NOT_CONFIGURED', httpStatus: 503 }
      );
    }
  }

  function remainingBudgetMs(deadlineAt) {
    const remaining = deadlineAt - Date.now();
    if (remaining <= 0) {
      throw new SarvamApiError(
        `Sarvam extraction timed out after ${Math.round(totalTimeoutMs / 1000)}s.`,
        { code: 'JOB_TIMEOUT', httpStatus: 504 }
      );
    }
    return Math.min(requestTimeoutMs, remaining);
  }

  async function createUploadSlot({ filename, contentType, deadlineAt }) {
    const endpoint = `${baseUrl}/doc-ai/v1/job/upload`;
    const response = await fetchWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content_type: contentType,
          filename: String(filename || 'cart-screenshot.png').slice(0, 255),
        }),
      },
      remainingBudgetMs(deadlineAt),
      apiKey
    );

    const { json, text } = await readResponseBody(response);
    if (!response.ok) {
      const upstreamMsg = sanitizeMessage(extractUpstreamErrorMessage(json, text), apiKey);
      throw new SarvamApiError(
        `Failed to create Sarvam upload slot (HTTP ${response.status}): ${upstreamMsg}`,
        { code: 'UPLOAD_SLOT_FAILED', httpStatus: mapHttpStatus(response.status) }
      );
    }

    if (!json?.upload_id || !json?.url) {
      throw new SarvamApiError(
        'Sarvam upload slot response did not include upload_id and url.',
        { code: 'UPLOAD_SLOT_FAILED', httpStatus: 502 }
      );
    }

    return json;
  }

  async function uploadToPresignedUrl({ slot, buffer, contentType, deadlineAt }) {
    const uploadHeaders = { ...(slot.headers && typeof slot.headers === 'object' ? slot.headers : {}) };
    const hasContentType = Object.keys(uploadHeaders).some(
      (k) => k.toLowerCase() === 'content-type'
    );
    if (!hasContentType && contentType) {
      uploadHeaders['Content-Type'] = contentType;
    }

    // Explicitly strip api-subscription-key if anything ever appeared in headers
    for (const key of Object.keys(uploadHeaders)) {
      if (key.toLowerCase() === 'api-subscription-key') {
        delete uploadHeaders[key];
      }
    }

    const method = (slot.method || 'PUT').toUpperCase();
    const response = await fetchWithTimeout(
      fetchImpl,
      slot.url,
      {
        method,
        headers: uploadHeaders,
        body: buffer,
      },
      remainingBudgetMs(deadlineAt),
      apiKey
    );

    if (!response.ok) {
      const { json, text } = await readResponseBody(response);
      const upstreamMsg = sanitizeMessage(extractUpstreamErrorMessage(json, text), apiKey);
      throw new SarvamApiError(
        `Failed to upload screenshot to Sarvam storage (HTTP ${response.status}): ${upstreamMsg}`,
        { code: 'UPLOAD_PUT_FAILED', httpStatus: 502 }
      );
    }
  }

  async function submitExtractJob({ uploadId, buffer, filename, contentType, deadlineAt }) {
    const endpoint = `${baseUrl}/doc-ai/v1/job/extract`;
    const formData = new FormData();

    if (uploadId) {
      formData.append('upload_ids', uploadId);
    } else {
      const blob = new Blob([buffer], { type: contentType });
      formData.append('file', blob, filename || 'cart-screenshot.png');
    }

    formData.append('config_id', configId);
    formData.append('output_format', 'json');
    if (language) formData.append('language', language);
    if (mode) formData.append('mode', mode);

    const response = await fetchWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: 'POST',
        headers: {
          'api-subscription-key': apiKey,
          'Idempotency-Key': crypto.randomUUID(),
        },
        body: formData,
      },
      remainingBudgetMs(deadlineAt),
      apiKey
    );

    const { json, text } = await readResponseBody(response);
    if (!response.ok) {
      const upstreamMsg = sanitizeMessage(extractUpstreamErrorMessage(json, text), apiKey);
      throw new SarvamApiError(
        `Failed to start Sarvam extraction job (HTTP ${response.status}): ${upstreamMsg}`,
        { code: 'JOB_SUBMIT_FAILED', httpStatus: mapHttpStatus(response.status) }
      );
    }

    if (!json?.job_id) {
      throw new SarvamApiError(
        'Sarvam extract response did not return a job_id.',
        { code: 'JOB_SUBMIT_FAILED', httpStatus: 502 }
      );
    }

    return json;
  }

  async function getJobStatus(jobId, deadlineAt) {
    const endpoint = `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`;
    const response = await fetchWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: 'GET',
        headers: {
          'api-subscription-key': apiKey,
        },
      },
      remainingBudgetMs(deadlineAt),
      apiKey
    );

    const { json, text } = await readResponseBody(response);
    if (!response.ok) {
      const upstreamMsg = sanitizeMessage(extractUpstreamErrorMessage(json, text), apiKey);
      throw new SarvamApiError(
        `Failed to check Sarvam job status (HTTP ${response.status}): ${upstreamMsg}`,
        { code: 'JOB_STATUS_FAILED', httpStatus: mapHttpStatus(response.status), jobId }
      );
    }

    return json;
  }

  async function pollUntilTerminal(jobId, initialStatus, deadlineAt) {
    const normalizedInitial = String(initialStatus || '').toLowerCase();
    if (TERMINAL_STATES.has(normalizedInitial)) {
      return { status: normalizedInitial, attempts: 0, payload: null };
    }

    let lastStatus = normalizedInitial || 'pending';
    for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
      const remaining = deadlineAt - Date.now();
      if (remaining <= 0) {
        throw new SarvamApiError(
          `Sarvam extraction job did not finish within ${Math.round(totalTimeoutMs / 1000)}s (last status: ${lastStatus}).`,
          { code: 'JOB_TIMEOUT', httpStatus: 504, jobId }
        );
      }

      if (pollIntervalMs > 0) {
        await sleepImpl(Math.min(pollIntervalMs, remaining));
      }

      const statusPayload = await getJobStatus(jobId, deadlineAt);
      const status = String(statusPayload?.status || '').toLowerCase();
      lastStatus = status || lastStatus;

      if (TERMINAL_STATES.has(status)) {
        return { status, attempts: attempt, payload: statusPayload };
      }
    }

    throw new SarvamApiError(
      `Sarvam extraction job exceeded ${maxPollAttempts} polling attempts (last status: ${lastStatus}).`,
      { code: 'JOB_TIMEOUT', httpStatus: 504, jobId }
    );
  }

  async function fetchJobResults(jobId, deadlineAt) {
    const endpoint = `${baseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`;
    const response = await fetchWithTimeout(
      fetchImpl,
      endpoint,
      {
        method: 'GET',
        headers: {
          'api-subscription-key': apiKey,
        },
      },
      remainingBudgetMs(deadlineAt),
      apiKey
    );

    const { json, text } = await readResponseBody(response);
    if (!response.ok) {
      const upstreamMsg = sanitizeMessage(extractUpstreamErrorMessage(json, text), apiKey);
      throw new SarvamApiError(
        `Failed to fetch Sarvam extraction results (HTTP ${response.status}): ${upstreamMsg}`,
        { code: 'RESULTS_FETCH_FAILED', httpStatus: mapHttpStatus(response.status), jobId }
      );
    }

    return json;
  }

  /**
   * Execute the complete extraction lifecycle for a single screenshot buffer.
   */
  async function extractFromScreenshot({ buffer, filename, contentType }) {
    ensureConfigured();
    const deadlineAt = Date.now() + totalTimeoutMs;

    let uploadId = null;
    if (uploadMode === 'presigned') {
      const slot = await createUploadSlot({ filename, contentType, deadlineAt });
      await uploadToPresignedUrl({ slot, buffer, contentType, deadlineAt });
      uploadId = slot.upload_id;
    }

    const submitted = await submitExtractJob({
      uploadId,
      buffer,
      filename,
      contentType,
      deadlineAt,
    });

    const jobId = submitted.job_id;
    const pollOutcome = await pollUntilTerminal(jobId, submitted.status, deadlineAt);

    if (!SUCCESS_STATES.has(pollOutcome.status)) {
      const reason = sanitizeMessage(
        extractUpstreamErrorMessage(pollOutcome.payload, ''),
        apiKey
      );
      const isRejected = pollOutcome.status === 'rejected';
      throw new SarvamApiError(
        `Sarvam extraction job ended with status "${pollOutcome.status}". ${reason !== 'Upstream request failed.' ? reason : 'Please check your screenshot format and saved extraction configuration.'}`,
        {
          code: isRejected ? 'JOB_REJECTED' : 'JOB_FAILED',
          httpStatus: isRejected ? 422 : 502,
          jobId,
          details: pollOutcome.payload?.usage || null,
        }
      );
    }

    const results = await fetchJobResults(jobId, deadlineAt);

    return {
      jobId,
      runId: submitted.run_id || null,
      status: pollOutcome.status,
      configId,
      uploadMode,
      pollAttempts: pollOutcome.attempts,
      result: results?.result ?? null,
      annotations: results?.annotations ?? {},
      documents: results?.documents ?? [],
      sourceMap: results?.source_map ?? {},
      version: results?.version ?? null,
    };
  }

  return {
    extractFromScreenshot,
    createUploadSlot,
    uploadToPresignedUrl,
    submitExtractJob,
    getJobStatus,
    fetchJobResults,
  };
}
