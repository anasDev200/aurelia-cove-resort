import { Router } from 'express';
import { csrfProtection } from '../middleware/csrf.js';
import { sessionMiddleware } from '../middleware/session.js';
import { createLimiters, type RateLimitOptions } from '../middleware/rateLimit.js';
import { adminRouter } from './admin.js';
import { authRouter } from './auth.js';
import { healthRouter } from './health.js';

export function createApiRouter(rateLimit?: RateLimitOptions) {
  const api = Router();
  // Health is mounted before sessions so it still answers when the session store is down.
  api.use('/health', healthRouter);
  api.use(sessionMiddleware(), csrfProtection);
  api.use('/auth', authRouter(createLimiters(rateLimit)));
  api.use('/admin', adminRouter);
  return api;
}
