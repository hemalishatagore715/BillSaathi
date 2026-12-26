import { SarvamApiError } from '../services/sarvamClient.js';

export function errorHandler(err, _req, res, _next) {
  if (err instanceof SarvamApiError) {
    return res.status(err.httpStatus).json({
      error: {
        code: err.code,
        message: err.message,
        jobId: err.jobId,
        details: err.details,
      },
    });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body contains invalid JSON.',
      },
    });
  }

  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  return res.status(statusCode).json({
    error: {
      code: err?.code || 'INTERNAL_ERROR',
      message:
        statusCode >= 500
          ? 'An unexpected server error occurred. Please try again.'
          : err?.message || 'Request failed.',
    },
  });
}
