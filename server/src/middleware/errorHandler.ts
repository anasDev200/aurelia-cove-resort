import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.', code: 'NOT_FOUND', errors: [] });
};

// Express identifies error middleware by its 4-argument signature, so `_next` must stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      message: 'Validation failed.',
      code: 'VALIDATION_ERROR',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ success: false, message: err.message, code: err.code, errors: err.errors });
    return;
  }
  (req as { log?: { error: (e: unknown) => void } }).log?.error(err);
  if (env.NODE_ENV !== 'production') console.error(err);
  res.status(500).json({ success: false, message: 'Something went wrong.', code: 'INTERNAL_ERROR', errors: [] });
};
