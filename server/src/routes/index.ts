import { Router } from 'express';
import { csrfProtection } from '../middleware/csrf.js';
import { sessionMiddleware } from '../middleware/session.js';
import { createLimiters, type RateLimitOptions } from '../middleware/rateLimit.js';
import { adminRouter } from './admin.js';
import { authRouter } from './auth.js';
import { healthRouter } from './health.js';
import { publicRouter } from './public.js';
import { availabilityRouter } from './availability.js';
import { webhooksRouter } from './webhooks.js';
import { bookingsRouter } from './bookings.js';
import { managerRouter } from './manager.js';
import { arrivalRouter } from './arrival.js';

export function createApiRouter(rateLimit?: RateLimitOptions) {
  const api = Router();
  // Health is mounted before sessions so it still answers when the session store is down.
  api.use('/health', healthRouter);
  // Public, read-only content: no session, no cookies.
  api.use(publicRouter);
  api.use(availabilityRouter);
  // Called by Stripe, not a browser: no session or CSRF. Authenticated by the webhook signature instead.
  api.use('/webhooks', webhooksRouter);
  api.use(sessionMiddleware(), csrfProtection);
  const limiters = createLimiters(rateLimit);
  api.use('/auth', authRouter(limiters));
  api.use('/bookings', bookingsRouter(limiters));
  api.use('/arrival-response', arrivalRouter(limiters));
  api.use('/manager', managerRouter);
  api.use('/admin', adminRouter);
  return api;
}
