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
import { Appointment } from '../src/database/entities/appointment.entity.js';
import { Doctor } from '../src/database/entities/doctor.entity.js';
import { User } from '../src/database/entities/user.entity.js';
import {
  AppointmentStatus,
  DoctorStatus,
  UserRole,
} from '../src/database/enums/index.js';
import {
  AppointmentsController,
  DoctorAppointmentsController,
  PublicAppointmentSlotsController,
} from '../src/appointments/appointments.controller.js';
import { AppointmentsService } from '../src/appointments/appointments.service.js';

const jwtSecret = 'appointments-e2e-secret-with-at-least-32-bytes';
const ids = {
  patient: '66a7be31-a809-4b6c-9e03-3baab12a0001',
  doctorUser: '66a7be31-a809-4b6c-9e03-3baab12a0002',
  pendingDoctorUser: '66a7be31-a809-4b6c-9e03-3baab12a0003',
  inactivePatient: '66a7be31-a809-4b6c-9e03-3baab12a0004',
  admin: '66a7be31-a809-4b6c-9e03-3baab12a0009',
  doctor: '66a7be31-a809-4b6c-9e03-3baab12a0005',
  pendingDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0006',
  service: '66a7be31-a809-4b6c-9e03-3baab12a0007',
  appointment: '66a7be31-a809-4b6c-9e03-3baab12a0008',
};

const appointmentResponse = {
  id: ids.appointment,
  patientId: ids.patient,
  doctorId: ids.doctor,
  serviceId: ids.service,
  date: '2030-01-07',
  startTime: '09:00',
  endTime: '09:30',
  priceAtBooking: 5000,
  reason: 'Consultation',
  status: AppointmentStatus.PENDING,
  createdAt: '2030-01-01T00:00:00.000Z',
  updatedAt: '2030-01-01T00:00:00.000Z',
};

