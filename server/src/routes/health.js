import express from 'express';

export function createHealthRouter({ envConfig }) {
  const router = express.Router();

  router.get('/', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'cart-optimizer-api',
      sarvam: {
        configured: envConfig.sarvam.configured,
        configId: envConfig.sarvam.configId,
        uploadMode: envConfig.sarvam.uploadMode,
        baseUrl: envConfig.sarvam.baseUrl,
        maxUploadMb: envConfig.maxUploadMb,
      },
    });
  });

  return router;
}
