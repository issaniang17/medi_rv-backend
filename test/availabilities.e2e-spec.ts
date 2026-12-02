import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy.js';
import { DoctorAvailability } from '../src/database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../src/database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../src/database/entities/doctor.entity.js';
import { User } from '../src/database/entities/user.entity.js';
import {
  DayOfWeek,
  DoctorStatus,
  UserRole,
} from '../src/database/enums/index.js';
import {
  DoctorAvailabilitiesController,
  DoctorUnavailabilitiesController,
  PublicAvailabilitiesController,
} from '../src/availabilities/availabilities.controller.js';
import { AvailabilitiesService } from '../src/availabilities/availabilities.service.js';

const jwtSecret = 'availability-e2e-secret-with-at-least-32-bytes';
const ids = {
  approvedUser: '66a7be31-a809-4b6c-9e03-3baab12a0001',
  pendingUser: '66a7be31-a809-4b6c-9e03-3baab12a0002',
  inactiveUser: '66a7be31-a809-4b6c-9e03-3baab12a0003',
  patientUser: '66a7be31-a809-4b6c-9e03-3baab12a0004',
  approvedDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0005',
  pendingDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0006',
  availability: '66a7be31-a809-4b6c-9e03-3baab12a0007',
};

describe('Availabilities API (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let serviceMock: Record<string, ReturnType<typeof vi.fn>>;
  const users = new Map<string, User>();
  const doctors = new Map<string, Doctor>();

  beforeAll(async () => {
    const userRepository = {
      findOne: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(users.get(where.id) ?? null),
      ),
    };
    const doctorRepository = {
      findOne: vi.fn(({ where }: { where: { userId?: string } }) =>
        Promise.resolve(
          [...doctors.values()].find(
            (doctor) => doctor.userId === where.userId,
          ) ?? null,
        ),
      ),
    };
    serviceMock = {
      createAvailability: vi.fn().mockResolvedValue({
        id: ids.availability,
        day: DayOfWeek.MONDAY,
        startTime: '09:00',
        endTime: '12:00',
      }),
      listAvailabilities: vi.fn().mockResolvedValue([]),
      updateAvailability: vi.fn().mockResolvedValue({
        id: ids.availability,
        day: DayOfWeek.MONDAY,
        startTime: '10:00',
        endTime: '12:00',
      }),
      deleteAvailability: vi.fn().mockResolvedValue(undefined),
      createUnavailability: vi.fn().mockResolvedValue({
        id: ids.availability,
        date: '2030-01-07',
        isFullDay: true,
        startTime: null,
        endTime: null,
        reason: null,
      }),
      listUnavailabilities: vi.fn().mockResolvedValue([]),
      updateUnavailability: vi.fn().mockResolvedValue({
        id: ids.availability,
        date: '2030-01-07',
        isFullDay: false,
        startTime: '14:00',
        endTime: '16:00',
        reason: null,
      }),
      deleteUnavailability: vi.fn().mockResolvedValue(undefined),
      getPublicAvailability: vi.fn().mockResolvedValue({
        weeklyAvailabilities: [
          { day: DayOfWeek.MONDAY, startTime: '09:00', endTime: '12:00' },
        ],
        unavailabilities: [
          {
            date: '2030-01-07',
            isFullDay: false,
            startTime: '14:00',
            endTime: '16:00',
          },
        ],
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: jwtSecret,
          signOptions: {
            expiresIn: '15m',
            issuer: 'medirdv',
            audience: 'medirdv-api',
          },
        }),
      ],
      controllers: [
        DoctorAvailabilitiesController,
        DoctorUnavailabilitiesController,
        PublicAvailabilitiesController,
      ],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => jwtSecret } },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Doctor), useValue: doctorRepository },
        { provide: getRepositoryToken(DoctorAvailability), useValue: {} },
        { provide: getRepositoryToken(DoctorUnavailability), useValue: {} },
        { provide: AvailabilitiesService, useValue: serviceMock },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    app.useGlobalGuards(
      moduleFixture.get(JwtAuthGuard),
      moduleFixture.get(RolesGuard),
    );
    jwt = moduleFixture.get(JwtService);
    await app.init();
  });

  beforeEach(() => {
    users.clear();
    doctors.clear();
    users.set(ids.approvedUser, {
      id: ids.approvedUser,
      email: 'approved@example.test',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.pendingUser, {
      id: ids.pendingUser,
      email: 'pending@example.test',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.inactiveUser, {
      id: ids.inactiveUser,
      email: 'inactive@example.test',
      role: UserRole.DOCTOR,
      isActive: false,
    } as User);
    users.set(ids.patientUser, {
      id: ids.patientUser,
      email: 'patient@example.test',
      role: UserRole.PATIENT,
      isActive: true,
    } as User);
    doctors.set(ids.approvedDoctor, {
      id: ids.approvedDoctor,
      userId: ids.approvedUser,
      status: DoctorStatus.APPROVED,
    } as Doctor);
    doctors.set(ids.pendingDoctor, {
      id: ids.pendingDoctor,
      userId: ids.pendingUser,
      status: DoctorStatus.PENDING,
    } as Doctor);
    for (const mock of Object.values(serviceMock)) {
      mock.mockClear();
    }
  });

  afterAll(async () => {
    await app?.close();
  });

  async function bearer(userId: string): Promise<string> {
    return `Bearer ${await jwt.signAsync({ sub: userId })}`;
  }

  it('protects private routes and returns the specified statuses', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/availabilities')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/availabilities')
      .set('Authorization', await bearer(ids.patientUser))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/availabilities')
      .set('Authorization', await bearer(ids.pendingUser))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/availabilities')
      .set('Authorization', await bearer(ids.inactiveUser))
      .expect(403);
  });

  it('routes weekly availability CRUD only through the authenticated doctor', async () => {
    const authorization = await bearer(ids.approvedUser);
    await request(app.getHttpServer())
      .post('/api/v1/doctors/me/availabilities')
      .set('Authorization', authorization)
      .send({
        day: 'monday',
        startTime: '09:00',
        endTime: '12:00',
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body).toEqual({
          id: ids.availability,
          day: 'monday',
          startTime: '09:00',
          endTime: '12:00',
        });
      });

    expect(serviceMock.createAvailability).toHaveBeenCalledWith(
      ids.approvedUser,
      expect.objectContaining({ day: DayOfWeek.MONDAY }),
    );
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/availabilities')
      .set('Authorization', authorization)
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/doctors/me/availabilities/${ids.availability}`)
      .set('Authorization', authorization)
      .send({ startTime: '10:00' })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/doctors/me/availabilities/${ids.availability}`)
      .set('Authorization', authorization)
      .expect(204);
  });

  it('routes private exception CRUD and rejects client-supplied ownership', async () => {
    const authorization = await bearer(ids.approvedUser);
    await request(app.getHttpServer())
      .post('/api/v1/doctors/me/unavailabilities')
      .set('Authorization', authorization)
      .send({
        date: '2030-01-07',
        isFullDay: true,
        doctorId: ids.pendingDoctor,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/doctors/me/unavailabilities')
      .set('Authorization', authorization)
      .send({ date: '2030-01-07', isFullDay: true })
      .expect(201);
    expect(serviceMock.createUnavailability).toHaveBeenCalledWith(
      ids.approvedUser,
      expect.objectContaining({ isFullDay: true }),
    );
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/unavailabilities')
      .set('Authorization', authorization)
      .expect(200);
    await request(app.getHttpServer())
      .patch(`/api/v1/doctors/me/unavailabilities/${ids.availability}`)
      .set('Authorization', authorization)
      .send({ reason: 'Modification' })
      .expect(200);
    await request(app.getHttpServer())
      .delete(`/api/v1/doctors/me/unavailabilities/${ids.availability}`)
      .set('Authorization', authorization)
      .expect(204);
  });

  it('validates path identifiers and validates public date ranges', async () => {
    const authorization = await bearer(ids.approvedUser);
    await request(app.getHttpServer())
      .patch('/api/v1/doctors/me/availabilities/not-a-uuid')
      .set('Authorization', authorization)
      .send({ startTime: '10:00' })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/availability`)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/availability`)
      .query({ from: '2030-02-31', to: '2030-03-01' })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/availability`)
      .query({ from: '2030-02-01', to: '2030-01-31' })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/availability`)
      .query({ from: '2030-01-01', to: '2030-02-01' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/not-a-uuid/availability')
      .query({ from: '2030-01-01', to: '2030-01-31' })
      .expect(400);
  });

  it('serves the combined public schedule without a JWT or private reasons', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/availability`)
      .query({ from: '2030-01-01', to: '2030-01-31' })
      .expect(200);

    expect(response.body).toEqual({
      weeklyAvailabilities: [
        { day: 'monday', startTime: '09:00', endTime: '12:00' },
      ],
      unavailabilities: [
        {
          date: '2030-01-07',
          isFullDay: false,
          startTime: '14:00',
          endTime: '16:00',
        },
      ],
    });
    expect(response.body.unavailabilities[0]).not.toHaveProperty('reason');
    expect(serviceMock.getPublicAvailability).toHaveBeenCalledWith(
      ids.approvedDoctor,
      expect.objectContaining({
        from: '2030-01-01',
        to: '2030-01-31',
      }),
    );
  });
});
