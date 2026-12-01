import bcrypt from 'bcrypt';
import { describe, expect, it, vi } from 'vitest';
import {
  AdminCommandError,
  changeAdminPassword,
  createFirstAdmin,
  readAdminPasswordChangeConfig,
  readAdminSeedConfig,
  safeCommandError,
  withDataSource,
  type AdminAccount,
  type AdminSeedConfig,
  type AdminUserStore,
} from './admin-operations.js';
import { UserRole } from '../enums/index.js';
import { updatePasswordColumnOnly } from './typeorm-admin-user-store.js';

const validSeedConfig: AdminSeedConfig = {
  email: 'admin@example.test',
  password: 'a-fake-admin-password',
  firstName: 'Admin',
  lastName: 'MediRDV',
  phone: '+221000000000',
};

function createMemoryStore(initial?: AdminAccount): {
  store: AdminUserStore;
  created: Array<{ email: string; passwordHash: string }>;
  updated: Array<{ userId: string; passwordHash: string }>;
} {
  let account = initial ?? null;
  const created: Array<{ email: string; passwordHash: string }> = [];
  const updated: Array<{ userId: string; passwordHash: string }> = [];

  return {
    created,
    updated,
    store: {
      async findByEmail() {
        return account;
      },
      async createAdmin(input) {
        created.push({ email: input.email, passwordHash: input.passwordHash });
        account = { id: 'new-id', role: UserRole.ADMIN, isActive: true };
      },
      async updatePassword(userId, passwordHash) {
        updated.push({ userId, passwordHash });
      },
    },
  };
}

describe('admin seed operations', () => {
  it('normalizes the email and trims required profile values', () => {
    const config = readAdminSeedConfig({
      ADMIN_EMAIL: '  ADMIN@Example.test  ',
      ADMIN_PASSWORD: validSeedConfig.password,
      ADMIN_FIRST_NAME: '  Admin  ',
      ADMIN_LAST_NAME: '  MediRDV ',
      ADMIN_PHONE: ' +221000000000 ',
    });

    expect(config.email).toBe('admin@example.test');
    expect(config.firstName).toBe('Admin');
    expect(config.lastName).toBe('MediRDV');
    expect(config.phone).toBe('+221000000000');
  });

  it('preserves password whitespace instead of silently changing the secret', () => {
    const password = '  a-fake-admin-password  ';
    const config = readAdminSeedConfig({
      ADMIN_EMAIL: 'admin@example.test',
      ADMIN_PASSWORD: password,
      ADMIN_FIRST_NAME: 'Admin',
      ADMIN_LAST_NAME: 'MediRDV',
      ADMIN_PHONE: '000',
    });

    expect(config.password).toBe(password);
  });

  it('rejects passwords that are too short or exceed bcrypt’s UTF-8 byte limit', () => {
    expect(() =>
      readAdminSeedConfig({
        ADMIN_EMAIL: 'admin@example.test',
        ADMIN_PASSWORD: 'too-short',
        ADMIN_FIRST_NAME: 'Admin',
        ADMIN_LAST_NAME: 'MediRDV',
        ADMIN_PHONE: '000',
      }),
    ).toThrow(/au moins 16 caractères/);

    expect(() =>
      readAdminPasswordChangeConfig({
        ADMIN_EMAIL: 'admin@example.test',
        ADMIN_NEW_PASSWORD: '😀'.repeat(19),
      }),
    ).toThrow(/72 octets/);
  });

  it('creates an admin once and leaves an existing admin unchanged on rerun', async () => {
    const { store, created } = createMemoryStore();
    const hashPassword = vi.fn(async (password: string, rounds: number) =>
      bcrypt.hash(password, rounds),
    );

    expect(await createFirstAdmin(store, validSeedConfig, hashPassword)).toBe(
      'created',
    );
    expect(await createFirstAdmin(store, validSeedConfig, hashPassword)).toBe(
      'already-exists',
    );
    expect(created).toHaveLength(1);
    expect(hashPassword).toHaveBeenCalledTimes(1);
    expect(hashPassword).toHaveBeenCalledWith(validSeedConfig.password, 12);
  });

  it('refuses to promote an existing non-admin account without hashing or writing', async () => {
    const { store, created } = createMemoryStore({
      id: 'existing-id',
      role: UserRole.PATIENT,
      isActive: true,
    });
    const hashPassword = vi.fn(async () => 'unused-hash');

    await expect(
      createFirstAdmin(store, validSeedConfig, hashPassword),
    ).rejects.toThrow(/n’est pas administrateur/);
    expect(created).toHaveLength(0);
    expect(hashPassword).not.toHaveBeenCalled();
  });

  it('hashes a new password only for an existing admin account', async () => {
    const { store, updated } = createMemoryStore({
      id: 'admin-id',
      role: UserRole.ADMIN,
      isActive: true,
    });
    const newPassword = 'a-new-fake-admin-password';
    const config = readAdminPasswordChangeConfig({
      ADMIN_EMAIL: ' ADMIN@example.test ',
      ADMIN_NEW_PASSWORD: newPassword,
    });

    await changeAdminPassword(store, config, (password, rounds) =>
      bcrypt.hash(password, rounds),
    );

    expect(updated).toHaveLength(1);
    expect(updated[0].userId).toBe('admin-id');
    expect(updated[0].passwordHash).not.toBe(newPassword);
    expect(await bcrypt.compare(newPassword, updated[0].passwordHash)).toBe(
      true,
    );
  });

  it('updates only the password column and checks the target row', async () => {
    const query = vi.fn(async () => [{ id: 'admin-id' }]);

    await updatePasswordColumnOnly(query, 'admin-id', 'fake-password-hash');

    expect(query).toHaveBeenCalledWith(
      'UPDATE "users" SET "password" = $1 WHERE "id" = $2 RETURNING "id"',
      ['fake-password-hash', 'admin-id'],
    );
  });

  it('closes the DataSource after success and failure', async () => {
    const dataSource = {
      initialize: vi.fn(async () => dataSource),
      destroy: vi.fn(async () => undefined),
    };

    await expect(withDataSource(dataSource, async () => 'done')).resolves.toBe(
      'done',
    );
    expect(dataSource.destroy).toHaveBeenCalledTimes(1);

    await expect(
      withDataSource(dataSource, async () => {
        throw new Error('test failure');
      }),
    ).rejects.toThrow('test failure');
    expect(dataSource.destroy).toHaveBeenCalledTimes(2);
  });

  it('does not expose arbitrary error details in command logs', () => {
    const secret = 'fake-password-or-hash';
    const message = safeCommandError(new Error(secret), 'Test');

    expect(message).not.toContain(secret);
    expect(message).toContain('masqués');
    expect(
      safeCommandError(new AdminCommandError('Erreur de validation.'), 'Test'),
    ).toBe('Erreur de validation.');
  });

  it('requires a valid email address', () => {
    expect(() =>
      readAdminSeedConfig({
        ADMIN_EMAIL: 'not-an-email',
        ADMIN_PASSWORD: validSeedConfig.password,
        ADMIN_FIRST_NAME: 'Admin',
        ADMIN_LAST_NAME: 'MediRDV',
        ADMIN_PHONE: '000',
      }),
    ).toThrow(/adresse email valide/);
  });
});
