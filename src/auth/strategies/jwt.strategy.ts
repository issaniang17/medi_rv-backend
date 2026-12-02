import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { Doctor } from '../../database/entities/doctor.entity.js';
import { User } from '../../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../../database/enums/index.js';
import { InactiveAccountException } from '../inactive-account.exception.js';
import type { AuthPrincipal } from '../auth.types.js';

interface AccessTokenPayload {
  sub?: unknown;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      issuer: 'medirdv',
      audience: 'medirdv-api',
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthPrincipal> {
    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException('Jeton d’accès invalide.');
    }

    // Recharger les droits à chaque requête empêche un ancien JWT de conserver un accès révoqué.
    const user = await this.users.findOne({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedException('Compte indisponible.');
    }
    if (!user.isActive) {
      throw new InactiveAccountException();
    }

    let doctorStatus: DoctorStatus | null = null;
    let rejectionReason: string | null = null;
    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.doctors.findOne({ where: { userId: user.id } });
      doctorStatus = doctor?.status ?? null;
      if (doctorStatus === DoctorStatus.REJECTED) {
        rejectionReason = doctor?.rejectionReason ?? null;
      }
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      doctorStatus,
      rejectionReason,
    };
  }
}
