import { UserRole } from '../database/enums/index.js';
import { AuthController } from './auth.controller.js';
import type { AuthPrincipal } from './auth.types.js';
import type { AuthService } from './auth.service.js';
import { PasswordManagementService } from './password-management.service.js';
import { PATH_METADATA, METHOD_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLIC_ROUTE_KEY } from './auth.constants.js';

describe('AuthController', () => {
  it('returns only the authenticated user’s public profile from /me', () => {
    const authService = {} as AuthService;
    const controller = new AuthController(authService, {} as PasswordManagementService);
    const currentUser: AuthPrincipal = {
      id: 'user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      role: UserRole.PATIENT,
      isActive: true,
      doctorStatus: null,
      rejectionReason: null,
    };

    expect(controller.me(currentUser)).toEqual({
      id: 'user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      role: UserRole.PATIENT,
      doctorStatus: null,
      rejectionReason: null,
    });
    expect(controller.me(currentUser)).not.toHaveProperty('isActive');
  });

  it('passes the authenticated subject id to the protected password-change service', async () => {
    const passwordManagement = {
      changePassword: vi.fn().mockResolvedValue(undefined),
    } as unknown as PasswordManagementService;
    const controller = new AuthController({} as AuthService, passwordManagement);
    const input = {
      currentPassword: 'Current-pass-123',
      newPassword: 'New-secret-456',
      confirmPassword: 'New-secret-456',
    };
    const user: AuthPrincipal = {
      id: 'authenticated-user-id',
      email: 'person@example.test',
      firstName: 'Test',
      lastName: 'User',
      phone: '0000000000',
      role: UserRole.PATIENT,
      isActive: true,
      doctorStatus: null,
      rejectionReason: null,
    };

    await controller.changePassword(user, input);
    expect(passwordManagement.changePassword).toHaveBeenCalledWith(
      'authenticated-user-id',
      input,
    );
  });

  it('declares protected password change and public, throttled recovery routes', () => {
    const reflector = new Reflector();
    const prototype = AuthController.prototype;
    expect(Reflect.getMetadata(PATH_METADATA, prototype.changePassword)).toBe('change-password');
    expect(Reflect.getMetadata(METHOD_METADATA, prototype.changePassword)).toBe(RequestMethod.PATCH);
    expect(reflector.get(PUBLIC_ROUTE_KEY, prototype.changePassword)).not.toBe(true);
    for (const [method, path] of [
      [prototype.forgotPassword, 'forgot-password'],
      [prototype.resetPassword, 'reset-password'],
    ] as const) {
      expect(Reflect.getMetadata(PATH_METADATA, method)).toBe(path);
      expect(Reflect.getMetadata(METHOD_METADATA, method)).toBe(RequestMethod.POST);
      expect(reflector.get(PUBLIC_ROUTE_KEY, method)).toBe(true);
    }
  });
});
