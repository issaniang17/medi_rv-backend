import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { verifyPassword } from '../common/security/password-hasher.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../database/enums/index.js';
import { CreateAdminUserDto } from './dto/create-admin-user.dto.js';
import { ListAdminUsersDto } from './dto/list-admin-users.dto.js';
import { UpdateAdminUserStatusDto } from './dto/update-admin-user-status.dto.js';
import { AdminUsersService } from './admin-users.service.js';

function createUser(overrides: Partial<User> = {}): User {
  return Object.assign(new User(), {
    id: '4c2b9cb5-21ce-4a67-b06a-1e5abdb7e06f',
    firstName: 'Awa',
    lastName: 'Diop',
    email: 'awa@example.test',
    password: 'hashed-password',
    phone: '+221700000000',
    gender: null,
    role: UserRole.PATIENT,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  });
}

function createHarness() {
  const users = {
    findAndCount: vi.fn(),
    findOne: vi.fn(),
    save: vi.fn(),
  };
  const dataSource = { transaction: vi.fn() };
  const service = new AdminUsersService(
    dataSource as unknown as DataSource,
    users as unknown as Repository<User>,
  );
  return { service, users, dataSource };
}

function createCreationHarness(options: { duplicateEmail?: User | null } = {}) {
  const userQuery = {
    where: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(options.duplicateEmail ?? null),
  };
  const users = {
    createQueryBuilder: vi.fn(() => userQuery),
    create: vi.fn((values: Partial<User>) => Object.assign(new User(), {
      id: 'user-generated-id',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      ...values,
    })),
    save: vi.fn(async (user: User) => user),
  };
  const doctors = {
    create: vi.fn((values: Partial<Doctor>) => Object.assign(new Doctor(), {
      id: 'doctor-generated-id',
      ...values,
    })),
    save: vi.fn(async (doctor: Doctor) => doctor),
  };
  const manager = {
    getRepository: vi.fn((entity: typeof User | typeof Doctor) =>
      entity === User ? users : doctors,
    ),
  };
  const dataSource = {
    transaction: vi.fn(async (callback: (tx: EntityManager) => unknown) =>
      callback(manager as unknown as EntityManager),
    ),
  };
  const service = new AdminUsersService(
    dataSource as unknown as DataSource,
    users as unknown as Repository<User>,
  );
  return { service, users, doctors, dataSource, manager, userQuery };
}

const validAdminUserInput = (role: UserRole, extra: Partial<CreateAdminUserDto> = {}) => ({
  firstName: ' Awa ',
  lastName: ' Diop ',
  email: ' AWA@Example.Test ',
  password: 'PassWord123',
  phone: '+221700000000',
  role,
  ...extra,
}) as CreateAdminUserDto;

