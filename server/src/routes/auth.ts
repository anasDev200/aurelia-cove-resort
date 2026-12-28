import { Router, type Request } from 'express';
import { User } from '../models/index.js';
import { ensureCsrfToken } from '../middleware/csrf.js';
import { requireAuth, toSafeUser } from '../middleware/auth.js';
import { SESSION_COOKIE } from '../middleware/session.js';
import { validateBody } from '../middleware/validate.js';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, resetPasswordSchema, signupSchema, updateProfileSchema } from '../validators/auth.js';
import { requestPasswordReset, resetPassword } from '../services/passwordReset.js';
import { emailEnabled } from '../services/mailer.js';
import type { SignupInput, UpdateProfileInput } from '../validators/auth.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { AppError } from '../utils/AppError.js';
import type { createLimiters } from '../middleware/rateLimit.js';

const regenerate = (req: Request) =>
  new Promise<void>((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
const destroy = (req: Request) => new Promise<void>((resolve) => req.session.destroy(() => resolve()));

/** New session ID on every privilege change (login, signup, password change) to prevent fixation. */
async function startSession(req: Request, userId: string, issuedAt = Date.now()) {
  await regenerate(req);
  req.session.userId = userId;
  req.session.issuedAt = issuedAt;
  return ensureCsrfToken(req);
}

export function authRouter(limiters: ReturnType<typeof createLimiters>) {
  const r = Router();

  r.get('/csrf', (req, res) => {
    res.json({ success: true, message: 'CSRF token issued.', data: { csrfToken: ensureCsrfToken(req) } });
  });

  r.post('/signup', limiters.auth, validateBody(signupSchema), async (req, res, next) => {
    try {
      const body = req.body as SignupInput;
      const user = await User.create({
        name: body.name, email: body.email, passwordHash: await hashPassword(body.password),
        country: body.country, preferredCurrency: body.preferredCurrency,
        role: 'guest', // never taken from the request
      });
      const csrfToken = await startSession(req, String(user._id));
      res.status(201).json({ success: true, message: 'Account created.', data: { user: toSafeUser(user), csrfToken } });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        return next(new AppError(409, 'An account with this email already exists. Try signing in.', 'EMAIL_TAKEN'));
      }
      next(err);
    }
  });

  r.post('/login', limiters.auth, limiters.loginFailures, validateBody(loginSchema), async (req, res, next) => {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const user = await User.findOne({ email }).select('+passwordHash');
      const ok = await verifyPassword(password, user?.passwordHash);
      if (!user || !ok) throw new AppError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
      if (!user.isActive) throw new AppError(403, 'This account is disabled. Contact the resort.', 'ACCOUNT_DISABLED');
      const csrfToken = await startSession(req, String(user._id));
      res.json({ success: true, message: 'Signed in.', data: { user: toSafeUser(user), csrfToken } });
    } catch (err) {
      next(err);
    }
  });

  // Idempotent: succeeds even when nobody is signed in.
  r.post('/logout', async (req, res, next) => {
    try {
      await destroy(req);
      res.clearCookie(SESSION_COOKIE);
      res.json({ success: true, message: 'Signed out.', data: {} });
    } catch (err) {
      next(err);
    }
  });

  r.get('/me', requireAuth, (req, res) => {
    res.json({ success: true, message: 'Current user loaded.', data: { user: req.user } });
  });

  r.patch('/me', requireAuth, validateBody(updateProfileSchema), async (req, res, next) => {
    try {
      const body = req.body as UpdateProfileInput;
      const $set: Record<string, string> = {};
      const $unset: Record<string, 1> = {};
      for (const key of ['name', 'phone', 'country', 'preferredCurrency'] as const) {
        const v = body[key];
        if (v === undefined) continue;
        if (v === '') $unset[key] = 1;
        else $set[key] = v;
      }
      const user = await User.findByIdAndUpdate(
        req.user!.id,
        { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) },
        { returnDocument: 'after', runValidators: true },
      );
      if (!user) throw new AppError(404, 'Account not found.', 'NOT_FOUND');
      res.json({ success: true, message: 'Profile updated.', data: { user: toSafeUser(user) } });
    } catch (err) {
      next(err);
    }
  });

  r.post('/change-password', limiters.auth, requireAuth, validateBody(changePasswordSchema), async (req, res, next) => {
    try {
      const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
      const user = await User.findById(req.user!.id).select('+passwordHash');
      if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) {
        throw new AppError(400, 'Your current password is incorrect.', 'INVALID_CURRENT_PASSWORD');
      }
      const changedAt = new Date();
      user.passwordHash = await hashPassword(newPassword);
      user.passwordChangedAt = changedAt;
      await user.save();
      // Every other session issued before `changedAt` is now rejected by requireAuth.
      const csrfToken = await startSession(req, String(user._id), changedAt.getTime());
      res.json({ success: true, message: 'Password changed. Other devices have been signed out.', data: { csrfToken } });
    } catch (err) {
      next(err);
    }
  });

  r.post('/forgot-password', limiters.auth, limiters.forgotPassword, validateBody(forgotPasswordSchema), async (req, res, next) => {
    try {
      if (!emailEnabled) throw new AppError(501, 'Password reset by email is not configured yet.', 'NOT_CONFIGURED');
      const { email } = req.body as { email: string };
      // Fire and forget: same response and timing whether or not the account exists.
      requestPasswordReset(email).catch((err: unknown) => {
        console.error('Password reset email failed:', err instanceof Error ? err.message : err);
      });
      res.json({ success: true, message: 'If an account exists for that email, a reset link is on its way.', data: {} });
    } catch (err) {
      next(err);
    }
  });

  r.post('/reset-password', limiters.auth, validateBody(resetPasswordSchema), async (req, res, next) => {
    try {
      const { token, newPassword } = req.body as { token: string; newPassword: string };
      await resetPassword(token, newPassword);
      res.json({ success: true, message: 'Your password has been reset. You can now sign in.', data: {} });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
