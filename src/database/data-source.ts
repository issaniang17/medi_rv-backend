import 'dotenv/config';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DataSource } from 'typeorm';
import { normalizeDatabaseUrlForTls } from '../config/database-url.js';
import { validateEnv } from '../config/env.validation.js';
import {
  Appointment,
  Doctor,
  DoctorAvailability,
  DoctorUnavailability,
  PasswordResetToken,
  Service,
  User,
} from './entities/index.js';

const environment = validateEnv(process.env, { requireJwtSecret: false });
const databaseUrl =
  typeof environment.DATABASE_URL === 'string'
    ? environment.DATABASE_URL.trim()
    : '';

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL est requise pour exécuter les migrations TypeORM.',
  );
}

const databaseDirectory = dirname(fileURLToPath(import.meta.url));

const AppDataSource = new DataSource({
  type: 'postgres',
  url: normalizeDatabaseUrlForTls(databaseUrl),
  ssl: environment.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  uuidExtension: 'pgcrypto',
  installExtensions: false,
  entities: [
    User,
    Doctor,
    Service,
    DoctorAvailability,
    DoctorUnavailability,
    Appointment,
    PasswordResetToken,
  ],
  migrations: [join(databaseDirectory, 'migrations', '*.js')],
  migrationsTableName: 'typeorm_migrations',
  synchronize: false,
  migrationsRun: false,
  logging: false,
});

export default AppDataSource;
