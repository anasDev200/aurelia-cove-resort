import { Schema, model, type InferSchemaType } from 'mongoose';
import { BASE_CURRENCY } from '../config/resort.js';

export const BOOKING_STATUSES = [
  'pending_payment',
  'confirmed',
  'checked_in',
  'checked_out',
  'cancelled',
  'no_show',
  'expired',
] as const;
/** Statuses that occupy a unit and therefore block overlapping bookings. */
export const BLOCKING_STATUSES = ['pending_payment', 'confirmed', 'checked_in'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'pending', 'paid', 'refunded', 'partially_refunded', 'failed'] as const;

const money = { type: Number, required: true, min: 0, validate: Number.isInteger }; // minor units

const bookingSchema = new Schema(
  {
    bookingReference: { type: String, required: true, unique: true, uppercase: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    roomType: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    unit: { type: Schema.Types.ObjectId, ref: 'AccommodationUnit', required: true },
    // Stored as UTC midnight of the calendar date in the resort timezone. checkOut is exclusive.
    checkInAt: { type: Date, required: true }, // exact instant of check-in time in the resort timezone; cancellation cutoff
    holdExpiresAt: { type: Date }, // while pending_payment the unit is held until this moment
    checkIn: { type: Date, required: true },
    checkOut: {
      type: Date,
      required: true,
      validate: {
        validator(this: { checkIn?: Date }, v: Date) {
          return !this.checkIn || v > this.checkIn;
        },
        message: 'checkOut must be after checkIn.',
      },
    },
    nightCount: { type: Number, required: true, min: 1, validate: Number.isInteger },
    adults: { type: Number, required: true, min: 1, validate: Number.isInteger },
    children: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    guestDetails: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: String,
    },
    // Price snapshot: later room-price changes must not rewrite this booking.
    currency: { type: String, default: BASE_CURRENCY, enum: [BASE_CURRENCY] },
    nightlyPriceSnapshot: money,
    subtotal: money,
    serviceCharge: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    serviceChargePercentSnapshot: { type: Number, default: 0 },
    taxRatePercentSnapshot: { type: Number, default: 0 },
    taxes: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    discount: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    total: money,
    // Informational only: what the guest saw. The charge is always `total` in BASE_CURRENCY.
    displayPrice: {
      currency: { type: String, uppercase: true, minlength: 3, maxlength: 3 },
      rate: { type: Number, min: 0 },
      total: { type: Number, min: 0 },
      rateDate: Date,
    },
    bookingStatus: { type: String, enum: BOOKING_STATUSES, default: 'pending_payment', required: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid', required: true },
    paymentMethod: { type: String, enum: ['online'], default: 'online' },
    payment: {
      provider: { type: String, enum: ['stripe'] },
      intentId: { type: String },
      paidAt: Date,
      refundId: String,
      refundedAt: Date,
      refundStatus: { type: String, enum: ['none', 'succeeded', 'failed'], default: 'none' },
    },
    guestNote: { type: String, maxlength: 1000 },
    adminNote: { type: String, maxlength: 2000, select: false }, // never returned to guests
    cancellationPolicySnapshot: { type: Schema.Types.Mixed },
    cancellation: {
      cancelledAt: Date,
      cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String, maxlength: 500 },
      refundAmount: { type: Number, min: 0 },
    },
    // Guest-did-not-arrive workflow
    noShowAlertSentAt: Date,
    arrivalInquiry: {
      sentAt: Date,
      sentBy: { type: Schema.Types.ObjectId, ref: 'User' },
      tokenHash: { type: String, select: false },
      tokenExpiresAt: Date,
      response: {
        reason: { type: String, enum: ['coming_late', 'changed_plans', 'problem', 'other'] },
        message: { type: String, maxlength: 500 },
        respondedAt: Date,
      },
    },
    statusHistory: [
      new Schema(
        {
          status: { type: String, enum: BOOKING_STATUSES, required: true },
          changedAt: { type: Date, default: Date.now },
          changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
          note: { type: String, maxlength: 500 },
        },
        { _id: false },
      ),
    ],
  },
  { timestamps: true },
);

// Availability: find blocking bookings for a unit that overlap a range.
bookingSchema.index({ unit: 1, bookingStatus: 1, checkIn: 1, checkOut: 1 });
bookingSchema.index({ roomType: 1, checkIn: 1, checkOut: 1 });
bookingSchema.index({ user: 1, createdAt: -1 });
bookingSchema.index({ bookingStatus: 1, checkIn: 1 });
bookingSchema.index({ bookingStatus: 1, checkInAt: 1 });
bookingSchema.index({ 'arrivalInquiry.tokenHash': 1 }, { sparse: true });
bookingSchema.index({ user: 1, bookingStatus: 1, holdExpiresAt: 1 });

export type BookingDoc = InferSchemaType<typeof bookingSchema>;
export const Booking = model('Booking', bookingSchema);
