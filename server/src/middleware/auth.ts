import type { RequestHandler } from 'express';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { SESSION_COOKIE } from './session.js';

export type SafeUser = {
  id: string;
  name: string;
  email: string;
  role: 'guest' | 'manager' | 'admin';
  phone?: string | null;
  country?: string | null;
  preferredCurrency?: string | null;
};

export function toSafeUser(u: {
  _id: unknown; name: string; email: string; role: string; phone?: string | null; country?: string | null; preferredCurrency?: string | null;
}): SafeUser {
  return {
    id: String(u._id), name: u.name, email: u.email, role: u.role as SafeUser['role'],
    phone: u.phone ?? null, country: u.country ?? null, preferredCurrency: u.preferredCurrency ?? null,
  };
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: SafeUser;
  }
}

function endSession(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) {
  return new Promise<void>((resolve) => {
    req.session.destroy(() => {
      res.clearCookie(SESSION_COOKIE);
      resolve();
    });
  });
}

/**
 * Loads the user from the database on every request, so a deactivated account, a role change
 * or a password change takes effect immediately (the session cookie alone is not trusted).
 */
export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const { userId, issuedAt } = req.session;
    if (!userId) throw new AppError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
    const user = await User.findById(userId);
    const stale = user?.passwordChangedAt && (issuedAt ?? 0) < user.passwordChangedAt.getTime();
    if (!user || !user.isActive || stale) {
      await endSession(req, res);
      throw new AppError(401, 'Your session has ended. Please sign in again.', 'UNAUTHENTICATED');
    }
    req.user = toSafeUser(user);
    next();
  } catch (err) {
    next(err);
  }
};

export const requireRole =
  (...roles: SafeUser['role'][]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) return next(new AppError(401, 'Please sign in to continue.', 'UNAUTHENTICATED'));
    if (!roles.includes(req.user.role)) return next(new AppError(403, 'You do not have access to this resource.', 'FORBIDDEN'));
    next();
  };
