import express from 'express';
import { optimizeCart } from '../engine/optimizationEngine.js';

export function createOptimizeRouter() {
  const router = express.Router();

  router.post('/', (req, res) => {
    const result = optimizeCart(req.body);
    if (result.status === 'invalid_input') {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  return router;
}
