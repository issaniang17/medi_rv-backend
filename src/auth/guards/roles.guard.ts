import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { DoctorStatus, UserRole } from '../../database/enums/index.js';
import type { AuthPrincipal } from '../auth.types.js';
import {
  DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY,
  ROLES_KEY,
} from '../auth.constants.js';

type AuthenticatedRequest = Request & { user?: AuthPrincipal };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const doctorApprovalCheckedInService =
      this.reflector.getAllAndOverride<boolean>(
        DOCTOR_APPROVAL_CHECKED_IN_SERVICE_KEY,
        [context.getHandler(), context.getClass()],
      );
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length) {
      return true;
    }

    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Autorisation insuffisante.');
    }

    if (
      user.role === UserRole.DOCTOR &&
      user.doctorStatus !== DoctorStatus.APPROVED &&
      !doctorApprovalCheckedInService
    ) {
      // Un compte médecin existe avant son approbation, mais ne reçoit pas les droits métier.
      throw new ForbiddenException('Le profil médecin doit être approuvé.');
    }
    return true;
  }
}
