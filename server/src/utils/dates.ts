const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses "YYYY-MM-DD" as a real calendar date (rejects 2027-02-30, 2027-13-01, "2027-1-5"). Returns UTC midnight, or null. */
export function parseDateOnly(value: string): Date | null {
  const m = DATE_RE.exec(value);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date;
}

export const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);
export const nightsBetween = (checkIn: Date, checkOut: Date) => Math.round((checkOut.getTime() - checkIn.getTime()) / DAY_MS);
export const addDays = (d: Date, days: number) => new Date(d.getTime() + days * DAY_MS);

function safeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return timeZone;
  } catch {
    return 'UTC';
  }
}

/** Today's calendar date ("YYYY-MM-DD") in the resort's timezone. */
export function todayIn(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: safeZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Offset (ms) of `timeZone` from UTC at the given instant. */
function offsetAt(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(instant));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instant / 1000) * 1000;
}

/** The UTC instant at which the wall clock in `timeZone` reads `date` + `HH:mm`. Handles daylight-saving changes. */
export function zonedTimeToUtc(date: Date, hhmm: string, timeZone: string): Date {
  const tz = safeZone(timeZone);
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const wall = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), h, m);
  let guess = wall - offsetAt(wall, tz);
  guess = wall - offsetAt(guess, tz); // second pass fixes times near a DST switch
  return new Date(guess);
}
