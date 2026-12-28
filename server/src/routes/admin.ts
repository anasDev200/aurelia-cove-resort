import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

// Confirms an admin session; the admin UI uses it to gate /admin. Real admin APIs arrive in Phase 6.
adminRouter.get('/session', (req, res) => {
  res.json({ success: true, message: 'Admin session active.', data: { user: req.user } });
});
