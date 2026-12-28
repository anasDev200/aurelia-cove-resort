import { Schema, model } from 'mongoose';

// Only the SHA-256 hash of the emailed token is stored, so a database leak cannot be used to reset passwords.
const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB removes expired tokens

export const PasswordResetToken = model('PasswordResetToken', schema);
