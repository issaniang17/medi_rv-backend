import { Global, INestApplication, Module } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { configureApp } from '../src/app.setup.js';
import { HealthModule } from '../src/health/health.module.js';

describe('API v1 Bootstrap & Health (e2e)', () => {
  let app: INestApplication;
  let queryMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryMock = vi.fn().mockResolvedValue([{ '?column?': 1 }]);

    @Global()
    @Module({
      providers: [{ provide: DataSource, useValue: { query: queryMock } }],
      exports: [DataSource],
    })
    class MockDatabaseModule {}

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [MockDatabaseModule, HealthModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health retourne 200 et database connected', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      database: 'connected',
      timezone: 'Africa/Dakar',
    });
  });

  it('GET /api/v1/health retourne 503 normalisé si la DB échoue', async () => {
    queryMock.mockRejectedValueOnce(new Error('DB down'));

    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);

    expect(response.body).toMatchObject({
      statusCode: 503,
      path: '/api/v1/health',
    });
  });

  it('GET /health sans préfixe /api/v1 retourne 404', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });

  it('GET /api/v1/route-inexistante retourne 404 formaté par AllExceptionsFilter', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/route-inexistante')
      .expect(404);

    expect(response.body).toMatchObject({
      statusCode: 404,
      path: '/api/v1/route-inexistante',
    });
  });
});
