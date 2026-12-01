import { Test, TestingModule } from '@nestjs/testing';
import { HealthController } from './health.controller.js';
import { HealthService, HealthStatus } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  let healthService: { check: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    healthService = {
      check: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: healthService,
        },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('délègue la vérification au HealthService', async () => {
    const expected: HealthStatus = {
      status: 'ok',
      database: 'connected',
      timezone: 'Africa/Dakar',
      timestamp: '2026-12-01T01:00:00.000Z',
    };
    healthService.check.mockResolvedValue(expected);

    await expect(controller.check()).resolves.toEqual(expected);
  });
});
