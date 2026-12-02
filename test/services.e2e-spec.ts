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
import { Doctor } from '../src/database/entities/doctor.entity.js';
import { Service } from '../src/database/entities/service.entity.js';
import { User } from '../src/database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../src/database/enums/index.js';
import {
  DoctorOwnServicesController,
  PublicDoctorServicesController,
  PublicServicesController,
} from '../src/services/services.controller.js';
import { ServicesService } from '../src/services/services.service.js';

const jwtSecret = 'services-e2e-secret-with-at-least-32-bytes';
const ids = {
  approvedUser: '66a7be31-a809-4b6c-9e03-3baab12a0001',
  otherUser: '66a7be31-a809-4b6c-9e03-3baab12a0002',
  pendingUser: '66a7be31-a809-4b6c-9e03-3baab12a0003',
  inactiveUser: '66a7be31-a809-4b6c-9e03-3baab12a0004',
  patientUser: '66a7be31-a809-4b6c-9e03-3baab12a0005',
  approvedDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0006',
  otherDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0007',
  pendingDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0008',
  inactiveDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0009',
  service: '66a7be31-a809-4b6c-9e03-3baab12a0010',
  otherService: '66a7be31-a809-4b6c-9e03-3baab12a0011',
};

describe('Services API (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const users = new Map<string, User>();
  const doctorProfiles = new Map<string, Partial<Doctor>>();
  const serviceRows = new Map<string, Service>();
  const appointments = new Map<string, number>();
  const referencedServices = new Set<string>();

  beforeAll(async () => {
    const userRepository = {
      findOne: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(users.get(where.id) ?? null),
      ),
    };
    const doctorRepository = {
      findOne: vi.fn(
        async (options: {
          where: {
            id?: string;
            userId?: string;
            status?: DoctorStatus;
          };
        }) => {
          const doctor = options.where.id
            ? doctorProfiles.get(options.where.id)
            : [...doctorProfiles.values()].find(
                (profile) => profile.userId === options.where.userId,
              );
          if (
            !doctor ||
            (options.where.status && doctor.status !== options.where.status)
          ) {
            return null;
          }
          const owner = users.get(doctor.userId as string);
          return { ...doctor, user: owner } as Doctor;
        },
      ),
    };
    const serviceRepository = {
      create: vi.fn((values: Partial<Service>) => values as Service),
      save: vi.fn(async (service: Service) => {
        const saved = {
          ...service,
          id: service.id ?? ids.service,
        } as Service;
        serviceRows.set(saved.id, saved);
        return saved;
      }),
      find: vi.fn(async (options: { where: { doctorId: string } }) =>
        [...serviceRows.values()].filter(
          (service) => service.doctorId === options.where.doctorId,
        ),
      ),
      findOne: vi.fn(
        async (options: {
          where: {
            id: string;
            doctorId?: string;
            doctor?: {
              status: DoctorStatus;
              user: { isActive: boolean };
            };
          };
        }) => {
          const service = serviceRows.get(options.where.id);
          if (
            !service ||
            (options.where.doctorId &&
              service.doctorId !== options.where.doctorId)
          ) {
            return null;
          }
          if (options.where.doctor) {
            const doctor = doctorProfiles.get(service.doctorId);
            const owner = doctor
              ? users.get(doctor.userId as string)
              : undefined;
            if (
              doctor?.status !== options.where.doctor.status ||
              owner?.isActive !== options.where.doctor.user.isActive
            ) {
              return null;
            }
          }
          return service;
        },
      ),
      delete: vi.fn(async (criteria: { id: string; doctorId: string }) => {
        const service = serviceRows.get(criteria.id);
        if (!service || service.doctorId !== criteria.doctorId) {
          return { affected: 0 };
        }
        if (referencedServices.has(criteria.id)) {
          throw {
            driverError: {
              code: '23503',
              constraint: 'fk_appointments_doctor_service',
            },
          };
        }
        serviceRows.delete(criteria.id);
        return { affected: 1 };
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
        DoctorOwnServicesController,
        PublicDoctorServicesController,
        PublicServicesController,
      ],
      providers: [
        ServicesService,
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => jwtSecret } },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Doctor), useValue: doctorRepository },
        { provide: getRepositoryToken(Service), useValue: serviceRepository },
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
    doctorProfiles.clear();
    serviceRows.clear();
    appointments.clear();
    referencedServices.clear();

    users.set(ids.approvedUser, {
      id: ids.approvedUser,
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.otherUser, {
      id: ids.otherUser,
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.pendingUser, {
      id: ids.pendingUser,
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.inactiveUser, {
      id: ids.inactiveUser,
      role: UserRole.DOCTOR,
      isActive: false,
    } as User);
    users.set(ids.patientUser, {
      id: ids.patientUser,
      role: UserRole.PATIENT,
      isActive: true,
    } as User);

    doctorProfiles.set(ids.approvedDoctor, {
      id: ids.approvedDoctor,
      userId: ids.approvedUser,
      status: DoctorStatus.APPROVED,
    });
    doctorProfiles.set(ids.otherDoctor, {
      id: ids.otherDoctor,
      userId: ids.otherUser,
      status: DoctorStatus.APPROVED,
    });
    doctorProfiles.set(ids.pendingDoctor, {
      id: ids.pendingDoctor,
      userId: ids.pendingUser,
      status: DoctorStatus.PENDING,
    });
    doctorProfiles.set(ids.inactiveDoctor, {
      id: ids.inactiveDoctor,
      userId: ids.inactiveUser,
      status: DoctorStatus.APPROVED,
    });

    serviceRows.set(ids.service, {
      id: ids.service,
      doctorId: ids.approvedDoctor,
      name: 'Consultation générale',
      description: 'Examen général',
      duration: 30,
      price: 10000,
    } as Service);
    serviceRows.set(ids.otherService, {
      id: ids.otherService,
      doctorId: ids.otherDoctor,
      name: 'Consultation spécialisée',
      description: null,
      duration: 45,
      price: 15000,
    } as Service);
    appointments.set(ids.service, 10000);
    referencedServices.add(ids.service);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function bearer(userId: string): Promise<string> {
    return `Bearer ${await jwt.signAsync({ sub: userId })}`;
  }

  it('protects management routes and requires an active approved doctor', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/services')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/services')
      .set('Authorization', await bearer(ids.patientUser))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/services')
      .set('Authorization', await bearer(ids.pendingUser))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/services')
      .set('Authorization', await bearer(ids.inactiveUser))
      .expect(401);
  });

  it('creates and lists services only for the authenticated doctor', async () => {
    const authorization = await bearer(ids.approvedUser);
    const createResponse = await request(app.getHttpServer())
      .post('/api/v1/doctors/me/services')
      .set('Authorization', authorization)
      .send({
        name: ' Consultation générale ',
        description: '  Examen général ',
        duration: 30,
        price: 0,
      })
      .expect(201);

    expect(createResponse.body).toEqual({
      id: ids.service,
      doctorId: ids.approvedDoctor,
      name: 'Consultation générale',
      description: 'Examen général',
      duration: 30,
      price: 0,
    });
    expect(createResponse.body).not.toHaveProperty('doctor');
    expect(createResponse.body).not.toHaveProperty('appointments');

    await request(app.getHttpServer())
      .post('/api/v1/doctors/me/services')
      .set('Authorization', authorization)
      .send({
        name: 'Service falsifié',
        duration: 30,
        price: 1000,
        doctorId: ids.otherDoctor,
      })
      .expect(400);

    const listResponse = await request(app.getHttpServer())
      .get('/api/v1/doctors/me/services')
      .set('Authorization', authorization)
      .expect(200);
    expect(listResponse.body).toHaveLength(1);
    expect(listResponse.body[0].doctorId).toBe(ids.approvedDoctor);
  });

  it('validates input and service UUIDs', async () => {
    const authorization = await bearer(ids.approvedUser);
    await request(app.getHttpServer())
      .post('/api/v1/doctors/me/services')
      .set('Authorization', authorization)
      .send({ name: '  ', duration: 0, price: -1 })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/api/v1/doctors/me/services/not-a-uuid')
      .set('Authorization', authorization)
      .send({ price: 500 })
      .expect(400);
  });

  it('updates and deletes only owned services without changing appointment snapshots', async () => {
    const authorization = await bearer(ids.approvedUser);
    await request(app.getHttpServer())
      .patch(`/api/v1/doctors/me/services/${ids.service}`)
      .set('Authorization', authorization)
      .send({ price: 12000 })
      .expect(200)
      .expect(({ body }) => {
        expect(body.price).toBe(12000);
      });
    expect(appointments.get(ids.service)).toBe(10000);

    await request(app.getHttpServer())
      .patch(`/api/v1/doctors/me/services/${ids.otherService}`)
      .set('Authorization', authorization)
      .send({ price: 1 })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/v1/doctors/me/services/${ids.otherService}`)
      .set('Authorization', authorization)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/doctors/me/services/${ids.service}`)
      .set('Authorization', authorization)
      .expect(409);
    expect(appointments.get(ids.service)).toBe(10000);

    await request(app.getHttpServer())
      .delete(`/api/v1/doctors/me/services/${ids.otherService}`)
      .set('Authorization', await bearer(ids.otherUser))
      .expect(204);
  });

  it('serves public services only for approved doctors with active accounts', async () => {
    const listResponse = await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.approvedDoctor}/services`)
      .expect(200);
    expect(listResponse.body).toHaveLength(1);
    expect(listResponse.body[0]).not.toHaveProperty('email');
    expect(listResponse.body[0]).not.toHaveProperty('isActive');

    await request(app.getHttpServer())
      .get(`/api/v1/services/${ids.service}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.pendingDoctor}/services`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.inactiveDoctor}/services`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/services/${ids.otherService}`)
      .expect(200);
    users.set(ids.otherUser, {
      ...users.get(ids.otherUser),
      isActive: false,
    } as User);
    await request(app.getHttpServer())
      .get(`/api/v1/services/${ids.otherService}`)
      .expect(404);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/not-a-uuid/services')
      .expect(400);
  });
});
