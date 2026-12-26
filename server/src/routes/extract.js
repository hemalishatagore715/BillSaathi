import express from 'express';
import { createUploadMiddleware } from '../middleware/upload.js';
import { mapSarvamResultToCart } from '../services/cartFieldMapper.js';
import { DEMO_CART_SAMPLE } from '../utils/demoCart.js';

export function createExtractRouter({ envConfig, sarvamClient }) {
  const router = express.Router();
  const uploadMiddleware = createUploadMiddleware({
    maxUploadBytes: envConfig.maxUploadBytes,
    maxUploadMb: envConfig.maxUploadMb,
  });

  // Explicit demo endpoint so Demo Mode stays cleanly separated from live extraction.
  router.get('/demo', (_req, res) => {
    res.json(DEMO_CART_SAMPLE);
  });

  // Live Sarvam Document AI extraction — NEVER falls back to fake/demo results on error.
  router.post('/', uploadMiddleware, async (req, res, next) => {
    try {
      const extraction = await sarvamClient.extractFromScreenshot({
        buffer: req.verifiedImage.buffer,
        filename: req.verifiedImage.originalname,
        contentType: req.verifiedImage.mimeType,
      });

      const mapped = mapSarvamResultToCart(extraction.result, extraction.annotations);

      return res.json({
        isDemo: false,
        job: {
          jobId: extraction.jobId,
          runId: extraction.runId,
          status: extraction.status,
          configId: extraction.configId,
          uploadMode: extraction.uploadMode,
          pollAttempts: extraction.pollAttempts,
          version: extraction.version,
        },
        fields: mapped.fields,
        annotations: mapped.annotations,
        fieldWarnings: mapped.fieldWarnings,
        unmappedFields: mapped.unmappedFields,
        matchedPaths: mapped.matchedPaths,
        rawResult: mapped.rawResult,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
