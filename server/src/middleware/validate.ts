import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError.js';

export const validateBody =
  (schema: ZodType): RequestHandler =>
  (req, _res, next) => {
    if (req.body === undefined || req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return next(new AppError(400, 'Send a JSON object in the request body.', 'VALIDATION_ERROR'));
    }
    const result = schema.safeParse(req.body);
    if (!result.success) return next(result.error); // formatted by the central error handler
    req.body = result.data;
    next();
  };
