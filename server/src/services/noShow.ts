import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Booking, SiteSettings, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { toDateOnly } from '../utils/dates.js';
import { loadRules } from './availability.js';
import { mailData } from './bookings.js';
import { arrivalInquiryEmail, managerNoShowEmail, managerResponseEmail } from './emails.js';
import { sendMail } from './mailer.js';

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const DAY = 86_400_000;
const INQUIRY_TOKEN_DAYS = 7;
const RESEND_AFTER_MS = 30 * 60_000;
export const REASONS = ['coming_late', 'changed_plans', 'problem', 'other'] as const;
export type Reason = (typeof REASONS)[number];

/** Active managers; if there are none, active admins, so an alert is never silently lost. */
export async function getManagerRecipients(): Promise<string[]> {
  const managers = await User.find({ role: 'manager', isActive: true }).select('email').lean();
  if (managers.length) return managers.map((m) => m.email);
  return (await User.find({ role: 'admin', isActive: true }).select('email').lean()).map((a) => a.email);
}

const warned = new Set<string>();

/** Emails managers about confirmed guests who have not arrived `noShowAlertMinutes` after check-in time. Each booking alerts once. */
export async function runNoShowAlerts(now = new Date()): Promise<number> {
  const rules = await loadRules();
  const cutoff = new Date(now.getTime() - rules.noShowAlertMinutes * 60_000);
  const candidates = await Booking.find({
    bookingStatus: 'confirmed', noShowAlertSentAt: { $exists: false }, checkInAt: { $lte: cutoff, $gte: new Date(now.getTime() - 7 * DAY) },
  }).select('_id').lean();
  if (candidates.length === 0) return 0;

  const recipients = await getManagerRecipients();
  if (recipients.length === 0) {
    if (!warned.has('none')) console.warn('No active manager or admin to alert about guests who have not arrived.');
    warned.add('none');
    return 0;
  }

  let sent = 0;
  for (const c of candidates) {
    const claimed = await Booking.findOneAndUpdate({ _id: c._id, bookingStatus: 'confirmed', noShowAlertSentAt: { $exists: false } }, { noShowAlertSentAt: now });
    if (!claimed) continue; // another instance got it
    const data = await mailData(claimed);
    const results = await Promise.allSettled(recipients.map((to) => sendMail(managerNoShowEmail(to, data, `${env.CLIENT_ORIGIN}/manager/arrivals`))));
    if (results.every((r) => r.status === 'rejected')) await Booking.updateOne({ _id: c._id }, { $unset: { noShowAlertSentAt: 1 } }); // retry next tick
    else sent++;
  }
  return sent;
}

export async function listArrivals(now = new Date()) {
  const rules = await loadRules();
  const rows = await Booking.find({ bookingStatus: 'confirmed', checkInAt: { $lte: now }, checkOut: { $gt: new Date(now.getTime() - DAY) } })
    .sort({ checkInAt: 1 }).limit(200)
    .populate<{ roomType: { name: string } }>('roomType', 'name').populate<{ unit: { unitCode: string } }>('unit', 'unitCode').lean();
  return rows.map((b) => ({
    reference: b.bookingReference,
    guest: { name: b.guestDetails?.name, email: b.guestDetails?.email, phone: b.guestDetails?.phone ?? null },
    roomType: b.roomType.name, unit: b.unit.unitCode, checkIn: toDateOnly(b.checkIn), checkOut: toDateOnly(b.checkOut), checkInAt: b.checkInAt,
    alertDue: now.getTime() >= b.checkInAt.getTime() + rules.noShowAlertMinutes * 60_000, alertSentAt: b.noShowAlertSentAt ?? null,
    inquiry: b.arrivalInquiry?.sentAt ? { sentAt: b.arrivalInquiry.sentAt, response: b.arrivalInquiry.response?.respondedAt ? { reason: b.arrivalInquiry.response.reason, message: b.arrivalInquiry.response.message ?? '', respondedAt: b.arrivalInquiry.response.respondedAt } : null } : null,
  }));
}

async function confirmedBooking(reference: string) {
  const b = await Booking.findOne({ bookingReference: reference });
  if (!b) throw new AppError(404, 'Booking not found.', 'NOT_FOUND');
  if (b.bookingStatus !== 'confirmed') throw new AppError(409, `This booking is ${b.bookingStatus.replace('_', ' ')}, so this action is not available.`, 'INVALID_STATUS');
  return b;
}

