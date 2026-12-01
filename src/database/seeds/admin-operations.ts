import { isEmail } from 'class-validator';
import { UserRole } from '../enums/index.js';

export const BCRYPT_ROUNDS = 12;
const BCRYPT_MAX_BYTES = 72;
const ADMIN_EMAIL_MAX_LENGTH = 150;

export class AdminCommandError extends Error {}

export interface AdminSeedConfig {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface AdminPasswordChangeConfig {
  email: string;
  newPassword: string;
}

export interface AdminAccount {
  id: string;
  role: UserRole;
  isActive: boolean;
}

export interface NewAdminAccount {
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface AdminUserStore {
  findByEmail(email: string): Promise<AdminAccount | null>;
  createAdmin(account: NewAdminAccount): Promise<void>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
}

export type PasswordHasher = (
  password: string,
  rounds: number,
) => Promise<string>;

export interface CliDataSource {
  initialize(): Promise<unknown>;
  destroy(): Promise<void>;
}

function requiredValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name]?.trim();
  if (!value) {
    throw new AdminCommandError(`${name} est obligatoire.`);
  }
  return value;
}

function requiredSecret(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value || value.trim().length === 0) {
    throw new AdminCommandError(`${name} est obligatoire.`);
  }
  return value;
}

function validateEmail(environment: NodeJS.ProcessEnv): string {
  const email = requiredValue(environment, 'ADMIN_EMAIL').toLowerCase();
  if (email.length > ADMIN_EMAIL_MAX_LENGTH || !isEmail(email)) {
    throw new AdminCommandError(
      'ADMIN_EMAIL doit contenir une adresse email valide.',
    );
  }
  return email;
}

function validatePassword(password: string, variableName: string): string {
  if (password.trim().length === 0 || Array.from(password).length < 16) {
    throw new AdminCommandError(
      `${variableName} doit contenir au moins 16 caractères.`,
    );
  }
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    throw new AdminCommandError(
      `${variableName} ne doit pas dépasser 72 octets en UTF-8.`,
    );
  }
  return password;
}

function requiredProfileValue(
  environment: NodeJS.ProcessEnv,
  name: string,
  maximumLength: number,
): string {
  const value = requiredValue(environment, name);
  if (Array.from(value).length > maximumLength) {
    throw new AdminCommandError(
      `${name} ne doit pas dépasser ${maximumLength} caractères.`,
    );
  }
  return value;
}

export function readAdminSeedConfig(
  environment: NodeJS.ProcessEnv,
): AdminSeedConfig {
  return {
    email: validateEmail(environment),
    password: validatePassword(
      requiredSecret(environment, 'ADMIN_PASSWORD'),
      'ADMIN_PASSWORD',
    ),
    firstName: requiredProfileValue(environment, 'ADMIN_FIRST_NAME', 100),
    lastName: requiredProfileValue(environment, 'ADMIN_LAST_NAME', 100),
    phone: requiredProfileValue(environment, 'ADMIN_PHONE', 30),
  };
}

export function readAdminPasswordChangeConfig(
  environment: NodeJS.ProcessEnv,
): AdminPasswordChangeConfig {
  return {
    email: validateEmail(environment),
    newPassword: validatePassword(
      requiredSecret(environment, 'ADMIN_NEW_PASSWORD'),
      'ADMIN_NEW_PASSWORD',
    ),
  };
}

export async function createFirstAdmin(
  store: AdminUserStore,
  config: AdminSeedConfig,
  hashPassword: PasswordHasher,
): Promise<'created' | 'already-exists'> {
  const existing = await store.findByEmail(config.email);
  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new AdminCommandError(
        'Cette adresse email est déjà utilisée par un compte qui n’est pas administrateur. Aucune modification effectuée.',
      );
    }
    return 'already-exists';
  }

  const passwordHash = await hashPassword(config.password, BCRYPT_ROUNDS);
  await store.createAdmin({
    email: config.email,
    passwordHash,
    firstName: config.firstName,
    lastName: config.lastName,
    phone: config.phone,
  });
  return 'created';
}

export async function changeAdminPassword(
  store: AdminUserStore,
  config: AdminPasswordChangeConfig,
  hashPassword: PasswordHasher,
): Promise<void> {
  const existing = await store.findByEmail(config.email);
  if (!existing) {
    throw new AdminCommandError('Aucun compte ne correspond à ADMIN_EMAIL.');
  }
  if (existing.role !== UserRole.ADMIN) {
    throw new AdminCommandError(
      'Le compte correspondant à ADMIN_EMAIL n’est pas administrateur.',
    );
  }

  const passwordHash = await hashPassword(config.newPassword, BCRYPT_ROUNDS);
  await store.updatePassword(existing.id, passwordHash);
}

export async function withDataSource<T>(
  dataSource: CliDataSource,
  operation: () => Promise<T>,
): Promise<T> {
  await dataSource.initialize();
  try {
    return await operation();
  } finally {
    await dataSource.destroy();
  }
}

export function safeCommandError(error: unknown, commandName: string): string {
  if (error instanceof AdminCommandError) {
    return error.message;
  }
  return `${commandName} a échoué. Les détails techniques sont masqués pour protéger les secrets.`;
}
