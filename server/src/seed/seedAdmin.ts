import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDb } from '../config/db.js';
import { User } from '../models/index.js';

const email = process.env.ADMIN_SEED_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_SEED_PASSWORD;
const name = process.env.ADMIN_SEED_NAME?.trim() || 'Resort Admin';

async function run() {
  if (!email || !password) {
    throw new Error('Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD in server/.env first.');
  }
  if (password.length < 12) throw new Error('ADMIN_SEED_PASSWORD must be at least 12 characters.');

  await connectDb();
  const passwordHash = await bcrypt.hash(password, 12);
  await User.updateOne(
    { email },
    { $set: { name, role: 'admin', isActive: true, passwordHash }, $setOnInsert: { email } },
    { upsert: true },
  );
  console.log(`Admin ready: ${email}`);
}

run()
  .catch((err) => {
    console.error('Admin seed failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
