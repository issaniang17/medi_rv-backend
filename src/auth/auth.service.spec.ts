import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { Repository } from 'typeorm';
import { hashPassword } from '../common/security/password-hasher.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../database/enums/index.js';
import { AuthService } from './auth.service.js';

const password = 'Correct-Horse-Battery-123!';

function createService({
  user = null,
  doctor = null,
}: {
  user?: User | null;
  doctor?: Doctor | null;
} = {}) {
  const queryBuilder = {
    addSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(user),
  };
  const users = {
    create: vi.fn((values: Partial<User>) => values),
    save: vi.fn(async (values: Partial<User>) => ({
      id: 'user-id',
      ...values,
    })),
    createQueryBuilder: vi.fn(() => queryBuilder),
  };
  const doctors = {
    findOne: vi.fn().mockResolvedValue(doctor),
  };
  const jwtService = {
    signAsync: vi.fn().mockResolvedValue('signed-access-token'),
  };

  const service = new AuthService(
    jwtService as unknown as JwtService,
    users as unknown as Repository<User>,
    doctors as unknown as Repository<Doctor>,
  );
  return { service, users, doctors, jwtService, queryBuilder };
}

describe('AuthService', () => {
  it('creates an active patient with a normalized email and bcrypt cost 12', async () => {
    const { service, users } = createService();

    const result = await service.register({
      firstName: ' Test ',
      lastName: ' User ',
      email: '  PERSON@EXAMPLE.TEST  ',
      password,
      phone: ' 0000000000 ',
    });

    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Test',
        lastName: 'User',
        email: 'person@example.test',
        phone: '0000000000',
        role: UserRole.PATIENT,
        isActive: true,
      }),
    );
    const savedUser = users.save.mock.calls[0][0] as Partial<User>;
    expect(savedUser.password).not.toBe(password);
    expect(savedUser.password?.split('$')[2]).toBe('12');
    expect(result).toMatchObject({
      id: 'user-id',
      email: 'person@example.test',
      role: UserRole.PATIENT,
      doctorStatus: null,
    });
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('rejects registration passwords that exceed bcrypt’s 72-byte limit', async () => {
    const { service, users } = createService();

    await expect(
      service.register({
        firstName: 'Test',
        lastName: 'User',
        email: 'person@example.test',
        password: 'é'.repeat(37),
        phone: '0000000000',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('returns a JWT for a case-insensitive email match without changing password case', async () => {
    const passwordHash = await hashPassword(password);
    const user = {
      id: 'user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      password: passwordHash,
      role: UserRole.PATIENT,
      isActive: true,
    } as User;
    const { service, queryBuilder, jwtService, doctors } = createService({
      user,
    });

    const result = await service.login({
      email: '  PERSON@EXAMPLE.TEST ',
      password,
    });

    expect(queryBuilder.where).toHaveBeenCalledWith(
      'LOWER(user.email) = :email',
      { email: 'person@example.test' },
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith({ sub: 'user-id' });
    expect(doctors.findOne).not.toHaveBeenCalled();
    expect(result).toEqual({
      accessToken: 'signed-access-token',
      user: {
        id: 'user-id',
        email: 'person@example.test',
        firstName: 'Test',
        lastName: 'User',
        phone: '0000000000',
        role: UserRole.PATIENT,
        doctorStatus: null,
      },
    });
    expect(result.user).not.toHaveProperty('password');
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('rejects inactive accounts and incorrect passwords', async () => {
    const passwordHash = await hashPassword(password);
    const inactiveUser = {
      id: 'user-id',
      email: 'person@example.test',
      password: passwordHash,
      role: UserRole.PATIENT,
      isActive: false,
    } as User;
    const inactive = createService({ user: inactiveUser });
    await expect(
      inactive.service.login({ email: inactiveUser.email, password }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const activeUser = { ...inactiveUser, isActive: true } as User;
    const incorrectPassword = createService({ user: activeUser });
    await expect(
      incorrectPassword.service.login({
        email: activeUser.email,
        password: 'Wrong-Horse-Battery-123!',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(incorrectPassword.jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('loads the current doctor status when issuing a token', async () => {
    const passwordHash = await hashPassword(password);
    const user = {
      id: 'doctor-user-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      password: passwordHash,
      role: UserRole.DOCTOR,
      isActive: true,
    } as User;
    const doctor = {
      userId: user.id,
      status: DoctorStatus.PENDING,
    } as Doctor;
    const { service, doctors } = createService({ user, doctor });

    const result = await service.login({ email: user.email, password });

    expect(doctors.findOne).toHaveBeenCalledWith({
      where: { userId: user.id },
    });
    expect(result.user.doctorStatus).toBe(DoctorStatus.PENDING);
  });

  it('reports an existing email as a conflict', async () => {
    const { service, users } = createService();
    users.save.mockRejectedValue({
      driverError: { code: '23505' },
    });

    await expect(
      service.register({
        firstName: 'Test',
        lastName: 'User',
        email: 'person@example.test',
        password,
        phone: '0000000000',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
