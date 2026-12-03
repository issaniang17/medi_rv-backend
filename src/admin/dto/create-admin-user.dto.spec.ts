import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserRole } from '../../database/enums/index.js';
import { CreateAdminUserDto } from './create-admin-user.dto.js';

const commonFields = {
  firstName: 'Awa',
  lastName: 'Diop',
  email: ' AWA@example.test ',
  password: 'Password123',
  phone: '+221700000000',
};

describe('CreateAdminUserDto', () => {
  it.each([UserRole.PATIENT, UserRole.ADMIN])(
    'accepts common account fields for role %s',
    async (role) => {
      const dto = plainToInstance(CreateAdminUserDto, { ...commonFields, role });
      expect(dto.email).toBe('AWA@example.test');
      expect(await validate(dto)).toHaveLength(0);
    },
  );

  it('requires all professional profile fields for a doctor', async () => {
    const dto = plainToInstance(CreateAdminUserDto, {
      ...commonFields,
      role: UserRole.DOCTOR,
      specialty: 'Cardiologie',
      professionalNumber: 'SN-123',
      address: 'Rue 1',
      city: 'Dakar',
    });

    expect((await validate(dto)).map((error) => error.property)).toContain(
      'establishmentName',
    );
  });

  it('rejects an invalid role and unexpected request properties', async () => {
    const dto = plainToInstance(CreateAdminUserDto, {
      ...commonFields,
      role: 'superuser',
      isActive: false,
    });

    expect((await validate(dto, { whitelist: true, forbidNonWhitelisted: true }))
      .map((error) => error.property)).toEqual(
        expect.arrayContaining(['role', 'isActive']),
      );
  });
});
