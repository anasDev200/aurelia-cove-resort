import { Schema, model, type InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['guest', 'manager', 'admin'], default: 'guest', required: true },
    phone: { type: String, trim: true, maxlength: 30 },
    // ISO 3166-1 alpha-2 and ISO 4217. Used only to pre-select the display currency.
    country: { type: String, uppercase: true, trim: true, minlength: 2, maxlength: 2 },
    preferredCurrency: { type: String, uppercase: true, trim: true, minlength: 3, maxlength: 3 },
    isActive: { type: Boolean, default: true },
    emailVerifiedAt: { type: Date },
    // Sessions issued before this moment are rejected (set on password change).
    passwordChangedAt: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
