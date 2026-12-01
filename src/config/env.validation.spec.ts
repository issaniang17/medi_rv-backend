import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('accepte une configuration valide en mode development', () => {
    const result = validateEnv({
      NODE_ENV: 'development',
      PORT: '3000',
      DATABASE_URL: 'postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require',
    });

    expect(result).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      DB_SSL: 'true',
      CORS_ORIGIN: 'http://localhost:5173',
    });
  });

  it('refuse le démarrage hors mode test si DATABASE_URL est absente', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        PORT: '3000',
      }),
    ).toThrow('DATABASE_URL');
  });

  it('autorise DATABASE_URL absente en mode test', () => {
    const result = validateEnv({
      NODE_ENV: 'test',
    });

    expect(result.NODE_ENV).toBe('test');
    expect(result.PORT).toBe(3000);
  });

  it('rejette un PORT invalide', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'test',
        PORT: '99999',
      }),
    ).toThrow('PORT invalide');
  });

  it('refuse de désactiver TLS en production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        PORT: '3000',
        DATABASE_URL: 'postgresql://user:pass@ep-demo.neon.tech/neondb',
        DB_SSL: 'false',
      }),
    ).toThrow('DB_SSL doit être true en production');
  });

  it('refuse une valeur DB_SSL non prise en charge', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'test',
        DB_SSL: 'sometimes',
      }),
    ).toThrow('DB_SSL invalide');
  });
});
