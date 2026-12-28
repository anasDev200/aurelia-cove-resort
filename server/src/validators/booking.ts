import { z } from 'zod';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const phone = z
  .string({ error: 'Phone number is required.' })
  .trim()
  .regex(/^\+?[0-9 ()\-.]{7,20}$/, 'Enter a valid phone number.')
  .refine((v) => v.replace(/\D/g, '').length >= 7, 'Enter a valid phone number.');

// eslint-disable-next-line no-control-regex
const cleanNote = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();

export const createBookingSchema = z
  .object({
    roomTypeSlug: z.string().max(120).regex(SLUG, 'Unknown accommodation.'),
    checkIn: z.string({ error: 'Check-in date is required.' }),
    checkOut: z.string({ error: 'Check-out date is required.' }),
    adults: z.number({ error: 'Adults must be a number.' }).int('Adults must be a whole number.'),
    children: z.number({ error: 'Children must be a number.' }).int('Children must be a whole number.').default(0),
    phone,
    guestNote: z.string().max(500, 'Please keep your note under 500 characters.').transform(cleanNote).optional(),
    expectedTotal: z.number().int().nonnegative().optional(),
  })
  .strict();

export const availabilityQuerySchema = z.object({
  checkIn: z.string({ error: 'Check-in date is required.' }),
  checkOut: z.string({ error: 'Check-out date is required.' }),
  adults: z.coerce.number().int().default(2),
  children: z.coerce.number().int().default(0),
});

export const arrivalResponseSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/, 'This link is invalid.'),
    reason: z.enum(['coming_late', 'changed_plans', 'problem', 'other']),
    message: z.string().max(500, 'Please keep your message under 500 characters.').transform(cleanNote).default(''),
  })
  .strict();

export const settingsPatchSchema = z
  .object({
    taxRatePercent: z.number().min(0).max(50).multipleOf(0.01).optional(),
    noShowAlertMinutes: z.number().int().min(0).max(1440).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one setting.' });
