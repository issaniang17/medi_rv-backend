import 'dotenv/config';
import bcrypt from 'bcrypt';
import {
  changeAdminPassword,
  readAdminPasswordChangeConfig,
  safeCommandError,
  withDataSource,
} from './admin-operations.js';
import { TypeOrmAdminUserStore } from './typeorm-admin-user-store.js';

async function main(): Promise<void> {
  const config = readAdminPasswordChangeConfig(process.env);
  const { default: AppDataSource } = await import('../data-source.js');
  const store = new TypeOrmAdminUserStore(AppDataSource);

  await withDataSource(AppDataSource, () =>
    changeAdminPassword(store, config, (password, rounds) =>
      bcrypt.hash(password, rounds),
    ),
  );

  console.info('Le mot de passe administrateur a été mis à jour.');
}

void main().catch((error: unknown) => {
  console.error(
    safeCommandError(error, 'Le changement du mot de passe administrateur'),
  );
  process.exitCode = 1;
});
