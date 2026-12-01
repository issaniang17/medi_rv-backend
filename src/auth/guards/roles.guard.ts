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
import { ROLES_KEY } from '../auth.constants.js';

type AuthenticatedRequest = Request & { user?: AuthPrincipal };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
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
      user.doctorStatus !== DoctorStatus.APPROVED
    ) {
      // Un compte médecin existe avant son approbation, mais ne reçoit pas les droits métier.
      throw new ForbiddenException('Le profil médecin doit être approuvé.');
    }
    return true;
  }
}
