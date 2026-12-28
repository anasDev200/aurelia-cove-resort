import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';

export interface RateLimitOptions {
  authMax?: number; // attempts per window per IP
  loginFailMax?: number; // failed logins per window per IP+email
  bookingMax?: number; // new bookings per window per signed-in user
  forgotMax?: number; // reset emails per window per IP+email
  windowMs?: number;
}

const tooMany = {
  success: false,
  message: 'Too many attempts. Please wait a few minutes and try again.',
  code: 'RATE_LIMITED',
  errors: [],
};

export function createLimiters({ authMax = 20, loginFailMax = 5, forgotMax = 3, bookingMax = 10, windowMs = 15 * 60 * 1000 }: RateLimitOptions = {}) {
  const base = { windowMs, standardHeaders: 'draft-7' as const, legacyHeaders: false, message: tooMany };
  return {
    /** Signup and login: caps total attempts from one IP. */
    auth: rateLimit({ ...base, limit: authMax }),
    /** Stops one account from creating bookings in a loop (each one holds a room for a while). */
    booking: rateLimit({ ...base, limit: bookingMax, keyGenerator: (req: Request) => `user:${req.session?.userId ?? ipKeyGenerator(req.ip ?? '')}` }),
    /** Limits reset-email requests so the form cannot be used to spam someone's inbox. */
    forgotPassword: rateLimit({
      ...base,
      limit: forgotMax,
      keyGenerator: (req: Request) => {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return `${ipKeyGenerator(req.ip ?? '')}|${email}`;
      },
    }),
    /** Counts only failed logins for one email from one IP, so one guessed account is throttled. */
    loginFailures: rateLimit({
      ...base,
      limit: loginFailMax,
      skipSuccessfulRequests: true,
      keyGenerator: (req: Request) => {
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        return `${ipKeyGenerator(req.ip ?? '')}|${email}`;
      },
    }),
  };
}
