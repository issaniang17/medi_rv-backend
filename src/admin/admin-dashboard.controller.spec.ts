import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { RequestMethod } from '@nestjs/common';
import {
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { ROLES_KEY } from '../auth/auth.constants.js';
import { UserRole } from '../database/enums/index.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';

describe('AdminDashboardController access', () => {
  it('exposes dashboard stats only to admins', () => {
    const reflector = new Reflector();

    expect(reflector.get(ROLES_KEY, AdminDashboardController)).toEqual([
      UserRole.ADMIN,
    ]);
    expect(
      Reflect.getMetadata(PATH_METADATA, AdminDashboardController),
    ).toBe('admin/dashboard');
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        AdminDashboardController.prototype.getStats,
      ),
    ).toBe('stats');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        AdminDashboardController.prototype.getStats,
      ),
    ).toBe(RequestMethod.GET);
  });
});
