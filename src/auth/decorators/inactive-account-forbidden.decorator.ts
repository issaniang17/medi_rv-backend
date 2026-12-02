import { SetMetadata } from '@nestjs/common';
import { INACTIVE_ACCOUNT_FORBIDDEN_KEY } from '../auth.constants.js';

export const InactiveAccountForbidden = (): MethodDecorator & ClassDecorator =>
  SetMetadata(INACTIVE_ACCOUNT_FORBIDDEN_KEY, true);
