export interface EnvironmentVariables {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  CORS_ORIGIN: string;
  DATABASE_URL: string;
  DB_SSL: string;
}

const VALID_NODE_ENVS = ['development', 'production', 'test'] as const;

/**
 * Valide les variables d'environnement au démarrage de l'application.
 * En mode `test`, `DATABASE_URL` est facultative pour permettre les tests unitaires isolés.
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = (config.NODE_ENV as string) || 'development';
  if (!VALID_NODE_ENVS.includes(nodeEnv as (typeof VALID_NODE_ENVS)[number])) {
    throw new Error(
      `NODE_ENV invalide ("${nodeEnv}"). Valeurs attendues : ${VALID_NODE_ENVS.join(', ')}.`,
    );
  }

  const rawPort = config.PORT ?? 3000;
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT invalide ("${String(rawPort)}"). Doit être un entier entre 1 et 65535.`);
  }

  const databaseUrl = typeof config.DATABASE_URL === 'string' ? config.DATABASE_URL.trim() : '';
  if (nodeEnv !== 'test' && !databaseUrl) {
    throw new Error(
      'DATABASE_URL est manquante dans backend/.env. Copiez backend/.env.example vers backend/.env et renseignez votre URL Neon.',
    );
  }

  const rawDbSsl = typeof config.DB_SSL === 'string' ? config.DB_SSL.trim().toLowerCase() : 'true';
  if (rawDbSsl !== 'true' && rawDbSsl !== 'false') {
    throw new Error(`DB_SSL invalide ("${rawDbSsl}"). Valeurs attendues : true ou false.`);
  }
  if (nodeEnv === 'production' && rawDbSsl !== 'true') {
    throw new Error('DB_SSL doit être true en production.');
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    PORT: port,
    CORS_ORIGIN: (config.CORS_ORIGIN as string) || 'http://localhost:5173',
    DATABASE_URL: databaseUrl,
    DB_SSL: rawDbSsl,
  };
}
