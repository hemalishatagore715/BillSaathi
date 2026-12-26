import path from 'node:path';
import multer from 'multer';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIMES,
  detectImageMimeFromBuffer,
} from '../utils/validation.js';

export function createUploadMiddleware({ maxUploadBytes, maxUploadMb }) {
  const storage = multer.memoryStorage();

  const uploader = multer({
    storage,
    limits: {
      fileSize: maxUploadBytes,
      files: 1,
    },
    fileFilter(_req, file, callback) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const mimeOk = ALLOWED_IMAGE_MIMES.has(file.mimetype);
      const extOk = ALLOWED_IMAGE_EXTENSIONS.has(ext);

      if (!mimeOk || !extOk) {
        const err = new Error('Only PNG, JPG, and JPEG screenshots are supported.');
        err.code = 'INVALID_FILE_TYPE';
        err.statusCode = 400;
        return callback(err);
      }

      return callback(null, true);
    },
  }).single('screenshot');

  return function handleScreenshotUpload(req, res, next) {
    uploader(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
              error: {
                code: 'FILE_TOO_LARGE',
                message: `Screenshot exceeds the ${maxUploadMb} MB upload limit.`,
              },
            });
          }
          return res.status(400).json({
            error: {
              code: 'UPLOAD_ERROR',
              message: err.message || 'Invalid file upload.',
            },
          });
        }
        return res.status(err.statusCode || 400).json({
          error: {
            code: err.code || 'INVALID_FILE_TYPE',
            message: err.message || 'Only PNG, JPG, and JPEG screenshots are supported.',
          },
        });
      }

      if (!req.file) {
        return res.status(400).json({
          error: {
            code: 'FILE_REQUIRED',
            message: 'Please attach a cart screenshot (PNG, JPG, or JPEG) using field "screenshot".',
          },
        });
      }

      const detectedMime = detectImageMimeFromBuffer(req.file.buffer);
      if (!detectedMime || !ALLOWED_IMAGE_MIMES.has(detectedMime)) {
        return res.status(400).json({
          error: {
            code: 'INVALID_FILE_SIGNATURE',
            message:
              'The uploaded file content does not match a valid PNG or JPEG image. Please upload an uncorrupted screenshot.',
          },
        });
      }

      // Attach verified MIME type derived from file bytes rather than trusting headers.
      req.verifiedImage = {
        buffer: req.file.buffer,
        originalname: path.basename(req.file.originalname || 'cart-screenshot.png').slice(0, 200),
        mimeType: detectedMime,
        size: req.file.size,
      };

      return next();
    });
  };
}
