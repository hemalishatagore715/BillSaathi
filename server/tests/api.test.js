import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { SarvamApiError } from '../src/services/sarvamClient.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);

describe('Express API routes', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp({
      envConfig: {
        port: 0,
        corsOrigin: ['*'],
        maxUploadMb: 1,
        maxUploadBytes: 1024 * 1024,
        sarvam: {
          apiKey: '',
          configured: false,
          configId: '01a2a98c-4337-74eb-9b30-26bf75db2739',
          baseUrl: 'https://api.sarvam.ai',
          uploadMode: 'presigned',
        },
      },
      sarvamClient: {
        async extractFromScreenshot() {
          throw new SarvamApiError(
            'Sarvam API key is not configured on the server.',
            { code: 'NOT_CONFIGURED', httpStatus: 503 }
          );
        },
      },
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(() => {
    server?.close();
  });

  it('GET /api/health reports readiness without exposing secrets', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, 'ok');
    assert.equal(body.sarvam.configured, false);
    assert.equal(body.sarvam.configId, '01a2a98c-4337-74eb-9b30-26bf75db2739');
    assert.equal('apiKey' in body.sarvam, false);
  });

  it('GET /api/extract/demo returns explicitly labelled demo sample', async () => {
    const res = await fetch(`${baseUrl}/api/extract/demo`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.isDemo, true);
    assert.equal(body.fields.discountedItemsTotal, 189);
    assert.equal(body.fields.grandTotal, 233);
    assert.equal(body.fields.deliveryCharge, null);
  });

  it('POST /api/extract rejects non-image content disguised as .png', async () => {
    const form = new FormData();
    form.append('screenshot', new Blob([Buffer.from('not a png at all')], { type: 'image/png' }), 'fake.png');

    const res = await fetch(`${baseUrl}/api/extract`, { method: 'POST', body: form });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.error.code, 'INVALID_FILE_SIGNATURE');
  });

  it('POST /api/extract returns 503 when Sarvam fails (never fakes demo data)', async () => {
    const form = new FormData();
    form.append('screenshot', new Blob([PNG_MAGIC], { type: 'image/png' }), 'cart.png');

    const res = await fetch(`${baseUrl}/api/extract`, { method: 'POST', body: form });
    const body = await res.json();

    assert.equal(res.status, 503);
    assert.equal(body.error.code, 'NOT_CONFIGURED');
    assert.equal(body.fields, undefined);
  });

  it('POST /api/optimize validates invalid inputs with HTTP 400 and calculates valid carts', async () => {
    const badRes = await fetch(`${baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart: { discountedItemsTotal: -10, grandTotal: 100 } }),
    });
    assert.equal(badRes.status, 400);

    const goodRes = await fetch(`${baseUrl}/api/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cart: {
          discountedItemsTotal: 189,
          handlingCharge: 14,
          surgeCharge: 30,
          grandTotal: 233,
          surgeWaiverThreshold: 499,
        },
        confirmations: {
          thresholdBasis: 'discounted',
          surgeWaivedFees: ['surge'],
        },
      }),
    });
    const goodBody = await goodRes.json();

    assert.equal(goodRes.status, 200);
    assert.equal(goodBody.recommendation.action, 'checkout_now');
    assert.equal(goodBody.scenarioB.newPayable, 513);
    assert.equal(goodBody.scenarioB.extraSpending, 280);
  });
});
