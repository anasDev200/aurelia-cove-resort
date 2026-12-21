import { Router } from 'express';
import { dbState } from '../config/db.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const db = dbState();
  res.status(db === 'connected' ? 200 : 503).json({
    success: db === 'connected',
    message: db === 'connected' ? 'API is healthy.' : 'Database is not connected.',
    data: { uptime: process.uptime(), db },
  });
});
