import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { User } from '../models/index.js';

const email = process.env.MANAGER_SEED_EMAIL?.trim().toLowerCase();
const password = process.env.MANAGER_SEED_PASSWORD;
const name = process.env.MANAGER_SEED_NAME?.trim() || 'Resort Manager';

async function run() {
  if (!email || !password) {
    throw new Error('Set MANAGER_SEED_EMAIL and MANAGER_SEED_PASSWORD in server/.env first.');
  }
  if (password.length < 12) throw new Error('MANAGER_SEED_PASSWORD must be at least 12 characters.');

  await connectDb();
  const existing = await User.findOne({ email }).select('role').lean();
  if (existing?.role === 'admin') throw new Error('That email already belongs to an admin. Use a different MANAGER_SEED_EMAIL.');
  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne(
    { email },
    { $set: { name, role: 'manager', isActive: true, passwordHash }, $setOnInsert: { email } },
    { upsert: true },
  );
  console.log(`Manager ready: ${email}`);
}

run()
  .catch((err) => {
    console.error('Manager seed failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
