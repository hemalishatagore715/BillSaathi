import cors from 'cors';
import express from 'express';
import { getEnvConfig } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createExtractRouter } from './routes/extract.js';
import { createHealthRouter } from './routes/health.js';
import { createOptimizeRouter } from './routes/optimize.js';
import { createSarvamClient } from './services/sarvamClient.js';

export function createApp({ envConfig = getEnvConfig(), sarvamClient = null } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / curl / local tools with no Origin header
        if (!origin) return callback(null, true);
        if (envConfig.corsOrigin.includes('*') || envConfig.corsOrigin.includes(origin)) {
          return callback(null, true);
        }
        // Allow any localhost dev port cleanly
        if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS policy.'));
      },
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const resolvedSarvamClient = sarvamClient || createSarvamClient(envConfig.sarvam);

  app.use('/api/health', createHealthRouter({ envConfig }));
  app.use('/api/extract', createExtractRouter({ envConfig, sarvamClient: resolvedSarvamClient }));
  app.use('/api/optimize', createOptimizeRouter());

  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
