import {
  BCRYPT_MAX_PASSWORD_BYTES,
  hashPassword,
  validateNewPassword,
  verifyPassword,
} from './password-hasher.js';

describe('password hashing', () => {
  it('preserves password case and hashes with bcrypt cost 12', async () => {
    const password = 'Correct-Horse-Battery-123!';
    const hash = await hashPassword(password);

    expect(await verifyPassword(password, hash)).toBe(true);
    expect(await verifyPassword(password.toLowerCase(), hash)).toBe(false);
    expect(await verifyPassword(password, null)).toBe(false);
    expect(hash.split('$')[2]).toBe('12');
  });

  it('validates character count and bcrypt UTF-8 byte limit without normalizing', () => {
    const maximumAsciiPassword = 'a'.repeat(BCRYPT_MAX_PASSWORD_BYTES);
    expect(() => validateNewPassword(maximumAsciiPassword)).not.toThrow();
    expect(() => validateNewPassword('é'.repeat(37))).toThrow('72 octets');
    expect(() => validateNewPassword('short')).toThrow('16 caractères');
    expect(() => validateNewPassword('                ')).toThrow(
      '16 caractères',
    );
  });
});
