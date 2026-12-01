import 'dotenv/config';
import bcrypt from 'bcrypt';
import {
  createFirstAdmin,
  readAdminSeedConfig,
  safeCommandError,
  withDataSource,
} from './admin-operations.js';
import { TypeOrmAdminUserStore } from './typeorm-admin-user-store.js';

async function main(): Promise<void> {
  const config = readAdminSeedConfig(process.env);
  const { default: AppDataSource } = await import('../data-source.js');
  const store = new TypeOrmAdminUserStore(AppDataSource);

  const result = await withDataSource(AppDataSource, () =>
    createFirstAdmin(store, config, (password, rounds) =>
      bcrypt.hash(password, rounds),
    ),
  );

  console.info(
    result === 'created'
      ? 'Le compte administrateur a été créé.'
      : 'Le compte administrateur existe déjà; aucune modification effectuée.',
  );
}

void main().catch((error: unknown) => {
  console.error(
    safeCommandError(error, 'La création du compte administrateur'),
  );
  process.exitCode = 1;
});
