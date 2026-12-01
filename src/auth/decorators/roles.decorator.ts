import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../database/enums/index.js';
import { ROLES_KEY } from '../auth.constants.js';

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);
