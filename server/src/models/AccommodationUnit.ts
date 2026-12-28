import { Schema, model, type InferSchemaType } from 'mongoose';

const unitSchema = new Schema(
  {
    roomType: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true, index: true },
    unitCode: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 20 },
    floor: { type: Number, required: true, validate: Number.isInteger },
    status: { type: String, enum: ['active', 'maintenance', 'inactive'], default: 'active', required: true },
    // Bumped inside every booking transaction so two simultaneous bookings of one unit conflict and one retries.
    lockVersion: { type: Number, default: 0 },
    internalNotes: { type: String, maxlength: 2000, select: false }, // admin only
  },
  { timestamps: true },
);

export type UnitDoc = InferSchemaType<typeof unitSchema>;
export const AccommodationUnit = model('AccommodationUnit', unitSchema);
