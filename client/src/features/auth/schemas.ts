import { z } from 'zod';

// Mirrors server/src/validators/auth.ts. The server is the authority; these give instant feedback.
const COMMON = new Set(['password1234', 'password12345', '123456789012', 'qwertyuiop12', 'iloveyou1234', 'administrator1', 'welcome12345', 'letmein12345', 'passw0rd1234']);

export const nameField = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(
    z
      .string()
      .min(2, 'Name must be at least 2 characters.')
      .max(100, 'Name must be at most 100 characters.')
      .regex(/\p{L}/u, 'Name must contain letters.')
      .refine((v) => !/[<>]/.test(v), 'Name cannot contain < or >.'),
  );

export const emailField = z.string().trim().toLowerCase().min(1, 'Email is required.').max(254, 'Email is too long.').pipe(z.email('Enter a valid email address.'));

export const passwordField = z
  .string()
  .min(10, 'Password must be at least 10 characters.')
  .refine((v) => new TextEncoder().encode(v).length <= 72, 'Password must be at most 72 bytes.')
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), 'Password must include a letter and a number.')
  .refine((v) => !COMMON.has(v.toLowerCase()), 'That password is too common.');

export const signupSchema = z
  .object({ name: nameField, email: emailField, password: passwordField, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] })
  .refine((d) => d.password.toLowerCase() !== d.email, { message: 'Password cannot be your email.', path: ['password'] });

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Password is required.').max(200),
});

export const profileSchema = z.object({
  name: nameField,
  phone: z.string().trim().refine((v) => v === '' || (/^\+?[0-9 ()\-.]{7,20}$/.test(v) && v.replace(/\D/g, '').length >= 7), 'Enter a valid phone number.'),
});

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, 'Current password is required.'), newPassword: passwordField, confirmPassword: z.string() })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] })
  .refine((d) => d.newPassword !== d.currentPassword, { message: 'New password must be different from the current one.', path: ['newPassword'] });

export const forgotPasswordSchema = z.object({ email: emailField });

export const resetPasswordSchema = z
  .object({ newPassword: passwordField, confirmPassword: z.string() })
  .refine((d) => d.newPassword === d.confirmPassword, { message: 'Passwords do not match.', path: ['confirmPassword'] });
