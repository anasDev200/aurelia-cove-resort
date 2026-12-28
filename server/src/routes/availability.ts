import { Router } from 'express';
import { availabilityQuerySchema } from '../validators/booking.js';
import { searchAvailability } from '../services/availability.js';

export const availabilityRouter = Router();

// Public. Never cached: availability changes with every booking.
availabilityRouter.get('/availability', async (req, res, next) => {
  try {
    const q = availabilityQuerySchema.parse(req.query);
    const data = await searchAvailability(q);
    res.set('Cache-Control', 'no-store').json({ success: true, message: 'Availability loaded.', data });
  } catch (err) {
    next(err);
  }
});
