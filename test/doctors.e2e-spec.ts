import {
  Controller,
  ForbiddenException,
  Get,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import type { AuthPrincipal } from '../src/auth/auth.types.js';
import { CurrentUser } from '../src/auth/decorators/current-user.decorator.js';
import { Roles } from '../src/auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy.js';
import {
  AdminDoctorsController,
  DoctorsController,
} from '../src/doctors/doctors.controller.js';
import { Doctor } from '../src/database/entities/doctor.entity.js';
import { User } from '../src/database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../src/database/enums/index.js';
import { DoctorsService } from '../src/doctors/doctors.service.js';

const jwtSecret = 'doctors-e2e-secret-with-at-least-32-bytes';
const ids = {
  admin: '66a7be31-a809-4b6c-9e03-3baab12a0001',
  patient: '66a7be31-a809-4b6c-9e03-3baab12a0002',
  doctor: '66a7be31-a809-4b6c-9e03-3baab12a0003',
  profile: '66a7be31-a809-4b6c-9e03-3baab12a0004',
};

@Controller('_approved-doctor-test')
class ApprovedDoctorTestController {
  @Get()
  @Roles(UserRole.DOCTOR)
  currentDoctor(@CurrentUser() user: AuthPrincipal) {
    return { id: user.id, status: user.doctorStatus };
  }
}

describe('Doctor applications API authorization (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let doctorStatus: DoctorStatus;
  let doctorProfileExists = true;
  let doctorsServiceMock: {
    listPublicDoctors: ReturnType<typeof vi.fn>;
    getMyProfile: ReturnType<typeof vi.fn>;
    getPublicDoctor: ReturnType<typeof vi.fn>;
    submitApplication: ReturnType<typeof vi.fn>;
    listApplications: ReturnType<typeof vi.fn>;
    updateApplicationStatus: ReturnType<typeof vi.fn>;
    reopenApplication: ReturnType<typeof vi.fn>;
  };
  const users = new Map<string, User>();

  beforeAll(async () => {
    doctorStatus = DoctorStatus.REJECTED;
    users.set(ids.admin, {
      id: ids.admin,
      email: 'admin@example.test',
      firstName: 'Admin',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.ADMIN,
      isActive: true,
    } as User);
    users.set(ids.patient, {
      id: ids.patient,
      email: 'patient@example.test',
      firstName: 'Patient',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.PATIENT,
      isActive: true,
    } as User);
    users.set(ids.doctor, {
      id: ids.doctor,
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User);

    const userRepository = {
      findOne: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(users.get(where.id) ?? null),
      ),
    };
    const doctorRepository = {
      findOne: vi.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(
          where.userId === ids.doctor && doctorProfileExists
            ? {
                id: ids.profile,
                userId: ids.doctor,
                status: doctorStatus,
                rejectionReason: 'Dossier incomplet',
              }
            : null,
        ),
      ),
    };
    doctorsServiceMock = {
      listPublicDoctors: vi.fn().mockResolvedValue({
        data: [],
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
      }),
      getMyProfile: vi.fn((userId: string) => {
        if (userId !== ids.doctor || !doctorProfileExists) {
          return Promise.reject(
            new NotFoundException('Profil médecin introuvable.'),
          );
        }
        if (doctorStatus !== DoctorStatus.APPROVED) {
          return Promise.reject(
            new ForbiddenException(
              'Un compte médecin actif et approuvé est requis.',
            ),
          );
        }
        return Promise.resolve({
          doctorId: ids.profile,
          specialty: 'Cardiology',
          professionalNumber: 'PRO-123',
          address: '1 Medical Road',
          city: 'Dakar',
          establishmentName: 'Medi Clinic',
        });
      }),
      getPublicDoctor: vi.fn(),
      submitApplication: vi.fn().mockResolvedValue({
        account: { id: 'new-user-id', email: 'new-doctor@example.test' },
        profile: { id: 'new-doctor-id', status: DoctorStatus.PENDING },
      }),
      listApplications: vi.fn().mockResolvedValue([]),
      updateApplicationStatus: vi.fn(
        (_doctorId: string, input: { status: DoctorStatus }) =>
          Promise.resolve({
            profile: { id: ids.profile, status: input.status },
          }),
      ),
      reopenApplication: vi.fn().mockResolvedValue({
        profile: { id: ids.profile, status: DoctorStatus.PENDING },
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
        DoctorsController,
        AdminDoctorsController,
        ApprovedDoctorTestController,
      ],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => jwtSecret } },
        { provide: DoctorsService, useValue: doctorsServiceMock },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(Doctor), useValue: doctorRepository },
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

  afterAll(async () => {
    await app?.close();
  });

  async function bearer(userId: string, roleClaim?: UserRole): Promise<string> {
    const token = await jwt.signAsync({
      sub: userId,
      ...(roleClaim ? { role: roleClaim } : {}),
    });
    return `Bearer ${token}`;
  }

  it('serves the public catalogue without a JWT and validates filters and IDs', async () => {
    const publicDoctor = {
      id: ids.profile,
      firstName: 'Awa',
      lastName: 'Diallo',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
      address: '1 Medical Road',
      phone: '+221000000000',
    };
    doctorsServiceMock.listPublicDoctors.mockResolvedValueOnce({
      data: [publicDoctor],
      page: 2,
      limit: 5,
      total: 6,
      totalPages: 2,
    });

    const listResponse = await request(app.getHttpServer())
      .get('/api/v1/doctors')
      .query({
        search: ' Awa ',
        city: 'Dakar',
        specialty: 'Cardiology',
        page: '2',
        limit: '5',
      })
      .expect(200);

    expect(listResponse.body).toEqual({
      data: [publicDoctor],
      page: 2,
      limit: 5,
      total: 6,
      totalPages: 2,
    });
    expect(listResponse.body.data[0]).not.toHaveProperty('email');
    expect(listResponse.body.data[0]).not.toHaveProperty('password');
    expect(listResponse.body.data[0]).not.toHaveProperty('rejectionReason');
    expect(doctorsServiceMock.listPublicDoctors).toHaveBeenCalledWith(
      expect.objectContaining({
        search: 'Awa',
        city: 'Dakar',
        specialty: 'Cardiology',
        page: 2,
        limit: 5,
      }),
    );

    doctorsServiceMock.getPublicDoctor.mockResolvedValueOnce(publicDoctor);
    const detailResponse = await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.profile}`)
      .expect(200);
    expect(detailResponse.body).toEqual(publicDoctor);
    expect(doctorsServiceMock.getPublicDoctor).toHaveBeenCalledWith(
      ids.profile,
    );

    await request(app.getHttpServer())
      .get('/api/v1/doctors?page=0')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/doctors?limit=51')
      .expect(400);
    await request(app.getHttpServer())
      .get('/api/v1/doctors/not-a-uuid')
      .expect(400);

    doctorsServiceMock.getPublicDoctor.mockRejectedValueOnce(
      new NotFoundException('Médecin introuvable.'),
    );
    await request(app.getHttpServer())
      .get(`/api/v1/doctors/${ids.profile}`)
      .expect(404);
  });

  it('accepts a public application but rejects client-supplied role and status', async () => {
    const application = {
      firstName: 'New',
      lastName: 'Doctor',
      email: 'new-doctor@example.test',
      password: 'Correct-Horse-Battery-123!',
      phone: '+221000000000',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-NEW-1',
      address: '1 Medical Road',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
    };

    const response = await request(app.getHttpServer())
      .post('/api/v1/doctors/applications')
      .send(application)
      .expect(201);
    expect(response.body.profile.status).toBe(DoctorStatus.PENDING);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('passwordHash');

    await request(app.getHttpServer())
      .post('/api/v1/doctors/applications')
      .send({
        ...application,
        userId: ids.patient,
        role: UserRole.ADMIN,
        status: DoctorStatus.APPROVED,
      })
      .expect(400);
  });

  it('blocks anonymous users, patients and doctors from administrative routes', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/admin/doctors/applications')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/admin/doctors/applications')
      .set('Authorization', await bearer(ids.patient, UserRole.ADMIN))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/doctors/applications')
      .set('Authorization', await bearer(ids.doctor))
      .expect(403);

    const response = await request(app.getHttpServer())
      .get('/api/v1/admin/doctors/applications')
      .set('Authorization', await bearer(ids.admin, UserRole.PATIENT))
      .expect(200);
    expect(response.body).toEqual([]);
    expect(doctorsServiceMock.listApplications).toHaveBeenCalledWith(undefined);

    await request(app.getHttpServer())
      .get('/api/v1/admin/doctors/applications?status=rejected')
      .set('Authorization', await bearer(ids.admin))
      .expect(200);
    expect(doctorsServiceMock.listApplications).toHaveBeenLastCalledWith(
      DoctorStatus.REJECTED,
    );
  });

  it('allows only an admin to decide or reopen applications', async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/doctors/${ids.profile}/status`)
      .set('Authorization', await bearer(ids.doctor))
      .send({ status: DoctorStatus.APPROVED })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/doctors/${ids.profile}/status`)
      .set('Authorization', await bearer(ids.admin))
      .send({ status: DoctorStatus.REJECTED })
      .expect(400);

    const rejected = await request(app.getHttpServer())
      .patch(`/api/v1/admin/doctors/${ids.profile}/status`)
      .set('Authorization', await bearer(ids.admin))
      .send({
        status: DoctorStatus.REJECTED,
        rejectionReason: 'Dossier incomplet',
      })
      .expect(200);
    expect(rejected.body.profile.status).toBe(DoctorStatus.REJECTED);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/doctors/${ids.profile}/reopen`)
      .set('Authorization', await bearer(ids.admin))
      .expect(200);
  });

  it('prevents a rejected doctor from approved-doctor routes', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/_approved-doctor-test')
      .set('Authorization', await bearer(ids.doctor))
      .expect(403);

    doctorStatus = DoctorStatus.APPROVED;
    await request(app.getHttpServer())
      .get('/api/v1/_approved-doctor-test')
      .set('Authorization', await bearer(ids.doctor))
      .expect(200);
  });

  it('serves only the authenticated approved doctor profile at /doctors/me', async () => {
    doctorProfileExists = true;
    doctorStatus = DoctorStatus.PENDING;

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.patient))
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.doctor))
      .expect(403);

    doctorStatus = DoctorStatus.REJECTED;
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.doctor))
      .expect(403);

    doctorStatus = DoctorStatus.APPROVED;
    const response = await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.doctor))
      .expect(200);

    expect(response.body).toEqual({
      doctorId: ids.profile,
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      address: '1 Medical Road',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
    });
    expect(doctorsServiceMock.getMyProfile).toHaveBeenLastCalledWith(ids.doctor);

    doctorProfileExists = false;
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.doctor))
      .expect(404);

    doctorProfileExists = true;
    const doctorUser = users.get(ids.doctor)!;
    doctorUser.isActive = false;
    await request(app.getHttpServer())
      .get('/api/v1/doctors/me')
      .set('Authorization', await bearer(ids.doctor))
      .expect(403);
    doctorUser.isActive = true;
  });
});
