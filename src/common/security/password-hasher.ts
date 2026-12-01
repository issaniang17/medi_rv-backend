import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';

export const PASSWORD_HASH_ROUNDS = 12;
export const BCRYPT_MAX_PASSWORD_BYTES = 72;

export class InvalidPasswordError extends Error {}

let dummyPasswordHash: Promise<string> | undefined;

export function validateNewPassword(password: string): void {
  // Le mot de passe est seulement vérifié ici : il n'est jamais nettoyé ni mis en minuscules.
  if (password.trim().length === 0 || Array.from(password).length < 8) {
    throw new InvalidPasswordError(
      'Le mot de passe doit contenir au moins 16 caractères.',
    );
  }
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw new InvalidPasswordError(
      'Le mot de passe dépasse la limite de 72 octets de bcrypt.',
    );
  }
}

export async function hashPassword(
  password: string,
  rounds = PASSWORD_HASH_ROUNDS,
): Promise<string> {
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw new InvalidPasswordError(
      'Le mot de passe dépasse la limite de 72 octets de bcrypt.',
    );
  }
  return bcrypt.hash(password, rounds);
}

export async function verifyPassword(
  password: string,
  passwordHash: string | null,
): Promise<boolean> {
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    await consumeDummyPasswordWork('invalid-password-length');
    return false;
  }
  if (!passwordHash) {
    await consumeDummyPasswordWork(password);
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}

async function consumeDummyPasswordWork(password: string): Promise<void> {
  dummyPasswordHash ??= hashPassword(randomBytes(32).toString('base64url'));
  await bcrypt.compare(password, await dummyPasswordHash);
}
