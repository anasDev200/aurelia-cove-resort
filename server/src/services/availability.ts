import type { ClientSession, Types } from 'mongoose';
import { AccommodationUnit, Booking, RoomType, SiteSettings } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { addDays, nightsBetween, parseDateOnly, todayIn } from '../utils/dates.js';
import { quote } from './pricing.js';

export const MAX_GUESTS_PER_FIELD = 20;
const MAX_ADVANCE_DAYS = 730;

export interface BookingRules {
  timezone: string;
  checkInTime: string;
  checkOutTime: string;
  maxStayNights: number;
  taxRatePercent: number;
  noShowAlertMinutes: number;
}

export async function loadRules(): Promise<BookingRules> {
  const s = await SiteSettings.findOne({ key: 'main' }).lean();
  if (!s) throw new AppError(503, 'Booking is not available yet.', 'SETTINGS_MISSING');
  return {
    timezone: s.timezone, checkInTime: s.checkInTime, checkOutTime: s.checkOutTime,
    maxStayNights: s.maxStayNights ?? 30, taxRatePercent: s.taxRatePercent ?? 0, noShowAlertMinutes: s.noShowAlertMinutes ?? 120,
  };
}

const bad = (errors: { path: string; message: string }[]) => new AppError(400, 'Please check the dates and guests.', 'VALIDATION_ERROR', errors);

/** Validates a stay request against the resort's rules. Dates are calendar dates in the resort timezone. */
export function validateStay(input: { checkIn: string; checkOut: string; adults: number; children: number }, rules: BookingRules, now = new Date()) {
  const errors: { path: string; message: string }[] = [];
  const checkIn = parseDateOnly(input.checkIn);
  const checkOut = parseDateOnly(input.checkOut);
  if (!checkIn) errors.push({ path: 'checkIn', message: 'Enter a valid check-in date.' });
  if (!checkOut) errors.push({ path: 'checkOut', message: 'Enter a valid check-out date.' });
  if (!Number.isInteger(input.adults) || input.adults < 1 || input.adults > MAX_GUESTS_PER_FIELD) errors.push({ path: 'adults', message: `Adults must be between 1 and ${MAX_GUESTS_PER_FIELD}.` });
  if (!Number.isInteger(input.children) || input.children < 0 || input.children > MAX_GUESTS_PER_FIELD) errors.push({ path: 'children', message: `Children must be between 0 and ${MAX_GUESTS_PER_FIELD}.` });
  if (!checkIn || !checkOut) throw bad(errors);

  const today = parseDateOnly(todayIn(rules.timezone, now))!;
  if (checkIn < today) errors.push({ path: 'checkIn', message: 'Check-in cannot be in the past.' });
  if (checkIn > addDays(today, MAX_ADVANCE_DAYS)) errors.push({ path: 'checkIn', message: 'Bookings open up to two years ahead.' });
  if (checkOut <= checkIn) errors.push({ path: 'checkOut', message: 'Check-out must be after check-in.' });
  else if (nightsBetween(checkIn, checkOut) > rules.maxStayNights) errors.push({ path: 'checkOut', message: `The longest stay is ${rules.maxStayNights} nights.` });
  if (errors.length) throw bad(errors);
  return { checkIn, checkOut, nights: nightsBetween(checkIn, checkOut) };
}

export const fitsParty = (room: { maxAdults: number; maxChildren: number; maxGuests: number }, adults: number, children: number) =>
  adults <= room.maxAdults && children <= room.maxChildren && adults + children <= room.maxGuests;

/** Bookings that occupy a unit for part of [checkIn, checkOut): confirmed/checked-in, or an unpaid hold that has not expired. */
export function overlapFilter(checkIn: Date, checkOut: Date, now = new Date()): Record<string, unknown> {
  return {
    checkIn: { $lt: checkOut },
    checkOut: { $gt: checkIn },
    $or: [{ bookingStatus: { $in: ['confirmed', 'checked_in'] } }, { bookingStatus: 'pending_payment', holdExpiresAt: { $gt: now } }],
  };
}

/** Active units of a room type that are free for the whole range. */
export async function freeUnits(roomTypeId: Types.ObjectId, checkIn: Date, checkOut: Date, session?: ClientSession) {
  const units = await AccommodationUnit.find({ roomType: roomTypeId, status: 'active' }).sort({ unitCode: 1 }).session(session ?? null).lean();
  if (units.length === 0) return [];
  const busy = await Booking.find({ unit: { $in: units.map((u) => u._id) }, ...overlapFilter(checkIn, checkOut) }).session(session ?? null).distinct('unit');
  const busyIds = new Set(busy.map(String));
  return units.filter((u) => !busyIds.has(String(u._id)));
}

export async function searchAvailability(input: { checkIn: string; checkOut: string; adults: number; children: number }) {
  const rules = await loadRules();
  const { checkIn, checkOut, nights } = validateStay(input, rules);

  const rooms = await RoomType.find({ isPublished: true, isArchived: { $ne: true } }).sort({ sortOrder: 1, name: 1 }).lean();
  const units = await AccommodationUnit.find({ status: 'active' }).select('_id roomType').lean();
  const busy = new Set((await Booking.find({ unit: { $in: units.map((u) => u._id) }, ...overlapFilter(checkIn, checkOut) }).distinct('unit')).map(String));

  const results = rooms.map((room) => {
    const available = units.filter((u) => String(u.roomType) === String(room._id) && !busy.has(String(u._id))).length;
    const fits = fitsParty(room, input.adults, input.children);
    return {
      roomTypeId: String(room._id), slug: room.slug, name: room.name,
      fits, availableUnits: fits ? available : 0, available: fits && available > 0,
      quote: quote({ nightlyPrice: room.basePricePerNight, nights, serviceChargePercent: room.serviceChargePercent ?? 0, taxRatePercent: rules.taxRatePercent }),
    };
  });
  return { checkIn: input.checkIn, checkOut: input.checkOut, nights, adults: input.adults, children: input.children, checkInTime: rules.checkInTime, checkOutTime: rules.checkOutTime, results };
}
