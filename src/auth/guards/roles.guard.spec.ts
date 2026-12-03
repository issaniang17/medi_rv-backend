import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import {
  DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY,
  ROLES_KEY,
} from '../auth.constants.js';
import { DoctorStatus, UserRole } from '../../database/enums/index.js';
import type { AuthPrincipal } from '../auth.types.js';
import { RolesGuard } from './roles.guard.js';

function createGuard(
  user: AuthPrincipal | undefined,
  roles: UserRole[],
  doctorApprovalCheckedInService = false,
) {
  const reflector = {
    getAllAndOverride: vi.fn((key: string) =>
      key === ROLES_KEY
        ? roles
        : key === DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY
          ? doctorApprovalCheckedInService
          : undefined,
    ),
  };
  const guard = new RolesGuard(reflector as unknown as Reflector);
  const context = {
    getHandler: vi.fn(),
    getClass: vi.fn(),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
  return { guard, context };
}

describe('RolesGuard', () => {
  it('forbids users whose current database role is not permitted', () => {
    const patient: AuthPrincipal = {
      id: 'patient-id',
      email: 'patient@example.test',
      firstName: 'Patient',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.PATIENT,
      isActive: true,
      doctorStatus: null,
      rejectionReason: null,
    };
    const { guard, context } = createGuard(patient, [UserRole.ADMIN]);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('requires an approved doctor profile for doctor routes', () => {
    const pendingDoctor: AuthPrincipal = {
      id: 'doctor-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.DOCTOR,
      isActive: true,
      doctorStatus: DoctorStatus.PENDING,
      rejectionReason: null,
    };
    const { guard, context } = createGuard(pendingDoctor, [UserRole.DOCTOR]);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows an approved doctor on doctor routes', () => {
    const approvedDoctor: AuthPrincipal = {
      id: 'doctor-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.DOCTOR,
      isActive: true,
      doctorStatus: DoctorStatus.APPROVED,
      rejectionReason: null,
    };
    const { guard, context } = createGuard(approvedDoctor, [UserRole.DOCTOR]);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('lets the profile service return 404 for a doctor with no associated profile', () => {
    const doctorWithoutProfile: AuthPrincipal = {
      id: 'doctor-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Test',
      phone: '0000000000',
      role: UserRole.DOCTOR,
      isActive: true,
      doctorStatus: null,
      rejectionReason: null,
    };
    const { guard, context } = createGuard(
      doctorWithoutProfile,
      [UserRole.DOCTOR],
      true,
    );

    expect(guard.canActivate(context)).toBe(true);
  });
});
