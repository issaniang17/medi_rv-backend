import { Controller, Get } from '@nestjs/common';
import { HealthService, HealthStatus } from './health.service.js';

/**
 * Expose le point de contrôle de santé sous `GET /api/v1/health`.
 */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check(): Promise<HealthStatus> {
    return this.healthService.check();
  }
}
