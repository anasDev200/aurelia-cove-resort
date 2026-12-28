import type { Mail } from './mailer.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const eur = (cents: number) => `EUR ${(cents / 100).toFixed(2)}`;
const dateText = (d: Date) => d.toISOString().slice(0, 10);

export interface BookingMailData {
  reference: string; guestName: string; guestEmail: string; guestPhone?: string;
  roomName: string; unitCode?: string; checkIn: Date; checkOut: Date; checkInTime: string; checkOutTime: string;
  nights: number; adults: number; children: number; total: number;
}

const summaryLines = (b: BookingMailData) => [
  `Booking reference: ${b.reference}`,
  `Accommodation: ${b.roomName}`,
  `Check-in: ${dateText(b.checkIn)} from ${b.checkInTime}`,
  `Check-out: ${dateText(b.checkOut)} by ${b.checkOutTime}`,
  `Nights: ${b.nights}, guests: ${b.adults} adults${b.children ? `, ${b.children} children` : ''}`,
  `Total paid: ${eur(b.total)}`,
];
const wrap = (lines: string[]) => lines.map((l) => `<p>${esc(l)}</p>`).join('');

export function bookingConfirmedEmail(b: BookingMailData, accountUrl: string): Mail {
  const lines = [`Hello ${b.guestName},`, 'Your booking is confirmed and paid. Thank you.', ...summaryLines(b),
    'You can cancel free of charge until your check-in time from your account:', accountUrl];
  return { to: b.guestEmail, subject: `Booking confirmed ${b.reference}`, text: lines.join('\n'), html: wrap(lines) };
}

export function bookingCancelledEmail(b: BookingMailData, refunded: boolean): Mail {
  const lines = [`Hello ${b.guestName},`, `Your booking ${b.reference} has been cancelled.`,
    refunded ? `We have refunded ${eur(b.total)} to your original payment method. It can take several days to appear.` : 'No payment had been taken.'];
  return { to: b.guestEmail, subject: `Booking cancelled ${b.reference}`, text: lines.join('\n'), html: wrap(lines) };
}

export function managerNoShowEmail(to: string, b: BookingMailData, panelUrl: string): Mail {
  const lines = ['A guest has not arrived yet.', ...summaryLines(b).slice(0, 5),
    `Guest: ${b.guestName}`, `Email: ${b.guestEmail}`, `Phone: ${b.guestPhone ?? 'not provided'}`,
    `Unit: ${b.unitCode ?? 'n/a'}`, 'Please confirm whether the guest has arrived. You can mark the guest as arrived, or email the guest to ask why, in the arrivals list:', panelUrl];
  return { to, subject: `Guest not arrived: ${b.reference}`, text: lines.join('\n'), html: wrap(lines) };
}

export function arrivalInquiryEmail(b: BookingMailData, link: string, resortPhone?: string): Mail {
  const lines = [`Hello ${b.guestName},`, `We were expecting you at Aurelia Cove Resort for booking ${b.reference} (check-in ${dateText(b.checkIn)} from ${b.checkInTime}), but we have not seen you yet.`,
    'Please let us know what happened so we can help:', link,
    resortPhone ? `Or call us on ${resortPhone}.` : 'You can also reply to this email.'];
  const html = wrap(lines.slice(0, 3)) + `<p><a href="${esc(link)}">Tell us what happened</a></p>` +
    (resortPhone ? `<p>Or call us: <a href="tel:${esc(resortPhone.replace(/[^+\d]/g, ''))}">${esc(resortPhone)}</a></p>` : '<p>You can also reply to this email.</p>');
  return { to: b.guestEmail, subject: `We missed you: booking ${b.reference}`, text: lines.join('\n'), html };
}

export function managerResponseEmail(to: string, b: BookingMailData, reason: string, message: string): Mail {
  const lines = [`${b.guestName} replied about booking ${b.reference}.`, `Reason: ${reason}`, `Message: ${message || '(none)'}`, `Phone: ${b.guestPhone ?? 'not provided'}`];
  return { to, subject: `Guest replied: ${b.reference}`, text: lines.join('\n'), html: wrap(lines) };
}
