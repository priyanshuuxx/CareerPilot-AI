import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const keyLength = 64;

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, keyLength) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}

export async function validPassword(password: string, stored?: string) {
  const [salt, hash] = (stored ?? `00000000000000000000000000000000:${'00'.repeat(keyLength)}`).split(':');
  const key = await derive(password, salt, keyLength) as Buffer;
  return timingSafeEqual(key, Buffer.from(hash, 'hex')) && Boolean(stored);
}

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const sessionToken = () => randomBytes(32).toString('hex');

export type Role = 'candidate' | 'admin';
export function hasRole(role: unknown, required: Role): boolean {
  return role === required || (required === 'candidate' && role === 'admin');
}