describe('Appointments API (e2e)', () => {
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
      getAvailableSlots: vi.fn().mockResolvedValue({
        doctorId: ids.doctor,
        serviceId: ids.service,
        duration: 30,
        price: 5000,
        weeklyAvailabilities: [],
        unavailabilities: [],
        slots: [
          {
            date: '2030-01-07',
            startTime: '09:00',
            endTime: '09:30',
          },
        ],
      }),
      create: vi.fn().mockResolvedValue(appointmentResponse),
      listForPatient: vi.fn().mockResolvedValue([appointmentResponse]),
      listForDoctor: vi.fn().mockResolvedValue([appointmentResponse]),
      getOne: vi.fn().mockResolvedValue(appointmentResponse),
      cancel: vi.fn().mockResolvedValue({
        ...appointmentResponse,
        status: AppointmentStatus.CANCELLED,
      }),
      transitionByDoctor: vi.fn().mockResolvedValue(appointmentResponse),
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
        PublicAppointmentSlotsController,
        AppointmentsController,
        DoctorAppointmentsController,
      ],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => jwtSecret } },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Doctor), useValue: doctorRepository },
        { provide: getRepositoryToken(Appointment), useValue: {} },
        { provide: AppointmentsService, useValue: serviceMock },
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
    users.set(ids.patient, {
      id: ids.patient,
      email: 'patient@example.test',
      role: UserRole.PATIENT,
      isActive: true,
    } as User);
    users.set(ids.inactivePatient, {
      id: ids.inactivePatient,
      email: 'inactive@example.test',
      role: UserRole.PATIENT,
      isActive: false,
    } as User);
    users.set(ids.doctorUser, {
      id: ids.doctorUser,
      email: 'doctor@example.test',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.pendingDoctorUser, {
      id: ids.pendingDoctorUser,
      email: 'pending@example.test',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);
    users.set(ids.admin, {
      id: ids.admin,
      email: 'admin@example.test',
      role: UserRole.ADMIN,
      isActive: true,
    } as User);
    doctors.set(ids.doctor, {
      id: ids.doctor,
      userId: ids.doctorUser,
      status: DoctorStatus.APPROVED,
    } as Doctor);
    doctors.set(ids.pendingDoctor, {
      id: ids.pendingDoctor,
      userId: ids.pendingDoctorUser,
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

  it('serves slots publicly and validates identifiers and date ranges', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.doctor}/appointment-slots`)
      .query({
        serviceId: ids.service,
        from: '2030-01-07',
        to: '2030-01-07',
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body.slots).toEqual([
          {
            date: '2030-01-07',
            startTime: '09:00',
            endTime: '09:30',
          },
        ]);
      });

    await request(app.getHttpServer())
      .get('/api/v1/doctors/not-a-uuid/appointment-slots')
      .query({
        serviceId: ids.service,
        from: '2030-01-07',
        to: '2030-01-07',
      })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.doctor}/appointment-slots`)
      .query({
        serviceId: ids.service,
        from: '2030-01-01',
        to: '2030-02-01',
      })
      .expect(400);
  });

  it('requires an active patient to create and list appointments', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .send({
        serviceId: ids.service,
        date: '2030-01-07',
        startTime: '09:00',
        reason: 'Consultation',
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Authorization', await bearer(ids.patient))
      .send({
        serviceId: ids.service,
        date: '2030-01-07',
        startTime: '09:00',
        reason: 'Consultation',
      })
      .expect(201);
    expect(serviceMock.create).toHaveBeenCalledWith(
      ids.patient,
      expect.objectContaining({ serviceId: ids.service }),
    );

    await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Authorization', await bearer(ids.doctorUser))
      .send({
        serviceId: ids.service,
        date: '2030-01-07',
        startTime: '09:00',
        reason: 'Consultation',
      })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Authorization', await bearer(ids.inactivePatient))
      .send({
        serviceId: ids.service,
        date: '2030-01-07',
        startTime: '09:00',
        reason: 'Consultation',
      })
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/appointments/me')
      .set('Authorization', await bearer(ids.patient))
      .expect(200);
  });

  it('rejects client-controlled fields and invalid appointment data', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/appointments')
      .set('Authorization', await bearer(ids.patient))
      .send({
        serviceId: ids.service,
        date: '2030-02-31',
        startTime: '09:00',
        reason: 'Consultation',
        doctorId: ids.doctor,
        endTime: '09:30',
        priceAtBooking: 1,
        status: 'accepted',
        patientId: ids.patient,
      })
      .expect(400);
  });

  it('restricts doctor lists and status changes to an approved doctor', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/appointments')
      .set('Authorization', await bearer(ids.doctorUser))
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/appointments')
      .set('Authorization', await bearer(ids.patient))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/appointments')
      .set('Authorization', await bearer(ids.pendingDoctorUser))
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me/appointments')
      .set('Authorization', await bearer(ids.admin))
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${ids.appointment}/accept`)
      .set('Authorization', await bearer(ids.doctorUser))
      .expect(200);
    expect(serviceMock.transitionByDoctor).toHaveBeenCalledWith(
      ids.doctorUser,
      ids.appointment,
      'accept',
    );

    await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${ids.appointment}/reject`)
      .set('Authorization', await bearer(ids.doctorUser))
      .send({ reason: 'Un motif non stockable' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${ids.appointment}/reject`)
      .set('Authorization', await bearer(ids.doctorUser))
      .expect(200);
    expect(serviceMock.transitionByDoctor).toHaveBeenCalledWith(
      ids.doctorUser,
      ids.appointment,
      'reject',
    );
  });

  it('routes details and cancellation through authenticated ownership checks', async () => {
    await request(app.getHttpServer())
      .get(`/api/v1/appointments/${ids.appointment}`)
      .set('Authorization', await bearer(ids.patient))
      .expect(200);
    expect(serviceMock.getOne).toHaveBeenCalledWith(
      expect.objectContaining({ id: ids.patient, role: UserRole.PATIENT }),
      ids.appointment,
    );

    await request(app.getHttpServer())
      .patch(`/api/v1/appointments/${ids.appointment}/cancel`)
      .set('Authorization', await bearer(ids.patient))
      .expect(200);
    expect(serviceMock.cancel).toHaveBeenCalledWith(
      expect.objectContaining({ id: ids.patient, role: UserRole.PATIENT }),
      ids.appointment,
    );

    await request(app.getHttpServer())
      .get('/api/v1/appointments/not-a-uuid')
      .set('Authorization', await bearer(ids.patient))
      .expect(400);
  });
});
