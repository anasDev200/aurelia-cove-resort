import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import { AppError } from '../utils/AppError.js';

export const CSRF_HEADER = 'x-csrf-token';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function ensureCsrfToken(req: Parameters<RequestHandler>[0]): string {
  req.session.csrfToken ??= crypto.randomBytes(32).toString('hex');
  return req.session.csrfToken;
}

/** Synchroniser-token CSRF protection: every state-changing request must echo the session's token. */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const expected = req.session.csrfToken;
  const sent = req.get(CSRF_HEADER);
  if (!expected || !sent || sent.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sent), Buffer.from(expected))) {
    return next(new AppError(403, 'Invalid or missing CSRF token. Refresh and try again.', 'CSRF_INVALID'));
  }
  next();
};
