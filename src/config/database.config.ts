import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { normalizeDatabaseUrlForTls } from './database-url.js';

/**
 * Construit les options TypeORM pour PostgreSQL (adapté à Neon avec SSL).
 */
export function buildTypeOrmOptions(configService: ConfigService): TypeOrmModuleOptions {
  const databaseUrl = configService.get<string>('DATABASE_URL');
  const useSsl = configService.get<string>('DB_SSL', 'true') !== 'false';
  const isDev = configService.get<string>('NODE_ENV', 'development') === 'development';

  return {
    type: 'postgres',
    url: databaseUrl ? normalizeDatabaseUrlForTls(databaseUrl) : undefined,
    ssl: useSsl ? { rejectUnauthorized: true } : false,
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    autoLoadEntities: true,
    // Toujours false : l'évolution du schéma passera par des migrations explicites.
    synchronize: false,
    migrationsRun: false,
    logging: isDev ? ['error', 'warn'] : ['error'],
    extra: {
      max: 10,
    },
  };
}
