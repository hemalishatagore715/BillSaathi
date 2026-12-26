const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`);
  const data = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(data?.error?.message || `Health check failed (${response.status}).`);
  }
  return data;
}

export async function fetchDemoCart() {
  const response = await fetch(`${API_BASE}/extract/demo`);
  const data = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(data?.error?.message || `Failed to load demo cart (${response.status}).`);
  }
  return data;
}

/**
 * Sends screenshot to backend for live Sarvam Document AI extraction.
 * Never falls back to fake/demo results when the API fails.
 */
export async function extractCartScreenshot(file, { signal } = {}) {
  const formData = new FormData();
  formData.append('screenshot', file);

  const response = await fetch(`${API_BASE}/extract`, {
    method: 'POST',
    body: formData,
    signal,
  });

  const data = await parseJsonSafe(response);
  if (!response.ok) {
    const error = new Error(
      data?.error?.message || `Extraction failed (HTTP ${response.status}).`
    );
    error.code = data?.error?.code || 'EXTRACTION_FAILED';
    error.status = response.status;
    error.jobId = data?.error?.jobId || null;
    throw error;
  }

  return data;
}

export async function optimizeCartRequest(payload) {
  const response = await fetch(`${API_BASE}/optimize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await parseJsonSafe(response);
  if (!response.ok) {
    // Optimization validation returns structured payload with status: 'invalid_input'
    if (data && data.status === 'invalid_input') {
      return data;
    }
    throw new Error(data?.error?.message || `Optimization failed (HTTP ${response.status}).`);
  }

  return data;
}
