import {
  BadRequestException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { createHash } from 'node:crypto';
import { hashPassword, verifyPassword } from '../common/security/password-hasher.js';
import { PasswordResetToken } from '../database/entities/password-reset-token.entity.js';
import { User } from '../database/entities/user.entity.js';
import { UserRole } from '../database/enums/index.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { PasswordManagementService } from './password-management.service.js';
import { PasswordResetEmailService } from './password-reset-email.service.js';

const resetMessage = 'Si un compte correspond à cette adresse, les instructions pourront être envoyées si le service email est disponible.';
const userId = '36a1c0a0-d22f-4308-a0cf-987ad6219c75';

async function createHarness(options: {
  userExists?: boolean;
  emailConfigured?: boolean;
  sendEmail?: (email: string, token: string) => Promise<void>;
  resetToken?: PasswordResetToken | null;
} = {}) {
  const existingUser = Object.assign(new User(), {
    id: userId,
    firstName: 'Awa',
    lastName: 'Diop',
    email: 'awa@example.test',
    password: await hashPassword('Current-pass-123'),
    phone: '770000000',
    role: UserRole.PATIENT,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const userQuery = {
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(options.userExists === false ? null : existingUser),
  };
  const users = {
    createQueryBuilder: vi.fn(() => userQuery),
    findOne: vi.fn().mockResolvedValue(existingUser),
    save: vi.fn(async (user: User) => user),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
  };
  const tokenRow = options.resetToken === undefined ? null : options.resetToken;
  const tokens = {
    create: vi.fn((values: Partial<PasswordResetToken>) => Object.assign(new PasswordResetToken(), { id: 'reset-token-id', ...values })),
    save: vi.fn(async (record: PasswordResetToken) => record),
    update: vi.fn(async (criteria: { id?: string; userId?: string }, values: Partial<PasswordResetToken>) => {
      if (tokenRow && (!criteria.id || criteria.id === tokenRow.id)) Object.assign(tokenRow, values);
      return { affected: 1 };
    }),
    findOne: vi.fn(async () => tokenRow),
  };
  const manager = {
    getRepository: vi.fn((entity: typeof User | typeof PasswordResetToken) => entity === User ? users : tokens),
  };
  const dataSource = {
    transaction: vi.fn(async (callback: (manager: EntityManager) => unknown) => callback(manager as unknown as EntityManager)),
  };
  const emailService = {
    isConfigured: vi.fn(() => options.emailConfigured !== false),
    sendResetLink: vi.fn(options.sendEmail ?? (async () => undefined)),
  };
  const service = new PasswordManagementService(
    dataSource as unknown as DataSource,
    users as unknown as Repository<User>,
    tokens as unknown as Repository<PasswordResetToken>,
    emailService as unknown as PasswordResetEmailService,
  );
  return { service, existingUser, users, tokens, dataSource, emailService, userQuery };
}

function changeInput(overrides: Partial<ChangePasswordDto> = {}): ChangePasswordDto {
  return { currentPassword: 'Current-pass-123', newPassword: 'New-secret-456', confirmPassword: 'New-secret-456', ...overrides };
}

describe('PasswordManagementService', () => {
  it('changes an authenticated account password using its supplied user id and hashes the replacement', async () => {
    const { service, existingUser, users } = await createHarness();
    await expect(service.changePassword(userId, changeInput())).resolves.toBeUndefined();
    expect(users.createQueryBuilder).toHaveBeenCalledOnce();
    expect(users.save).toHaveBeenCalledOnce();
    const saved = users.save.mock.calls[0][0];
    expect(await verifyPassword('New-secret-456', saved.password)).toBe(true);
    expect(saved.password).not.toBe('New-secret-456');
    expect(existingUser.password).toBe(saved.password);
  });

  it('rejects an incorrect current password and does not update the account', async () => {
    const { service, users } = await createHarness();
    await expect(service.changePassword(userId, changeInput({ currentPassword: 'incorrect-password' })))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('rejects invalid, identical, and mismatching replacement passwords', async () => {
    const { service, existingUser, users } = await createHarness();
    await expect(service.changePassword(userId, changeInput({ newPassword: 'short', confirmPassword: 'short' })))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.changePassword(userId, changeInput({ newPassword: 'Current-pass-123', confirmPassword: 'Current-pass-123' })))
      .rejects.toBeInstanceOf(BadRequestException);
    await expect(service.changePassword(userId, changeInput({ confirmPassword: 'different-password' })))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(users.save).not.toHaveBeenCalled();
    expect(existingUser.password).not.toBe('New-secret-456');
  });

  it('returns the same generic response for known and unknown email addresses', async () => {
    const known = await createHarness();
    const unknown = await createHarness({ userExists: false });
    const first = await known.service.requestPasswordReset(' AWA@EXAMPLE.TEST ');
    const second = await unknown.service.requestPasswordReset('missing@example.test');
    expect(first).toEqual({ message: resetMessage });
    expect(second).toEqual(first);
    expect(unknown.tokens.save).not.toHaveBeenCalled();
    expect(known.emailService.sendResetLink).toHaveBeenCalledOnce();
  });

  it('does not look up or create a token when email delivery is unconfigured', async () => {
    const { service, users, tokens } = await createHarness({ emailConfigured: false });
    await expect(service.requestPasswordReset('awa@example.test'))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(users.createQueryBuilder).not.toHaveBeenCalled();
    expect(tokens.save).not.toHaveBeenCalled();
  });

  it('stores only a hash of a random token, expires it in 30 minutes, and invalidates prior tokens', async () => {
    const { service, tokens, emailService } = await createHarness();
    const before = Date.now();
    await service.requestPasswordReset('awa@example.test');
    const saved = tokens.save.mock.calls[0][0];
    const rawToken = emailService.sendResetLink.mock.calls[0][1];
    expect(rawToken).toHaveLength(43);
    expect(saved.tokenHash).toBe(createHash('sha256').update(rawToken).digest('hex'));
    expect(saved.tokenHash).not.toBe(rawToken);
    expect(saved.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30 * 60 * 1000);
    expect(saved.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 30 * 60 * 1000);
    expect(tokens.update).toHaveBeenCalledWith(expect.objectContaining({ userId, usedAt: expect.anything() }), { usedAt: expect.any(Date) });
  });

  it('invalidates a prior token on a second request and handles provider failures without revealing account existence', async () => {
    const successive = await createHarness();
    await successive.service.requestPasswordReset('awa@example.test');
    await successive.service.requestPasswordReset('awa@example.test');
    expect(successive.tokens.save).toHaveBeenCalledTimes(2);
    expect(successive.tokens.save.mock.calls[0][0].tokenHash).not.toBe(successive.tokens.save.mock.calls[1][0].tokenHash);

    const failedDelivery = await createHarness({ sendEmail: async () => { throw new Error('provider failure'); } });
    await expect(failedDelivery.service.requestPasswordReset('awa@example.test')).resolves.toEqual({ message: resetMessage });
    expect(failedDelivery.tokens.update).toHaveBeenCalledWith({ id: 'reset-token-id' }, { usedAt: expect.any(Date) });
  });

  it('accepts one valid reset token, hashes the password, and prevents replay', async () => {
    const token = 't'.repeat(43);
    const resetToken = Object.assign(new PasswordResetToken(), {
      id: 'reset-token-id',
      userId,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    const { service, users, tokens } = await createHarness({ resetToken });
    const payload: ResetPasswordDto = { token, newPassword: 'Reset-secret-789', confirmPassword: 'Reset-secret-789' };
    await expect(service.resetPassword(payload)).resolves.toBeUndefined();
    expect(users.update).toHaveBeenCalledWith({ id: userId }, { password: expect.any(String) });
    const storedHash = users.update.mock.calls[0][1].password as string;
    expect(await verifyPassword(payload.newPassword, storedHash)).toBe(true);
    expect(tokens.update).toHaveBeenCalledWith(expect.objectContaining({ userId, usedAt: expect.anything() }), { usedAt: expect.any(Date) });
    await expect(service.resetPassword(payload)).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['missing', null],
    ['expired', Object.assign(new PasswordResetToken(), { id: 'expired', userId, tokenHash: 'ignored', expiresAt: new Date(Date.now() - 1000), usedAt: null })],
    ['used', Object.assign(new PasswordResetToken(), { id: 'used', userId, tokenHash: 'ignored', expiresAt: new Date(Date.now() + 60_000), usedAt: new Date() })],
  ])('rejects a %s reset token', async (_label, resetToken) => {
    const { service } = await createHarness({ resetToken: resetToken as PasswordResetToken | null });
    await expect(service.resetPassword({ token: 't'.repeat(43), newPassword: 'Reset-secret-789', confirmPassword: 'Reset-secret-789' }))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
