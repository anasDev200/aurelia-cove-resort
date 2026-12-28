import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found.', code: 'NOT_FOUND', errors: [] });
};

const fail = (res: Parameters<ErrorRequestHandler>[2], status: number, message: string, code: string, errors: unknown[] = []) =>
  res.status(status).json({ success: false, message, code, errors });

// Express identifies error middleware by its 4-argument signature, so `_next` must stay.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    return void fail(res, 400, 'Please check the highlighted fields.', 'VALIDATION_ERROR',
      err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
  }
  if (err instanceof AppError) return void fail(res, err.statusCode, err.message, err.code, err.errors);

  const e = err as { type?: string; code?: number; status?: number };
  if (e.type === 'entity.parse.failed') return void fail(res, 400, 'Request body is not valid JSON.', 'INVALID_JSON');
  if (e.type === 'entity.too.large') return void fail(res, 413, 'Request body is too large.', 'PAYLOAD_TOO_LARGE');
  if (e.code === 11000) return void fail(res, 409, 'That record already exists.', 'DUPLICATE');
  if (err instanceof mongoose.Error.ValidationError) {
    return void fail(res, 400, 'Validation failed.', 'VALIDATION_ERROR',
      Object.values(err.errors).map((x) => ({ path: x.path, message: x.message })));
  }
  if (err instanceof mongoose.Error.CastError) return void fail(res, 400, 'Invalid identifier.', 'INVALID_ID');

  (req as { log?: { error: (e: unknown) => void } }).log?.error(err);
  if (env.NODE_ENV === 'development') console.error(err);
  fail(res, 500, 'Something went wrong.', 'INTERNAL_ERROR');
};
