import { Router } from 'express';
import { validateBody } from '../middleware/validate.js';
import { lookupInquiry, respondToInquiry, type Reason } from '../services/noShow.js';
import { arrivalResponseSchema } from '../validators/booking.js';
import { AppError } from '../utils/AppError.js';
import type { createLimiters } from '../middleware/rateLimit.js';

// Opened from the email the manager triggered. The unguessable single-purpose token is the credential, so no sign-in is needed.
export function arrivalRouter(limiters: ReturnType<typeof createLimiters>) {
  const r = Router();

  r.get('/:token', limiters.auth, async (req, res, next) => {
    try {
      const token = String(req.params.token);
      if (!/^[a-f0-9]{64}$/.test(token)) throw new AppError(400, 'This link is invalid or has expired.', 'INVALID_TOKEN');
      res.set('Cache-Control', 'no-store').json({ success: true, message: 'Booking found.', data: await lookupInquiry(token) });
    } catch (err) {
      next(err);
    }
  });

  r.post('/', limiters.auth, validateBody(arrivalResponseSchema), async (req, res, next) => {
    try {
      const { token, reason, message } = req.body as { token: string; reason: Reason; message: string };
      await respondToInquiry(token, reason, message);
      res.json({ success: true, message: 'Thank you. We have passed your reply to the resort.', data: {} });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
