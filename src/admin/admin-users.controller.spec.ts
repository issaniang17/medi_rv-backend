import { Reflector } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import {
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { ROLES_KEY } from '../auth/auth.constants.js';
import { UserRole } from '../database/enums/index.js';
import { AdminUsersController } from './admin-users.controller.js';

describe('AdminUsersController access', () => {
  it('exposes the admin users routes under the admin role', () => {
    const reflector = new Reflector();

    expect(reflector.get(ROLES_KEY, AdminUsersController)).toEqual([
      UserRole.ADMIN,
    ]);
    expect(Reflect.getMetadata(PATH_METADATA, AdminUsersController)).toBe(
      'admin/users',
    );
    expect(
      Reflect.getMetadata(PATH_METADATA, AdminUsersController.prototype.createUser),
    ).toBe('/');
    expect(
      Reflect.getMetadata(METHOD_METADATA, AdminUsersController.prototype.createUser),
    ).toBe(RequestMethod.POST);
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        AdminUsersController.prototype.listUsers,
      ),
    ).toBe('/');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        AdminUsersController.prototype.listUsers,
      ),
    ).toBe(RequestMethod.GET);
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        AdminUsersController.prototype.updateUserStatus,
      ),
    ).toBe(':userId/status');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        AdminUsersController.prototype.updateUserStatus,
      ),
    ).toBe(RequestMethod.PATCH);
  });
});
