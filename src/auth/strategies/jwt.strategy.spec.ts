import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { Doctor } from '../../database/entities/doctor.entity.js';
import { User } from '../../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../../database/enums/index.js';
import { JwtStrategy } from './jwt.strategy.js';

function createStrategy(user: User | null, doctor: Doctor | null = null) {
  const users = {
    findOne: vi.fn().mockResolvedValue(user),
  };
  const doctors = {
    findOne: vi.fn().mockResolvedValue(doctor),
  };
  const config = {
    getOrThrow: vi.fn().mockReturnValue('test-only-jwt-secret'),
  };
  const strategy = new JwtStrategy(
    config as unknown as ConfigService,
    users as unknown as Repository<User>,
    doctors as unknown as Repository<Doctor>,
  );
  return { strategy, users, doctors };
}

describe('JwtStrategy', () => {
  it('loads the current role and active state from the database, not the token', async () => {
    const user = {
      id: 'user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      role: UserRole.ADMIN,
      isActive: true,
    } as User;
    const { strategy, users } = createStrategy(user);

    await expect(strategy.validate({ sub: user.id })).resolves.toMatchObject({
      id: user.id,
      role: UserRole.ADMIN,
      isActive: true,
      doctorStatus: null,
    });
    expect(users.findOne).toHaveBeenCalledWith({ where: { id: user.id } });
  });

  it('rejects users who are missing or inactive', async () => {
    const missing = createStrategy(null);
    await expect(
      missing.strategy.validate({ sub: 'missing-user' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const inactiveUser = {
      id: 'user-id',
      isActive: false,
      role: UserRole.PATIENT,
    } as User;
    const inactive = createStrategy(inactiveUser);
    await expect(
      inactive.strategy.validate({ sub: inactiveUser.id }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(inactive.doctors.findOne).not.toHaveBeenCalled();
  });

  it('loads the current doctor approval status on each request', async () => {
    const user = {
      id: 'doctor-user-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.DOCTOR,
      isActive: true,
    } as User;
    const doctor = {
      userId: user.id,
      status: DoctorStatus.PENDING,
    } as Doctor;
    const { strategy, doctors } = createStrategy(user, doctor);

    await expect(strategy.validate({ sub: user.id })).resolves.toMatchObject({
      role: UserRole.DOCTOR,
      doctorStatus: DoctorStatus.PENDING,
    });
    expect(doctors.findOne).toHaveBeenCalledWith({
      where: { userId: user.id },
    });
  });

  it('rejects a token without a string subject', async () => {
    const { strategy, users } = createStrategy(null);

    await expect(strategy.validate({ sub: 42 })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(users.findOne).not.toHaveBeenCalled();
  });
});
