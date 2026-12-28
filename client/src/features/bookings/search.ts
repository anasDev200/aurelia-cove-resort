import type { SearchParams } from './api';

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: 'Waiting for payment', confirmed: 'Confirmed', checked_in: 'Checked in', checked_out: 'Completed',
  cancelled: 'Cancelled', no_show: 'No-show', expired: 'Expired',
};

export interface SearchErrors { checkIn?: string; checkOut?: string; adults?: string; children?: string }

/** Quick checks for instant feedback. The server repeats every rule (including "not in the past"), because it is the real authority. */
export function validateSearch(v: { checkIn: string; checkOut: string; adults: string; children: string }): { errors: SearchErrors; params: SearchParams | null } {
  const errors: SearchErrors = {};
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(v.checkIn)) errors.checkIn = 'Choose a check-in date.';
  if (!re.test(v.checkOut)) errors.checkOut = 'Choose a check-out date.';
  if (!errors.checkIn && !errors.checkOut && v.checkOut <= v.checkIn) errors.checkOut = 'Check-out must be after check-in.';
  const adults = Number(v.adults);
  const children = Number(v.children);
  if (!Number.isInteger(adults) || adults < 1 || adults > 20) errors.adults = 'Enter 1 to 20 adults.';
  if (!Number.isInteger(children) || children < 0 || children > 20) errors.children = 'Enter 0 to 20 children.';
  if (Object.keys(errors).length) return { errors, params: null };
  return { errors, params: { checkIn: v.checkIn, checkOut: v.checkOut, adults, children } };
}
