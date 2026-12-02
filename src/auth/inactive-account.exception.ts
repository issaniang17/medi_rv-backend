import { UnauthorizedException } from '@nestjs/common';

export class InactiveAccountException extends UnauthorizedException {
  constructor() {
    super('Compte indisponible.');
  }
}
