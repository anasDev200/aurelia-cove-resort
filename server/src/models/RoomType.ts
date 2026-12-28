import { Schema, model, type InferSchemaType } from 'mongoose';
import { BASE_CURRENCY } from '../config/resort.js';

const imageSchema = new Schema(
  { url: { type: String, required: true }, alt: { type: String, required: true, maxlength: 200 } },
  { _id: false },
);

const roomTypeSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
    category: { type: String, enum: ['room', 'suite', 'apartment', 'villa'], required: true },
    shortDescription: { type: String, required: true, maxlength: 240 },
    description: { type: String, required: true, maxlength: 4000 },
    maxAdults: { type: Number, required: true, min: 1, max: 20, validate: Number.isInteger },
    maxChildren: { type: Number, required: true, min: 0, max: 20, validate: Number.isInteger },
    maxGuests: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      validate: [
        { validator: Number.isInteger, message: 'maxGuests must be an integer.' },
        {
          validator(this: { maxAdults?: number }, v: number) {
            return this.maxAdults == null || v >= this.maxAdults;
          },
          message: 'maxGuests cannot be lower than maxAdults.',
        },
      ],
    },
    bedConfiguration: { type: String, required: true, maxlength: 160 },
    roomSize: { type: Number, required: true, min: 5, comment: 'square metres' },
    amenities: { type: [String], default: [] },
    images: { type: [imageSchema], default: [] },
    // Integer minor units (cents) in BASE_CURRENCY.
    basePricePerNight: { type: Number, required: true, min: 0, validate: Number.isInteger },
    // Percent added on top of the room total, set per room type (0-100, up to 2 decimals).
    serviceChargePercent: { type: Number, default: 0, min: 0, max: 100 },
    currency: { type: String, default: BASE_CURRENCY, enum: [BASE_CURRENCY] },
    isPublished: { type: Boolean, default: false },
    isFeatured: { type: Boolean, default: false },
    isArchived: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

roomTypeSchema.index({ isPublished: 1, category: 1, sortOrder: 1 });

export type RoomTypeDoc = InferSchemaType<typeof roomTypeSchema>;
export const RoomType = model('RoomType', roomTypeSchema);
