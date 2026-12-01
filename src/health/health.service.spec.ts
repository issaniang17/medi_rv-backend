import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthService } from './health.service.js';

describe('HealthService', () => {
  let service: HealthService;
  let queryMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryMock = vi.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: DataSource,
          useValue: { query: queryMock },
        },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
  });

  it('retourne status ok quand PostgreSQL répond', async () => {
    queryMock.mockResolvedValue([{ '?column?': 1 }]);

    const result = await service.check();

    expect(queryMock).toHaveBeenCalledWith('SELECT 1');
    expect(result.status).toBe('ok');
    expect(result.database).toBe('connected');
    expect(result.timezone).toBe('Africa/Dakar');
    expect(typeof result.timestamp).toBe('string');
  });

  it('lève ServiceUnavailableException si PostgreSQL est inaccessible', async () => {
    queryMock.mockRejectedValue(new Error('Connection refused'));

    await expect(service.check()).rejects.toThrow(ServiceUnavailableException);
  });
});
