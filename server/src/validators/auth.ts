import { z } from 'zod';

/** Trim, collapse inner whitespace and strip control characters. */
const cleanText = (s: string) =>
  // eslint-disable-next-line no-control-regex
  s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

const COMMON_PASSWORDS = new Set([
  'password1234', 'password12345', '123456789012', 'qwertyuiop12', 'iloveyou1234',
  'administrator1', 'welcome12345', 'letmein12345', 'passw0rd1234',
]);

export const nameSchema = z
  .string({ error: 'Name is required.' })
  .transform(cleanText)
  .pipe(
    z
      .string()
      .min(2, 'Name must be at least 2 characters.')
      .max(100, 'Name must be at most 100 characters.')
      .regex(/\p{L}/u, 'Name must contain letters.')
      .refine((v) => !/[<>]/.test(v), 'Name cannot contain < or >.'),
  );

export const emailSchema = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long.')
  .pipe(z.email('Enter a valid email address.'));

/** bcrypt only reads the first 72 bytes, so reject anything longer instead of silently truncating. */
export const passwordSchema = z
  .string({ error: 'Password is required.' })
  .min(10, 'Password must be at least 10 characters.')
  .refine((v) => Buffer.byteLength(v, 'utf8') <= 72, 'Password must be at most 72 bytes.')
  .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), 'Password must include a letter and a number.')
  .refine((v) => !COMMON_PASSWORDS.has(v.toLowerCase()), 'That password is too common.');

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()\-.]{7,20}$/, 'Enter a valid phone number.')
  .refine((v) => v.replace(/\D/g, '').length >= 7, 'Enter a valid phone number.');

const countrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, 'Use a 2-letter country code.');

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, 'Use a 3-letter currency code.');

// .strict() everywhere: unknown keys (e.g. "role") are rejected instead of ignored (mass assignment).
export const signupSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    country: countrySchema.optional(),
    preferredCurrency: currencySchema.optional(),
  })
  .strict()
  .refine((d) => d.password.toLowerCase() !== d.email, { message: 'Password cannot be your email.', path: ['password'] });

export const loginSchema = z
  .object({
    email: emailSchema,
    // Do not apply strength rules at login; only require a non-empty, bounded string.
    password: z.string({ error: 'Password is required.' }).min(1, 'Password is required.').max(200),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    phone: z.union([phoneSchema, z.literal('')]).optional(), // '' clears the phone number
    country: z.union([countrySchema, z.literal('')]).optional(),
    preferredCurrency: z.union([currencySchema, z.literal('')]).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one field to update.' });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string({ error: 'Current password is required.' }).min(1, 'Current password is required.').max(200),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: 'New password must be different from the current one.',
    path: ['newPassword'],
  });

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();

export const resetPasswordSchema = z
  .object({
    token: z.string({ error: 'Reset token is required.' }).regex(/^[a-f0-9]{64}$/, 'This reset link is invalid.'),
    newPassword: passwordSchema,
  })
  .strict();

export type SignupInput = z.infer<typeof signupSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
