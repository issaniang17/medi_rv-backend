import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import {
  INACTIVE_ACCOUNT_FORBIDDEN_KEY,
  PUBLIC_ROUTE_KEY,
} from '../auth.constants.js';
import { InactiveAccountException } from '../inactive-account.exception.js';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      PUBLIC_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }
    return super.canActivate(context);
  }

  handleRequest<TUser = unknown>(
    error: unknown,
    user: TUser | null | undefined,
    info: unknown,
    context: ExecutionContext,
  ): TUser {
    const inactiveAccountIsForbidden =
      this.reflector.getAllAndOverride<boolean>(
        INACTIVE_ACCOUNT_FORBIDDEN_KEY,
        [context.getHandler(), context.getClass()],
      );
    if (
      error instanceof InactiveAccountException &&
      inactiveAccountIsForbidden
    ) {
      throw new ForbiddenException('Le compte utilisateur doit être actif.');
    }
    return super.handleRequest(error, user, info, context);
  }
}