export async function markArrived(reference: string, managerId: string, now = new Date()) {
  const b = await confirmedBooking(reference);
  const r = await Booking.updateOne({ _id: b._id, bookingStatus: 'confirmed' }, { $set: { bookingStatus: 'checked_in' }, $push: { statusHistory: { status: 'checked_in', changedAt: now, changedBy: managerId, note: 'Guest arrived.' } } });
  if (!r.modifiedCount) throw new AppError(409, 'This booking changed just now. Refresh the list.', 'INVALID_STATUS');
}

export async function markNoShow(reference: string, managerId: string, now = new Date()) {
  const b = await confirmedBooking(reference);
  if (now.getTime() < b.checkInAt.getTime()) throw new AppError(409, 'The guest is not due yet.', 'TOO_EARLY');
  const r = await Booking.updateOne({ _id: b._id, bookingStatus: 'confirmed' }, { $set: { bookingStatus: 'no_show' }, $push: { statusHistory: { status: 'no_show', changedAt: now, changedBy: managerId, note: 'Marked as no-show by manager.' } } });
  if (!r.modifiedCount) throw new AppError(409, 'This booking changed just now. Refresh the list.', 'INVALID_STATUS');
}

/** "Send now": emails the guest a private link to explain why they did not arrive, plus the resort phone number if configured. */
export async function sendArrivalInquiry(reference: string, managerId: string, now = new Date()) {
  const b = await confirmedBooking(reference);
  if (now.getTime() < b.checkInAt.getTime()) throw new AppError(409, 'The guest is not due yet.', 'TOO_EARLY');
  const last = b.arrivalInquiry?.sentAt;
  if (last && now.getTime() - last.getTime() < RESEND_AFTER_MS) throw new AppError(429, 'An email was sent to this guest a few minutes ago.', 'ALREADY_SENT_RECENTLY');

  const token = crypto.randomBytes(32).toString('hex');
  await Booking.updateOne({ _id: b._id }, {
    $set: { 'arrivalInquiry.sentAt': now, 'arrivalInquiry.sentBy': managerId, 'arrivalInquiry.tokenHash': sha256(token), 'arrivalInquiry.tokenExpiresAt': new Date(now.getTime() + INQUIRY_TOKEN_DAYS * DAY) },
    $unset: { 'arrivalInquiry.response': 1 },
  });
  const settings = await SiteSettings.findOne({ key: 'main' }).lean();
  const data = await mailData(b);
  await sendMail(arrivalInquiryEmail(data, `${env.CLIENT_ORIGIN}/arrival-response?token=${token}`, settings?.contact?.phone || undefined));
}

const invalidToken = () => new AppError(400, 'This link is invalid or has expired.', 'INVALID_TOKEN');

async function byToken(token: string, now: Date) {
  const b = await Booking.findOne({ 'arrivalInquiry.tokenHash': sha256(token), 'arrivalInquiry.tokenExpiresAt': { $gt: now } });
  if (!b) throw invalidToken();
  return b;
}

export async function lookupInquiry(token: string, now = new Date()) {
  const b = await byToken(token, now);
  const data = await mailData(b);
  return { reference: b.bookingReference, roomType: data.roomName, checkIn: toDateOnly(b.checkIn), checkOut: toDateOnly(b.checkOut), alreadyResponded: Boolean(b.arrivalInquiry?.response?.respondedAt) };
}

export async function respondToInquiry(token: string, reason: Reason, message: string, now = new Date()) {
  const b = await byToken(token, now);
  const claimed = await Booking.findOneAndUpdate(
    { _id: b._id, 'arrivalInquiry.response.respondedAt': { $exists: false } },
    { $set: { 'arrivalInquiry.response': { reason, message, respondedAt: now } } },
  );
  if (!claimed) throw new AppError(409, 'You have already replied. Thank you.', 'ALREADY_RESPONDED');
  const data = await mailData(b);
  const recipients = await getManagerRecipients();
  await Promise.allSettled(recipients.map((to) => sendMail(managerResponseEmail(to, data, reason.replace('_', ' '), message))));
}
