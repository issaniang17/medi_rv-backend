import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface HealthStatus {
  status: 'ok';
  database: 'connected';
  timezone: 'Africa/Dakar';
  timestamp: string;
}

/**
 * Vérifie l'état opérationnel de l'API et la connectivité à PostgreSQL (Neon).
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    @Inject(DataSource)
    private readonly dataSource: DataSource,
  ) {}

  async check(): Promise<HealthStatus> {
    try {
      await this.dataSource.query('SELECT 1');
      return {
        status: 'ok',
        database: 'connected',
        timezone: 'Africa/Dakar',
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      this.logger.error(
        'Échec de la vérification de connexion à PostgreSQL',
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'disconnected',
        message: 'La base de données PostgreSQL est inaccessible.',
      });
    }
  }
}
