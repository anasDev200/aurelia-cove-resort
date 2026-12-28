import { Schema, model } from 'mongoose';
import { BASE_CURRENCY } from '../config/resort.js';

const imageSchema = new Schema({ url: { type: String, required: true }, alt: { type: String, required: true } }, { _id: false });

export const Facility = model(
  'Facility',
  new Schema(
    {
      name: { type: String, required: true, trim: true, maxlength: 120 },
      slug: { type: String, required: true, unique: true, lowercase: true },
      kind: { type: String, enum: ['lobby', 'dining', 'pool', 'wellness', 'garden', 'family', 'other'], required: true },
      summary: { type: String, required: true, maxlength: 240 },
      description: { type: String, required: true, maxlength: 3000 },
      images: { type: [imageSchema], default: [] },
      staffOnly: { type: Boolean, default: false },
      isPublished: { type: Boolean, default: true },
      sortOrder: { type: Number, default: 0 },
    },
    { timestamps: true },
  ),
);

const faqSchema = new Schema(
  {
    question: { type: String, required: true, unique: true, maxlength: 300 },
    answer: { type: String, required: true, maxlength: 3000 },
    topic: { type: String, required: true, maxlength: 60 },
    isPublished: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);
faqSchema.index({ isPublished: 1, sortOrder: 1 });
export const Faq = model('Faq', faqSchema);

export const Page = model(
  'Page',
  new Schema(
    {
      slug: { type: String, required: true, unique: true, lowercase: true },
      title: { type: String, required: true, maxlength: 160 },
      // Plain text / limited markdown. Never raw HTML; sanitised again on render.
      body: { type: String, required: true, maxlength: 20000 },
      isDraft: { type: Boolean, default: true, comment: 'true until legal/owner review' },
      isPublished: { type: Boolean, default: true },
    },
    { timestamps: true },
  ),
);

export const Offer = model(
  'Offer',
  new Schema(
    {
      title: { type: String, required: true, maxlength: 160 },
      slug: { type: String, required: true, unique: true, lowercase: true },
      summary: { type: String, required: true, maxlength: 300 },
      description: { type: String, maxlength: 3000 },
      image: imageSchema,
      validFrom: { type: Date, required: true },
      validTo: { type: Date, required: true },
      isPublished: { type: Boolean, default: false },
    },
    { timestamps: true },
  ),
);

export const Media = model(
  'Media',
  new Schema(
    {
      url: { type: String, required: true },
      publicId: { type: String, required: true, unique: true },
      alt: { type: String, default: '' },
      mimeType: { type: String, required: true },
      bytes: { type: Number, required: true, min: 0 },
      uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    },
    { timestamps: true },
  ),
);

export const AuditLog = model(
  'AuditLog',
  new Schema(
    {
      actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      action: { type: String, required: true, maxlength: 80 }, // e.g. roomType.price.update
      entityType: { type: String, required: true, maxlength: 60 },
      entityId: { type: Schema.Types.ObjectId },
      before: Schema.Types.Mixed,
      after: Schema.Types.Mixed,
      ip: String,
    },
    { timestamps: { createdAt: true, updatedAt: false } },
  ),
);

// Single-document site configuration (key = 'main'). Business values stay editable, never hardcoded.
export const SiteSettings = model(
  'SiteSettings',
  new Schema(
    {
      key: { type: String, required: true, unique: true, default: 'main' },
      resortName: { type: String, required: true },
      baseCurrency: { type: String, default: BASE_CURRENCY, enum: [BASE_CURRENCY] },
      timezone: { type: String, required: true }, // IANA, e.g. Europe/Rome
      checkInTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
      checkOutTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
      maxStayNights: { type: Number, default: 30, min: 1 },
      // One tax rate for the resort's country, applied to room total + service charge.
      taxRatePercent: { type: Number, default: 0, min: 0, max: 50 },
      // Minutes after check-in time before managers are told a guest has not arrived.
      noShowAlertMinutes: { type: Number, default: 120, min: 0, max: 1440 },
      hero: { title: String, subtitle: String, ctaLabel: String },
      contact: { address: String, phone: String, email: String },
      social: { instagram: String, facebook: String, x: String },
    },
    { timestamps: true },
  ),
);

// Display-only conversion rates; 1 BASE_CURRENCY = rates[code] units of that currency.
export const ExchangeRate = model(
  'ExchangeRate',
  new Schema(
    {
      base: { type: String, default: BASE_CURRENCY, enum: [BASE_CURRENCY] },
      rates: { type: Map, of: Number, required: true },
      source: { type: String, required: true },
      fetchedAt: { type: Date, required: true, index: true },
    },
    { timestamps: true },
  ),
);
