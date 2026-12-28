import { Router } from 'express';
import { AuditLog, SiteSettings } from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { settingsPatchSchema } from '../validators/booking.js';
import { AppError } from '../utils/AppError.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

// Confirms an admin session; the admin UI uses it to gate /admin. Real admin APIs arrive in Phase 6.
adminRouter.get('/session', (req, res) => {
  res.json({ success: true, message: 'Admin session active.', data: { user: req.user } });
});

// Operational settings an admin may change: tax rate (resort country) and how long after check-in time managers are alerted.
adminRouter.patch('/settings', validateBody(settingsPatchSchema), async (req, res, next) => {
  try {
    const before = await SiteSettings.findOne({ key: 'main' }).lean();
    if (!before) throw new AppError(404, 'Site settings not found.', 'NOT_FOUND');
    const after = await SiteSettings.findOneAndUpdate({ key: 'main' }, { $set: req.body }, { returnDocument: 'after', runValidators: true }).lean();
    await AuditLog.create({
      actor: req.user!.id, action: 'settings.update', entityType: 'SiteSettings', entityId: before._id,
      before: { taxRatePercent: before.taxRatePercent, noShowAlertMinutes: before.noShowAlertMinutes },
      after: { taxRatePercent: after?.taxRatePercent, noShowAlertMinutes: after?.noShowAlertMinutes }, ip: req.ip,
    });
    res.json({ success: true, message: 'Settings updated.', data: { taxRatePercent: after?.taxRatePercent, noShowAlertMinutes: after?.noShowAlertMinutes } });
  } catch (err) {
    next(err);
  }
});
