import type { DataSource } from 'typeorm';
import { User } from '../entities/user.entity.js';
import { UserRole } from '../enums/index.js';
import type {
  AdminAccount,
  AdminUserStore,
  NewAdminAccount,
} from './admin-operations.js';
import { AdminCommandError } from './admin-operations.js';

type SqlQuery = (query: string, parameters: unknown[]) => Promise<unknown>;

export async function updatePasswordColumnOnly(
  query: SqlQuery,
  userId: string,
  passwordHash: string,
): Promise<void> {
  const rows = await query(
    'UPDATE "users" SET "password" = $1 WHERE "id" = $2 RETURNING "id"',
    [passwordHash, userId],
  );

  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new AdminCommandError('Le mot de passe n’a pas pu être mis à jour.');
  }
}

export class TypeOrmAdminUserStore implements AdminUserStore {
  constructor(private readonly dataSource: DataSource) {}

  async findByEmail(email: string): Promise<AdminAccount | null> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .select(['user.id', 'user.role', 'user.isActive'])
      .where('LOWER(user.email) = :email', { email })
      .getOne();

    return user
      ? {
          id: user.id,
          role: user.role,
          isActive: user.isActive,
        }
      : null;
  }

  async createAdmin(account: NewAdminAccount): Promise<void> {
    const repository = this.dataSource.getRepository(User);
    const user = repository.create({
      email: account.email,
      password: account.passwordHash,
      firstName: account.firstName,
      lastName: account.lastName,
      phone: account.phone,
      role: UserRole.ADMIN,
      isActive: true,
    });
    await repository.save(user);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<void> {
    await updatePasswordColumnOnly(
      (query, parameters) => this.dataSource.query(query, parameters),
      userId,
      passwordHash,
    );
  }
}
