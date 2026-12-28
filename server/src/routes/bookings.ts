import { Router } from 'express';
import { Booking } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createBookingSchema } from '../validators/booking.js';
import { bookingPopulate, cancelBooking, confirmPayment, createBooking, REFERENCE_RE, serializeBooking, type CreateBookingInput } from '../services/bookings.js';
import { AppError } from '../utils/AppError.js';
import type { createLimiters } from '../middleware/rateLimit.js';

export function bookingsRouter(limiters: ReturnType<typeof createLimiters>) {
  const r = Router();
  r.use(requireAuth);

  const ownBooking = async (userId: string, reference: string) => {
    // A malformed or someone else's reference looks exactly like a missing one.
    const b = REFERENCE_RE.test(reference) ? await Booking.findOne({ bookingReference: reference, user: userId }).populate(bookingPopulate) : null;
    if (!b) throw new AppError(404, 'Booking not found.', 'NOT_FOUND');
    return b;
  };

  r.post('/', limiters.booking, validateBody(createBookingSchema), async (req, res, next) => {
    try {
      const { booking, clientSecret, quote, reused } = await createBooking(req.user!.id, req.body as CreateBookingInput);
      const full = await Booking.findById(booking._id).populate(bookingPopulate);
      res.status(reused ? 200 : 201).json({ success: true, message: 'Booking started. Complete the payment to confirm it.', data: { booking: serializeBooking(full!), clientSecret, quote } });
    } catch (err) {
      next(err);
    }
  });

  r.get('/my', async (req, res, next) => {
    try {
      // Abandoned (expired) holds are noise, so they are not listed.
      const rows = await Booking.find({ user: req.user!.id, bookingStatus: { $ne: 'expired' } }).sort({ createdAt: -1 }).limit(100).populate(bookingPopulate);
      res.json({ success: true, message: 'Bookings loaded.', data: { bookings: rows.map((b) => serializeBooking(b)) } });
    } catch (err) {
      next(err);
    }
  });

  r.get('/my/:reference', async (req, res, next) => {
    try {
      const b = await ownBooking(req.user!.id, String(req.params.reference));
      res.json({ success: true, message: 'Booking loaded.', data: { booking: serializeBooking(b) } });
    } catch (err) {
      next(err);
    }
  });

  // The browser calls this after paying. The server checks the payment with Stripe itself.
  r.post('/:reference/verify-payment', async (req, res, next) => {
    try {
      const ref = String(req.params.reference);
      await ownBooking(req.user!.id, ref);
      const result = await confirmPayment(ref);
      const b = await ownBooking(req.user!.id, ref);
      res.json({ success: true, message: result === 'not_paid' ? 'The payment has not completed yet.' : 'Payment checked.', data: { result, booking: serializeBooking(b) } });
    } catch (err) {
      next(err);
    }
  });

  r.post('/:reference/cancel', async (req, res, next) => {
    try {
      const ref = String(req.params.reference);
      await ownBooking(req.user!.id, ref);
      const outcome = await cancelBooking(req.user!.id, ref);
      const b = await ownBooking(req.user!.id, ref);
      res.json({ success: true, message: outcome.refundFailed ? 'Your booking is cancelled. The refund needs a manual check and the resort will contact you.' : 'Your booking is cancelled.', data: { ...outcome, booking: serializeBooking(b) } });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
