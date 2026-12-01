import { UserRole } from '../database/enums/index.js';
import { AuthController } from './auth.controller.js';
import type { AuthPrincipal } from './auth.types.js';
import type { AuthService } from './auth.service.js';

describe('AuthController', () => {
  it('returns only the authenticated user’s public profile from /me', () => {
    const authService = {} as AuthService;
    const controller = new AuthController(authService);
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
});
