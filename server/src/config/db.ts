import mongoose from 'mongoose';
import { env } from './env.js';

export async function connectDb(): Promise<void> {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 30000 });
}

export function dbState(): 'connected' | 'connecting' | 'disconnected' | 'disconnecting' {
  const map = ['disconnected', 'connected', 'connecting', 'disconnecting'] as const;
  return map[mongoose.connection.readyState as 0 | 1 | 2 | 3] ?? 'disconnected';
}
