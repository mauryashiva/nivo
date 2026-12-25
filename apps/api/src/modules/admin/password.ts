import { argon2, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const invitationCode = () => randomBytes(24).toString('base64url');

const derive = promisify(argon2);
const params = { memory: 65536, passes: 3, parallelism: 1, tagLength: 32 };
const version = 'argon2id-v1';

async function key(password: string, salt: string) {
  return derive('argon2id', { ...params, message: password, nonce: Buffer.from(salt, 'base64url') });
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('base64url');
  return [version, salt, (await key(password, salt)).toString('base64url')].join('$');
}
export async function matchesPassword(password: string, encoded?: string) {
  const [v, salt, hash] = encoded?.split('$') ?? [];
  // Do the same expensive work for unknown logins.
  const actual = await key(password, salt || randomBytes(16).toString('base64url'));
  const expected = Buffer.from(hash ?? '', 'base64url');
  return v === version && actual.length === expected.length && timingSafeEqual(actual, expected);
}
