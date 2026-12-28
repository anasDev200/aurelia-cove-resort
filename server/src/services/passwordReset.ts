import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { PasswordResetToken, User } from '../models/index.js';
import { hashPassword } from '../utils/password.js';
import { AppError } from '../utils/AppError.js';
import { passwordResetEmail, sendMail } from './mailer.js';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/**
 * Creates a single-use token and emails the link. Silent when the email is unknown or the account is disabled.
 * The route does not await this, so response time never reveals whether the account exists.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await User.findOne({ email });
  if (!user || !user.isActive) return;

  await PasswordResetToken.deleteMany({ user: user._id }); // older links stop working
  const token = crypto.randomBytes(32).toString('hex');
  await PasswordResetToken.create({
    user: user._id,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + env.RESET_TOKEN_MINUTES * 60_000),
  });

  const link = `${env.CLIENT_ORIGIN}/reset-password?token=${token}`;
  await sendMail(passwordResetEmail(user.email, user.name, link, env.RESET_TOKEN_MINUTES));
}

const invalid = () => new AppError(400, 'This reset link is invalid or has expired. Please request a new one.', 'INVALID_TOKEN');

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const tokenHash = sha256(token);
  // Claim the token atomically so two simultaneous requests cannot both use it.
  const claimed = await PasswordResetToken.findOneAndUpdate(
    { tokenHash, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
  );
  if (!claimed) throw invalid();

  const user = await User.findById(claimed.user);
  if (!user || !user.isActive) throw invalid();

  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date(); // signs out every existing session
  await user.save();
  await PasswordResetToken.deleteMany({ user: user._id });
}
