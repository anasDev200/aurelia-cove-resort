import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { REFERENCE_RE } from '../services/bookings.js';
import { listArrivals, markArrived, markNoShow, sendArrivalInquiry } from '../services/noShow.js';
import { AppError } from '../utils/AppError.js';

export const managerRouter = Router();
managerRouter.use(requireAuth, requireRole('manager', 'admin'));

const ref = (v: unknown) => {
  const s = String(v);
  if (!REFERENCE_RE.test(s)) throw new AppError(404, 'Booking not found.', 'NOT_FOUND');
  return s;
};

// Confirmed guests whose check-in time has passed and who are not marked as arrived.
managerRouter.get('/arrivals', async (_req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store').json({ success: true, message: 'Arrivals loaded.', data: { arrivals: await listArrivals() } });
  } catch (err) {
    next(err);
  }
});

managerRouter.post('/bookings/:reference/arrived', async (req, res, next) => {
  try {
    await markArrived(ref(req.params.reference), req.user!.id);
    res.json({ success: true, message: 'Guest marked as arrived.', data: {} });
  } catch (err) {
    next(err);
  }
});

// "Send now": emails the guest asking why they have not arrived.
managerRouter.post('/bookings/:reference/send-inquiry', async (req, res, next) => {
  try {
    await sendArrivalInquiry(ref(req.params.reference), req.user!.id);
    res.json({ success: true, message: 'The guest has been emailed.', data: {} });
  } catch (err) {
    next(err);
  }
});

managerRouter.post('/bookings/:reference/no-show', async (req, res, next) => {
  try {
    await markNoShow(ref(req.params.reference), req.user!.id);
    res.json({ success: true, message: 'Booking marked as no-show.', data: {} });
  } catch (err) {
    next(err);
  }
});
