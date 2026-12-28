import crypto from 'node:crypto';
import mongoose, { type Types } from 'mongoose';
import { env } from '../config/env.js';
import { AccommodationUnit, Booking, RoomType, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { zonedTimeToUtc, toDateOnly } from '../utils/dates.js';
import { fitsParty, freeUnits, loadRules, overlapFilter, validateStay } from './availability.js';
import { bookingCancelledEmail, bookingConfirmedEmail, type BookingMailData } from './emails.js';
import { sendMail } from './mailer.js';
import { getGateway } from './payments.js';
import { quote } from './pricing.js';

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
export const REFERENCE_RE = /^AC-[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/;
const MAX_PENDING_PER_USER = 3;

export function newReference(): string {
  const pick = () => Array.from({ length: 5 }, () => REF_ALPHABET[crypto.randomInt(REF_ALPHABET.length)]).join('');
  return `AC-${pick()}-${pick()}`;
}

export interface CreateBookingInput {
  roomTypeSlug: string; checkIn: string; checkOut: string; adults: number; children: number;
  phone: string; guestNote?: string; expectedTotal?: number;
}

type BookingDoc = NonNullable<Awaited<ReturnType<typeof Booking.findOne>>>;

export async function mailData(b: { _id: unknown }): Promise<BookingMailData> {
  const doc = await Booking.findById(b._id).populate<{ roomType: { name: string } }>('roomType', 'name').populate<{ unit: { unitCode: string } }>('unit', 'unitCode').lean();
  if (!doc?.guestDetails) throw new Error('Booking vanished.');
  const g = doc.guestDetails;
  const rules = await loadRules();
  return {
    reference: doc.bookingReference, guestName: g.name, guestEmail: g.email, guestPhone: g.phone ?? undefined,
    roomName: doc.roomType.name, unitCode: doc.unit.unitCode, checkIn: doc.checkIn, checkOut: doc.checkOut,
    checkInTime: rules.checkInTime, checkOutTime: rules.checkOutTime, nights: doc.nightCount, adults: doc.adults, children: doc.children ?? 0, total: doc.total,
  };
}

const background = (task: Promise<unknown>, what: string) => task.catch((err: unknown) => console.error(`${what} failed:`, err instanceof Error ? err.message : err));

export async function createBooking(userId: string, input: CreateBookingInput) {
  const gateway = getGateway();
  if (!gateway.configured) throw new AppError(503, 'Online payment is not available right now. Please try again later.', 'PAYMENTS_NOT_CONFIGURED');

  const rules = await loadRules();
  const { checkIn, checkOut, nights } = validateStay(input, rules);

  const [user, room] = await Promise.all([
    User.findById(userId),
    RoomType.findOne({ slug: input.roomTypeSlug, isPublished: true, isArchived: { $ne: true } }),
  ]);
  if (!user || !user.isActive) throw new AppError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
  if (!room) throw new AppError(404, 'Accommodation not found.', 'NOT_FOUND');

  if (!fitsParty(room, input.adults, input.children)) {
    throw new AppError(400, `This accommodation sleeps up to ${room.maxGuests} (${room.maxAdults} adults, ${room.maxChildren} children).`, 'CAPACITY_EXCEEDED', [{ path: 'adults', message: 'Too many guests for this accommodation.' }]);
  }

  const q = quote({ nightlyPrice: room.basePricePerNight, nights, serviceChargePercent: room.serviceChargePercent ?? 0, taxRatePercent: rules.taxRatePercent });
  if (q.total <= 0) throw new AppError(409, 'This accommodation cannot be booked online right now.', 'NOT_BOOKABLE');
  if (input.expectedTotal !== undefined && input.expectedTotal !== q.total) {
    throw new AppError(409, 'The price has changed. Please review the new total.', 'PRICE_CHANGED', [{ path: 'total', message: 'Price changed.', quote: q }]);
  }

  const now = new Date();
  // Same guest, same stay: return the booking they already started instead of holding a second room.
  const existing = await Booking.findOne({ user: user._id, roomType: room._id, checkIn, checkOut, bookingStatus: 'pending_payment', holdExpiresAt: { $gt: now } });
  if (existing?.payment?.intentId) {
    const intent = await gateway.retrieveIntent(existing.payment.intentId);
    return { booking: existing, clientSecret: intent.clientSecret, quote: q, reused: true };
  }
  const pending = await Booking.countDocuments({ user: user._id, bookingStatus: 'pending_payment', holdExpiresAt: { $gt: now } });
  if (pending >= MAX_PENDING_PER_USER) {
    throw new AppError(409, 'You have several unpaid bookings in progress. Finish or cancel one first.', 'TOO_MANY_PENDING');
  }

  const holdExpiresAt = new Date(now.getTime() + env.BOOKING_HOLD_MINUTES * 60_000);
  const checkInAt = zonedTimeToUtc(checkIn, rules.checkInTime, rules.timezone);
  if (checkInAt.getTime() <= now.getTime()) {
    throw new AppError(409, 'Check-in time for that date has already passed. Please choose a later date.', 'CHECK_IN_PASSED', [{ path: 'checkIn', message: 'Check-in time has passed.' }]);
  }

  let booking: BookingDoc | undefined;
  for (let attempt = 0; attempt < 3 && !booking; attempt++) {
    try {
      booking = await allocate();
    } catch (err) {
      if ((err as { code?: number }).code !== 11000 || attempt === 2) throw err; // duplicate reference: retry with a new one
    }
  }
  if (!booking) throw new AppError(500, 'Could not create the booking.', 'INTERNAL_ERROR');

  try {
    const intent = await gateway.createIntent({ amount: q.total, bookingReference: booking.bookingReference });
    booking.payment = { provider: 'stripe', intentId: intent.id, refundStatus: 'none' };
    await booking.save();
    return { booking, clientSecret: intent.clientSecret, quote: q, reused: false };
  } catch (err) {
    await releaseHold(booking._id, 'cancelled', 'Payment could not be started.');
    console.error('Payment intent failed:', err instanceof Error ? err.message : err);
    throw new AppError(502, 'We could not start the payment. Please try again.', 'PAYMENT_UNAVAILABLE');
  }

  /** Picks a free unit and creates the booking inside one transaction. Touching the unit document makes two simultaneous
   *  bookings of the same unit conflict, so one of them is retried and then sees the other's booking. */
  async function allocate(): Promise<BookingDoc> {
    return mongoose.connection.transaction(async (session) => {
      const free = await freeUnits(room!._id, checkIn, checkOut, session);
      const unit = free[0];
      if (!unit) throw new AppError(409, 'Sorry, that accommodation is no longer available for those dates. Please choose other dates or another room.', 'ROOM_UNAVAILABLE');
      await AccommodationUnit.updateOne({ _id: unit._id }, { $inc: { lockVersion: 1 } }, { session });
      const [created] = await Booking.create(
        [{
          bookingReference: newReference(), user: user!._id, roomType: room!._id, unit: unit._id, checkIn, checkOut, checkInAt, holdExpiresAt,
          nightCount: nights, adults: input.adults, children: input.children,
          guestDetails: { name: user!.name, email: user!.email, phone: input.phone },
          currency: 'EUR', nightlyPriceSnapshot: q.nightlyPrice, subtotal: q.subtotal, serviceCharge: q.serviceCharge,
          serviceChargePercentSnapshot: q.serviceChargePercent, taxRatePercentSnapshot: q.taxRatePercent, taxes: q.taxes, discount: 0, total: q.total,
          bookingStatus: 'pending_payment', paymentStatus: 'unpaid', guestNote: input.guestNote,
          cancellationPolicySnapshot: { rule: 'free_until_check_in_time', checkInAt, refund: 'full', afterCheckIn: 'no_refund' },
          statusHistory: [{ status: 'pending_payment', note: 'Booking started, waiting for payment.' }],
        }],
        { session },
      );
      return created!;
    });
  }
}

async function releaseHold(id: unknown, status: 'cancelled' | 'expired', note: string) {
  await Booking.updateOne(
    { _id: id, bookingStatus: 'pending_payment' },
    { $set: { bookingStatus: status, holdExpiresAt: new Date() }, $push: { statusHistory: { status, note, changedAt: new Date() } } },
  );
}

export type ConfirmResult = 'confirmed' | 'already_confirmed' | 'not_paid' | 'refunded';

/** Called by the browser after paying and by the Stripe webhook. Safe to call many times. Never trusts the caller:
 *  the payment is looked up with Stripe and must match this booking's amount. */
export async function confirmPayment(reference: string): Promise<ConfirmResult> {
  const booking = await Booking.findOne({ bookingReference: reference });
  if (!booking) throw new AppError(404, 'Booking not found.', 'NOT_FOUND');
  if (booking.paymentStatus === 'paid' && booking.bookingStatus !== 'pending_payment') return 'already_confirmed';
  if (!booking.payment?.intentId) throw new AppError(409, 'No payment was started for this booking.', 'NO_PAYMENT');

  const intent = await getGateway().retrieveIntent(booking.payment.intentId);
  if (intent.status !== 'succeeded') {
    if (intent.status === 'processing' && booking.paymentStatus !== 'pending') await Booking.updateOne({ _id: booking._id }, { paymentStatus: 'pending' });
    return 'not_paid';
  }
  if (intent.amount !== booking.total || intent.currency !== 'eur' || intent.metadata.bookingReference !== booking.bookingReference) {
    console.error(`Payment mismatch for ${reference}: got ${intent.amount} ${intent.currency}`);
    throw new AppError(409, 'The payment does not match this booking. Please contact the resort.', 'PAYMENT_MISMATCH');
  }

  const outcome = await mongoose.connection.transaction(async (session) => {
    const b = await Booking.findById(booking._id).session(session);
    if (!b) return 'refund' as const;
    if (b.bookingStatus === 'confirmed' || b.bookingStatus === 'checked_in') return 'already' as const;
    if (b.bookingStatus !== 'pending_payment' && b.bookingStatus !== 'expired') return 'refund' as const; // cancelled while paying
    // The hold may have lapsed: only keep the booking if the room is still free for these dates.
    const clash = await Booking.exists({ _id: { $ne: b._id }, unit: b.unit, ...overlapFilter(b.checkIn, b.checkOut) }).session(session);
    if (clash) return 'refund' as const;
    await AccommodationUnit.updateOne({ _id: b.unit }, { $inc: { lockVersion: 1 } }, { session });
    b.bookingStatus = 'confirmed';
    b.paymentStatus = 'paid';
    b.holdExpiresAt = undefined;
    if (b.payment) b.payment.paidAt = new Date();
    b.statusHistory.push({ status: 'confirmed', changedAt: new Date(), note: 'Payment received.' });
    await b.save({ session });
    return 'confirmed' as const;
  });

  if (outcome === 'already') return 'already_confirmed';
  if (outcome === 'refund') {
    await refundPayment(booking._id, 'The room was no longer available when the payment arrived.');
    await Booking.updateOne({ _id: booking._id, bookingStatus: { $in: ['pending_payment', 'expired'] } }, { bookingStatus: 'cancelled' });
    return 'refunded';
  }
  background(mailData(booking).then((d) => sendMail(bookingConfirmedEmail(d, `${env.CLIENT_ORIGIN}/booking/${booking.bookingReference}`))), 'Confirmation email');
  return 'confirmed';
}

/** Full refund of the booking's payment. Records the outcome; a failed refund is flagged for the resort to resolve by hand. */
export async function refundPayment(bookingId: unknown, note: string): Promise<boolean> {
  const b = await Booking.findById(bookingId);
  if (!b?.payment?.intentId || b.payment.refundStatus === 'succeeded') return b?.payment?.refundStatus === 'succeeded';
  try {
    const r = await getGateway().refund(b.payment.intentId);
    b.payment.refundId = r.id;
    b.payment.refundedAt = new Date();
    b.payment.refundStatus = 'succeeded';
    b.paymentStatus = 'refunded';
    b.statusHistory.push({ status: b.bookingStatus, changedAt: new Date(), note: `Refunded. ${note}` });
    await b.save();
    return true;
  } catch (err) {
    b.payment.refundStatus = 'failed';
    b.statusHistory.push({ status: b.bookingStatus, changedAt: new Date(), note: `REFUND FAILED, resolve manually. ${note}` });
    await b.save();
    console.error(`Refund failed for ${b.bookingReference}:`, err instanceof Error ? err.message : err);
    return false;
  }
}

export const canCancel = (b: { bookingStatus: string; checkInAt: Date }, now = new Date()) =>
  (b.bookingStatus === 'confirmed' || b.bookingStatus === 'pending_payment') && now.getTime() < b.checkInAt.getTime();

/** Guest cancellation: allowed any time until the check-in time, with a full refund. */
export async function cancelBooking(userId: string, reference: string, now = new Date()) {
  const b = await Booking.findOne({ bookingReference: reference, user: userId });
  if (!b) throw new AppError(404, 'Booking not found.', 'NOT_FOUND');
  if (!canCancel(b, now)) {
    const msg = b.bookingStatus === 'cancelled' ? 'This booking is already cancelled.'
      : b.bookingStatus === 'confirmed' || b.bookingStatus === 'pending_payment' ? 'Free cancellation ended at your check-in time. Please contact the resort.'
      : 'This booking can no longer be cancelled.';
    throw new AppError(409, msg, 'CANCELLATION_NOT_ALLOWED');
  }
  const wasPaid = b.paymentStatus === 'paid';
  // Claim the cancellation atomically so a double click cannot cancel (and refund) twice.
  const claimed = await Booking.findOneAndUpdate(
    { _id: b._id, bookingStatus: { $in: ['confirmed', 'pending_payment'] } },
    { $set: { bookingStatus: 'cancelled', holdExpiresAt: new Date(), 'cancellation.cancelledAt': now, 'cancellation.cancelledBy': userId, 'cancellation.reason': 'Cancelled by guest' },
      $push: { statusHistory: { status: 'cancelled', changedAt: now, changedBy: userId, note: 'Cancelled by guest.' } } },
    { returnDocument: 'after' },
  );
  if (!claimed) throw new AppError(409, 'This booking is already cancelled.', 'CANCELLATION_NOT_ALLOWED');

  let refunded = false;
  if (wasPaid) refunded = await refundPayment(b._id, 'Cancelled by guest before check-in time.');
  else if (b.payment?.intentId) background(getGateway().cancelIntent(b.payment.intentId), 'Cancel payment intent');
  if (wasPaid) await Booking.updateOne({ _id: b._id }, { 'cancellation.refundAmount': refunded ? b.total : 0 });

  background(mailData(b).then((d) => sendMail(bookingCancelledEmail(d, refunded))), 'Cancellation email');
  return { refunded, refundFailed: wasPaid && !refunded };
}

/** Releases rooms held by bookings that were never paid. Run by a job every minute. */
export async function expireUnpaidHolds(now = new Date()): Promise<number> {
  const stale = await Booking.find({ bookingStatus: 'pending_payment', holdExpiresAt: { $lte: now } }).select('_id payment.intentId').lean();
  let count = 0;
  for (const s of stale) {
    const r = await Booking.updateOne(
      { _id: s._id, bookingStatus: 'pending_payment', holdExpiresAt: { $lte: now } },
      { $set: { bookingStatus: 'expired' }, $push: { statusHistory: { status: 'expired', changedAt: now, note: 'Payment not completed in time.' } } },
    );
    if (r.modifiedCount) {
      count++;
      if (s.payment?.intentId) background(getGateway().cancelIntent(s.payment.intentId), 'Cancel expired payment intent');
    }
  }
  return count;
}

export async function paymentFailed(intentId: string) {
  await Booking.updateOne({ 'payment.intentId': intentId, paymentStatus: { $in: ['unpaid', 'pending'] } }, { paymentStatus: 'failed' });
}

export function serializeBooking(b: {
  bookingReference: string; bookingStatus: string; paymentStatus: string; checkIn: Date; checkOut: Date; checkInAt: Date; nightCount: number;
  adults: number; children?: number | null; currency: string; nightlyPriceSnapshot: number; subtotal: number; serviceCharge?: number | null;
  serviceChargePercentSnapshot?: number | null; taxRatePercentSnapshot?: number | null; taxes?: number | null; total: number; holdExpiresAt?: Date | null;
  guestNote?: string | null; createdAt?: Date; guestDetails?: { phone?: string | null } | null;
  roomType?: unknown; unit?: unknown; cancellation?: { cancelledAt?: Date | null; refundAmount?: number | null } | null;
  payment?: { refundStatus?: string | null } | null;
}, now = new Date()) {
  const room = b.roomType as { name?: string; slug?: string } | undefined;
  const unit = b.unit as { unitCode?: string; floor?: number } | undefined;
  return {
    reference: b.bookingReference, status: b.bookingStatus, paymentStatus: b.paymentStatus,
    roomType: room?.name ? { name: room.name, slug: room.slug } : null,
    unit: unit?.unitCode && ['confirmed', 'checked_in', 'checked_out'].includes(b.bookingStatus) ? { code: unit.unitCode, floor: unit.floor } : null,
    checkIn: toDateOnly(b.checkIn), checkOut: toDateOnly(b.checkOut), checkInAt: b.checkInAt, nights: b.nightCount, adults: b.adults, children: b.children ?? 0,
    price: { currency: b.currency, nightly: b.nightlyPriceSnapshot, subtotal: b.subtotal, serviceChargePercent: b.serviceChargePercentSnapshot ?? 0, serviceCharge: b.serviceCharge ?? 0, taxRatePercent: b.taxRatePercentSnapshot ?? 0, taxes: b.taxes ?? 0, total: b.total },
    phone: b.guestDetails?.phone ?? null, guestNote: b.guestNote ?? null, holdExpiresAt: b.bookingStatus === 'pending_payment' ? b.holdExpiresAt ?? null : null,
    canCancel: canCancel(b, now), cancelledAt: b.cancellation?.cancelledAt ?? null, refundFailed: b.payment?.refundStatus === 'failed', createdAt: b.createdAt,
  };
}

export const bookingPopulate = [{ path: 'roomType', select: 'name slug' }, { path: 'unit', select: 'unitCode floor' }];
export type { Types };
