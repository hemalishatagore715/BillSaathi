import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSarvamClient } from '../src/services/sarvamClient.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('createSarvamClient', () => {
  it('executes full documented presigned upload -> extract -> status poll -> results workflow', async () => {
    const calls = [];
    let pollCount = 0;

    const fakeFetch = async (url, options = {}) => {
      calls.push({ url, method: options.method, headers: options.headers, body: options.body });

      if (url === 'https://api.sarvam.ai/doc-ai/v1/job/upload') {
        return jsonResponse(
          {
            upload_id: 'upl-123',
            method: 'PUT',
            url: 'https://storage.example.com/presigned-slot?sig=xyz',
            expires_at: '2026-12-26T17:00:00Z',
            headers: { 'x-ms-blob-type': 'BlockBlob' },
          },
          201
        );
      }

      if (url === 'https://storage.example.com/presigned-slot?sig=xyz') {
        return new Response('', { status: 201 });
      }

      if (url === 'https://api.sarvam.ai/doc-ai/v1/job/extract') {
        return jsonResponse({ job_id: 'job-999', status: 'pending', run_id: 'run-1' }, 201);
      }

      if (url === 'https://api.sarvam.ai/doc-ai/v1/job/job-999/status') {
        pollCount += 1;
        return jsonResponse({
          job_id: 'job-999',
          status: pollCount < 2 ? 'running' : 'completed',
        });
      }

      if (url === 'https://api.sarvam.ai/doc-ai/v1/job/job-999/results') {
        return jsonResponse({
          job_id: 'job-999',
          status: 'completed',
          result: { discounted_items_total: 189, surge_charge: 30, grand_total: 233 },
          annotations: { grand_total: { confidence: 0.99, sources: [] } },
        });
      }

      throw new Error(`Unexpected URL: ${url}`);
    };

    const client = createSarvamClient(
      {
        apiKey: 'secret-test-key',
        configured: true,
        configId: '01a2a98c-4337-74eb-9b30-26bf75db2739',
        baseUrl: 'https://api.sarvam.ai',
        uploadMode: 'presigned',
        pollIntervalMs: 0,
        maxPollAttempts: 5,
        requestTimeoutMs: 5000,
        totalTimeoutMs: 5000,
      },
      { fetchImpl: fakeFetch, sleepImpl: async () => {} }
    );

    const output = await client.extractFromScreenshot({
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      filename: 'cart.png',
      contentType: 'image/png',
    });

    assert.equal(output.jobId, 'job-999');
    assert.equal(output.status, 'completed');
    assert.equal(output.pollAttempts, 2);
    assert.equal(output.result.grand_total, 233);

    // Ensure api-subscription-key is sent ONLY to Sarvam API and NEVER to presigned storage URL.
    assert.equal(calls[0].headers['api-subscription-key'], 'secret-test-key');
    assert.equal(calls[1].url, 'https://storage.example.com/presigned-slot?sig=xyz');
    assert.equal(calls[1].headers['api-subscription-key'], undefined);
    assert.equal(calls[1].headers['Content-Type'], 'image/png');
    assert.equal(calls[2].headers['api-subscription-key'], 'secret-test-key');
    assert.equal(calls[2].body.get('upload_ids'), 'upl-123');
    assert.equal(calls[2].body.get('config_id'), '01a2a98c-4337-74eb-9b30-26bf75db2739');
    assert.equal(calls[2].body.get('output_format'), 'json');
  });

  it('rejects unconfigured API key immediately with 503', async () => {
    const client = createSarvamClient({
      apiKey: '',
      configured: false,
      configId: '01a2a98c-4337-74eb-9b30-26bf75db2739',
      baseUrl: 'https://api.sarvam.ai',
    });

    await assert.rejects(
      () =>
        client.extractFromScreenshot({
          buffer: Buffer.from('abc'),
          filename: 'cart.png',
          contentType: 'image/png',
        }),
      (err) => err.code === 'NOT_CONFIGURED' && err.httpStatus === 503
    );
  });

  it('fails cleanly when polling exceeds maxPollAttempts', async () => {
    const fakeFetch = async (url) => {
      if (url.endsWith('/extract')) {
        return jsonResponse({ job_id: 'slow-job', status: 'pending' }, 201);
      }
      if (url.endsWith('/status')) {
        return jsonResponse({ job_id: 'slow-job', status: 'running' });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const client = createSarvamClient(
      {
        apiKey: 'secret-test-key',
        configured: true,
        configId: '01a2a98c-4337-74eb-9b30-26bf75db2739',
        baseUrl: 'https://api.sarvam.ai',
        uploadMode: 'direct',
        pollIntervalMs: 0,
        maxPollAttempts: 2,
        totalTimeoutMs: 5000,
      },
      { fetchImpl: fakeFetch, sleepImpl: async () => {} }
    );

    await assert.rejects(
      () =>
        client.extractFromScreenshot({
          buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          filename: 'cart.png',
          contentType: 'image/png',
        }),
      (err) => err.code === 'JOB_TIMEOUT' && err.httpStatus === 504
    );
  });

  it('redacts API key from upstream error messages', async () => {
    const fakeFetch = async () =>
      jsonResponse({ detail: 'Invalid key super-secret-token provided' }, 401);

    const client = createSarvamClient(
      {
        apiKey: 'super-secret-token',
        configured: true,
        configId: '01a2a98c-4337-74eb-9b30-26bf75db2739',
        baseUrl: 'https://api.sarvam.ai',
        uploadMode: 'direct',
      },
      { fetchImpl: fakeFetch }
    );

    await assert.rejects(
      () =>
        client.extractFromScreenshot({
          buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          filename: 'cart.png',
          contentType: 'image/png',
        }),
      (err) => !err.message.includes('super-secret-token') && err.message.includes('[REDACTED]')
    );
  });
});
