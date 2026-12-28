import { Router, type Response } from 'express';
import { z } from 'zod';
import { Facility, Faq, Offer, Page, RoomType, SiteSettings } from '../models/index.js';
import { currencySnapshot } from '../services/exchangeRates.js';
import { AppError } from '../utils/AppError.js';

export const publicRouter = Router();

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isSlug = (s: string) => s.length <= 120 && SLUG.test(s);

// Short cache on successful public reads only; errors are never cached, and this is never set on /auth or /admin.
const ok = (res: Response, message: string, data: unknown) => res.set('Cache-Control', 'public, max-age=30').json({ success: true, message, data });
const notFound = (what: string) => new AppError(404, `${what} not found.`, 'NOT_FOUND');

const roomCard = (r: Record<string, unknown>) => ({
  id: String(r._id), name: r.name, slug: r.slug, category: r.category, shortDescription: r.shortDescription,
  maxAdults: r.maxAdults, maxChildren: r.maxChildren, maxGuests: r.maxGuests, bedConfiguration: r.bedConfiguration,
  roomSize: r.roomSize, images: r.images ?? [], basePricePerNight: r.basePricePerNight, currency: r.currency,
  isFeatured: r.isFeatured,
});
const roomDetail = (r: Record<string, unknown>) => ({ ...roomCard(r), description: r.description, amenities: r.amenities ?? [] });

const listQuery = z.object({ category: z.enum(['room', 'suite', 'apartment', 'villa']).optional() });
const visibleRooms = { isPublished: true, isArchived: { $ne: true } };

publicRouter.get('/room-types', async (req, res, next) => {
  try {
    const { category } = listQuery.parse(req.query);
    const rooms = await RoomType.find({ ...visibleRooms, ...(category && { category }) }).sort({ sortOrder: 1, name: 1 }).lean();
    ok(res, 'Room types loaded.', { roomTypes: rooms.map(roomCard) });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/room-types/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug);
    const room = isSlug(slug) ? await RoomType.findOne({ ...visibleRooms, slug }).lean() : null;
    if (!room) throw notFound('Accommodation');
    ok(res, 'Room type loaded.', { roomType: roomDetail(room) });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/facilities', async (_req, res, next) => {
  try {
    const items = await Facility.find({ isPublished: true }).sort({ sortOrder: 1, name: 1 }).lean();
    ok(res, 'Facilities loaded.', {
      facilities: items.map((f) => ({ id: String(f._id), name: f.name, slug: f.slug, kind: f.kind, summary: f.summary, description: f.description, images: f.images ?? [], staffOnly: f.staffOnly })),
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/faqs', async (_req, res, next) => {
  try {
    const items = await Faq.find({ isPublished: true }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    ok(res, 'FAQs loaded.', { faqs: items.map((f) => ({ id: String(f._id), topic: f.topic, question: f.question, answer: f.answer })) });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/pages/:slug', async (req, res, next) => {
  try {
    const slug = String(req.params.slug);
    const page = isSlug(slug) ? await Page.findOne({ slug, isPublished: true }).lean() : null;
    if (!page) throw notFound('Page');
    ok(res, 'Page loaded.', { page: { slug: page.slug, title: page.title, body: page.body, isDraft: page.isDraft, updatedAt: page.updatedAt } });
  } catch (err) {
    next(err);
  }
});

// Only offers that are published and currently valid; expired and upcoming ones stay hidden.
publicRouter.get('/offers', async (_req, res, next) => {
  try {
    const now = new Date();
    const items = await Offer.find({ isPublished: true, validFrom: { $lte: now }, validTo: { $gte: now } }).sort({ validTo: 1 }).lean();
    ok(res, 'Offers loaded.', {
      offers: items.map((o) => ({ id: String(o._id), title: o.title, slug: o.slug, summary: o.summary, description: o.description ?? '', image: o.image ?? null, validFrom: o.validFrom, validTo: o.validTo })),
    });
  } catch (err) {
    next(err);
  }
});

// Safe subset of site settings. Contact fields can be empty until the owner fills them in.
publicRouter.get('/settings', async (_req, res, next) => {
  try {
    const s = await SiteSettings.findOne({ key: 'main' }).lean();
    if (!s) throw notFound('Site settings');
    ok(res, 'Settings loaded.', {
      settings: {
        resortName: s.resortName, baseCurrency: s.baseCurrency, timezone: s.timezone, checkInTime: s.checkInTime, checkOutTime: s.checkOutTime,
        maxStayNights: s.maxStayNights, hero: s.hero ?? {}, contact: s.contact ?? {}, social: s.social ?? {},
      },
    });
  } catch (err) {
    next(err);
  }
});

publicRouter.get('/currencies', async (_req, res, next) => {
  try {
    ok(res, 'Currencies loaded.', await currencySnapshot());
  } catch (err) {
    next(err);
  }
});
