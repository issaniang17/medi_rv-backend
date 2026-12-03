import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ChangePasswordDto } from './change-password.dto.js';
import { ForgotPasswordDto } from './forgot-password.dto.js';
import { ResetPasswordDto } from './reset-password.dto.js';

describe('Password DTOs', () => {
  it('requires all change-password fields', async () => {
    const dto = plainToInstance(ChangePasswordDto, { currentPassword: 'old' });
    expect((await validate(dto)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['newPassword', 'confirmPassword']),
    );
  });

  it('normalizes the email whitespace for a reset request', async () => {
    const dto = plainToInstance(ForgotPasswordDto, { email: '  AWA@example.test  ' });
    expect(dto.email).toBe('AWA@example.test');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects a malformed or missing reset token', async () => {
    const dto = plainToInstance(ResetPasswordDto, {
      token: 'short',
      newPassword: 'Secure-pass-123',
      confirmPassword: 'Secure-pass-123',
    });
    expect((await validate(dto)).map((error) => error.property)).toContain('token');
  });
});