describe('AdminUsersService', () => {
  it.each([UserRole.PATIENT, UserRole.ADMIN])(
    'creates a %s account without a doctor profile or exposing its password',
    async (role) => {
      const { service, users, doctors, dataSource } = createCreationHarness();
      const result = await service.createUser(validAdminUserInput(role));

      expect(dataSource.transaction).toHaveBeenCalledOnce();
      expect(users.create).toHaveBeenCalledWith(expect.objectContaining({
        firstName: 'Awa',
        lastName: 'Diop',
        email: 'awa@example.test',
        role,
        isActive: true,
      }));
      const savedUser = users.save.mock.calls[0][0];
      expect(await verifyPassword('PassWord123', savedUser.password)).toBe(true);
      expect(result).toMatchObject({ id: 'user-generated-id', role, doctorProfile: null });
      expect(result).not.toHaveProperty('password');
      expect(doctors.save).not.toHaveBeenCalled();
    },
  );

  it('creates a separate pending doctor profile linked to the new user', async () => {
    const { service, users, doctors } = createCreationHarness();
    const result = await service.createUser(validAdminUserInput(UserRole.DOCTOR, {
      specialty: 'Cardiologie',
      professionalNumber: 'SN-123',
      address: 'Rue 1',
      city: 'Dakar',
      establishmentName: 'Clinique Test',
    }));

    expect(users.save).toHaveBeenCalledOnce();
    expect(doctors.create).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'user-generated-id',
      status: DoctorStatus.PENDING,
      rejectionReason: null,
    }));
    expect(result.id).toBe('user-generated-id');
    expect(result.doctorProfile).toMatchObject({
      id: 'doctor-generated-id',
      status: DoctorStatus.PENDING,
    });
    expect(result.doctorProfile?.id).not.toBe(result.id);
    expect(result).not.toHaveProperty('password');
  });

  it('rejects duplicate emails before inserting a user', async () => {
    const { service, users } = createCreationHarness({ duplicateEmail: createUser() });

    await expect(service.createUser(validAdminUserInput(UserRole.PATIENT)))
      .rejects.toBeInstanceOf(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
  });

  it('paginates and filters users while returning only public account fields', async () => {
    const user = createUser();
    const { service, users } = createHarness();
    users.findAndCount.mockResolvedValue([[user], 1]);

    const result = await service.listUsers({
      search: ' awa% ',
      role: UserRole.PATIENT,
      isActive: false,
      page: 2,
      limit: 10,
    } as ListAdminUsersDto);

    expect(users.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        order: { createdAt: 'DESC', id: 'ASC' },
        select: expect.objectContaining({
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          createdAt: true,
        }),
        where: expect.arrayContaining([
          expect.objectContaining({
            firstName: expect.any(Object),
            role: UserRole.PATIENT,
            isActive: false,
          }),
          expect.objectContaining({
            lastName: expect.any(Object),
            role: UserRole.PATIENT,
            isActive: false,
          }),
          expect.objectContaining({
            email: expect.any(Object),
            role: UserRole.PATIENT,
            isActive: false,
          }),
        ]),
      }),
    );
    expect(result).toMatchObject({
      page: 2,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
    expect(result.data[0]).not.toHaveProperty('password');
    expect(result.data[0]).toMatchObject({
      id: user.id,
      firstName: user.firstName,
      isActive: user.isActive,
    });
  });

  it('uses the default pagination values', async () => {
    const { service, users } = createHarness();
    users.findAndCount.mockResolvedValue([[], 0]);

    await service.listUsers({});

    expect(users.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 20 }),
    );
  });

  it('refuses any status change to the administrator own account', async () => {
    const { service, users } = createHarness();
    const adminId = '4c2b9cb5-21ce-4a67-b06a-1e5abdb7e06f';

    await expect(
      service.updateUserStatus(
        adminId,
        adminId,
        { isActive: false } as UpdateAdminUserStatusDto,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateUserStatus(
        adminId.toUpperCase(),
        adminId,
        { isActive: true } as UpdateAdminUserStatusDto,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(users.findOne).not.toHaveBeenCalled();
  });

  it('returns the current user without saving when the requested status is unchanged', async () => {
    const user = createUser();
    const { service, users } = createHarness();
    users.findOne.mockResolvedValue(user);

    await expect(
      service.updateUserStatus(
        user.id,
        'admin-id',
        { isActive: true } as UpdateAdminUserStatusDto,
      ),
    ).resolves.toMatchObject({ id: user.id, isActive: true });
    expect(users.save).not.toHaveBeenCalled();
  });

  it('updates another account and returns the status without sensitive fields', async () => {
    const user = createUser();
    const { service, users } = createHarness();
    users.findOne.mockResolvedValue(user);
    users.save.mockImplementation(async (updatedUser: User) => updatedUser);

    const result = await service.updateUserStatus(
      user.id,
      'admin-id',
      { isActive: false } as UpdateAdminUserStatusDto,
    );

    expect(users.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: user.id, isActive: false }),
    );
    expect(result).toMatchObject({ id: user.id, isActive: false });
    expect(result).not.toHaveProperty('password');
  });

  it('returns 404 when the requested account does not exist', async () => {
    const { service, users } = createHarness();
    users.findOne.mockResolvedValue(null);

    await expect(
      service.updateUserStatus(
        'missing-user',
        'admin-id',
        { isActive: false } as UpdateAdminUserStatusDto,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
