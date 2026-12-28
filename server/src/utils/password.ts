import bcrypt from 'bcrypt';
import { env } from '../config/env.js';

export const hashPassword = (plain: string) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);

let dummyHash: Promise<string> | undefined;

/**
 * Compare against a real hash when the user does not exist so response time does not reveal
 * whether an email is registered.
 */
export async function verifyPassword(plain: string, hash: string | undefined): Promise<boolean> {
  dummyHash ??= bcrypt.hash('not-a-real-password', env.BCRYPT_ROUNDS);
  return bcrypt.compare(plain, hash ?? (await dummyHash));
}
