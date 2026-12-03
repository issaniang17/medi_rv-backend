import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity.js';
import { UserRole } from '../database/enums/index.js';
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
  const service = new AdminUsersService(
    users as unknown as Repository<User>,
  );
  return { service, users };
}

describe('AdminUsersService', () => {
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
