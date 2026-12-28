import { expireUnpaidHolds } from '../services/bookings.js';
import { runNoShowAlerts } from '../services/noShow.js';

async function tick() {
  try {
    const expired = await expireUnpaidHolds();
    if (expired) console.log(`Released ${expired} unpaid booking hold(s).`);
    const alerted = await runNoShowAlerts();
    if (alerted) console.log(`Alerted managers about ${alerted} guest(s) who have not arrived.`);
  } catch (err) {
    console.error('Booking job failed:', err instanceof Error ? err.message : err);
  }
}

export function startBookingJobs() {
  void tick();
  setInterval(() => void tick(), 60_000).unref();
}
