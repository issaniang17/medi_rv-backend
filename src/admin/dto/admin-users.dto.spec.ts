import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserRole } from '../../database/enums/index.js';
import { ListAdminUsersDto } from './list-admin-users.dto.js';
import { UpdateAdminUserStatusDto } from './update-admin-user-status.dto.js';

describe('Admin user DTOs', () => {
  it('transforms and validates list filters and pagination', async () => {
    const dto = plainToInstance(
      ListAdminUsersDto,
      {
        search: ' Awa ',
        role: UserRole.DOCTOR,
        isActive: 'false',
        page: '2',
        limit: '50',
      },
      { enableImplicitConversion: true },
    );

    expect(dto.search).toBe('Awa');
    expect(dto.isActive).toBe(false);
    expect(dto.page).toBe(2);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects invalid roles, boolean filters, and limits above the maximum', async () => {
    const dto = plainToInstance(
      ListAdminUsersDto,
      { role: 'unknown', isActive: 'sometimes', limit: '51' },
      { enableImplicitConversion: true },
    );

    const invalidProperties = (await validate(dto)).map(
      (error) => error.property,
    );
    expect(invalidProperties).toEqual(
      expect.arrayContaining(['role', 'isActive', 'limit']),
    );
  });

  it('requires a JSON boolean for status changes', async () => {
    const invalidDto = plainToInstance(
      UpdateAdminUserStatusDto,
      { isActive: 'false' },
      { enableImplicitConversion: true },
    );
    const validDto = plainToInstance(UpdateAdminUserStatusDto, {
      isActive: false,
    });

    expect((await validate(invalidDto)).map((error) => error.property)).toContain(
      'isActive',
    );
    expect(await validate(validDto)).toHaveLength(0);
  });
});
