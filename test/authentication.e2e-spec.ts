import { Controller, Get, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { configureApp } from '../src/app.setup.js';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import type { AuthPrincipal } from '../src/auth/auth.types.js';
import { CurrentUser } from '../src/auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/auth/guards/roles.guard.js';
import { Roles } from '../src/auth/decorators/roles.decorator.js';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy.js';
import { Doctor } from '../src/database/entities/doctor.entity.js';
import { User } from '../src/database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../src/database/enums/index.js';

const jwtSecret = 'authentication-e2e-secret-with-at-least-32-bytes';

@Controller('_auth-test')
class AuthRoleTestController {
  @Get('approved-doctor')
  @Roles(UserRole.DOCTOR)
  approvedDoctor(@CurrentUser() user: AuthPrincipal) {
    return { id: user.id, role: user.role, doctorStatus: user.doctorStatus };
  }
}

describe('MVP authentication routes (e2e)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let currentUser: User;
  let currentDoctor: Doctor | null;

  beforeAll(async () => {
    currentUser = {
      id: 'auth-e2e-user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      password: 'a-hash-that-must-never-be-returned',
      role: UserRole.ADMIN,
      isActive: true,
    } as User;
    currentDoctor = null;

    const userRepository = {
      findOne: vi.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === currentUser.id ? currentUser : null),
      ),
    };
    const doctorRepository = {
      findOne: vi.fn(({ where }: { where: { userId: string } }) =>
        Promise.resolve(where.userId === currentUser.id ? currentDoctor : null),
      ),
    };
    const authService = {
      register: vi.fn(),
      login: vi.fn(),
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
      controllers: [AuthController, AuthRoleTestController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        { provide: ConfigService, useValue: { getOrThrow: () => jwtSecret } },
        { provide: AuthService, useValue: authService },
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: getRepositoryToken(Doctor),
          useValue: doctorRepository,
        },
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

  async function tokenFor(payload: Record<string, unknown> = {}) {
    return jwt.signAsync({ sub: currentUser.id, ...payload });
  }

  it('refuses protected routes without a JWT or with an invalid JWT', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
  });

  it('rejects expired JWTs', async () => {
    const expiredToken = await jwt.signAsync(
      { sub: currentUser.id },
      { expiresIn: -1 },
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
  });

  it('reloads the role and active status from the user repository', async () => {
    currentUser.role = UserRole.ADMIN;
    currentUser.isActive = true;
    const token = await tokenFor({ role: UserRole.PATIENT });

    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body.role).toBe(UserRole.ADMIN);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('hash');

    currentUser.isActive = false;
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('blocks unapproved doctors on doctor-only routes and allows approved doctors', async () => {
    currentUser.role = UserRole.DOCTOR;
    currentUser.isActive = true;
    currentDoctor = {
      userId: currentUser.id,
      status: DoctorStatus.PENDING,
    } as Doctor;
    const token = await tokenFor({ role: UserRole.ADMIN });

    await request(app.getHttpServer())
      .get('/api/v1/_auth-test/approved-doctor')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    currentDoctor.status = DoctorStatus.APPROVED;
    const response = await request(app.getHttpServer())
      .get('/api/v1/_auth-test/approved-doctor')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: currentUser.id,
      role: UserRole.DOCTOR,
      doctorStatus: DoctorStatus.APPROVED,
    });
  });

  it('does not expose the password hash through the authenticated profile', async () => {
    currentUser.role = UserRole.PATIENT;
    currentUser.isActive = true;
    const token = await tokenFor();
    const response = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('passwordHash');
  });
});
