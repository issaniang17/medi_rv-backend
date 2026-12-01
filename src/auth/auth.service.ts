import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  hashPassword,
  InvalidPasswordError,
  validateNewPassword,
  verifyPassword,
} from '../common/security/password-hasher.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { UserRole } from '../database/enums/index.js';
import type { LoginResponse, PublicUser } from './auth.types.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  if ('driverError' in error) {
    return isUniqueViolation(error.driverError);
  }
  return 'code' in error && error.code === '23505';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
  ) {}

  async register(input: RegisterDto): Promise<PublicUser> {
    this.validatePassword(input.password);
    const firstName = input.firstName.trim();
    const lastName = input.lastName.trim();
    const phone = input.phone.trim();
    if (!firstName || !lastName || !phone) {
      throw new BadRequestException(
        'Les informations du profil sont invalides.',
      );
    }

    const repository = this.users;
    const passwordHash = await hashPassword(input.password);
    try {
      const user = await repository.save(
        repository.create({
          firstName,
          lastName,
          email: normalizeEmail(input.email),
          password: passwordHash,
          phone,
          gender: input.gender ?? null,
          // Le rôle vient du serveur, jamais des données d'inscription publiques.
          role: UserRole.PATIENT,
          isActive: true,
        }),
      );
      return this.toPublicUser(user, null);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'Un compte utilise déjà cette adresse email.',
        );
      }
      throw error;
    }
  }

  async login(input: LoginDto): Promise<LoginResponse> {
    // L'email est insensible à la casse; le mot de passe, lui, reste inchangé.
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('LOWER(user.email) = :email', {
        email: normalizeEmail(input.email),
      })
      .getOne();

    if (!user) {
      await verifyPassword(input.password, null);
      throw new UnauthorizedException('Email ou mot de passe incorrect.');
    }

    const passwordMatches = await verifyPassword(input.password, user.password);
    if (!passwordMatches || !user.isActive) {
      throw new UnauthorizedException('Email ou mot de passe incorrect.');
    }

    const doctor =
      user.role === UserRole.DOCTOR
        ? await this.doctors.findOne({ where: { userId: user.id } })
        : null;
    // Seul l'identifiant est dans le JWT; la stratégie relit les droits en base.
    const accessToken = await this.jwtService.signAsync({ sub: user.id });

    return {
      accessToken,
      user: this.toPublicUser(user, doctor?.status ?? null),
    };
  }

  private validatePassword(password: string): void {
    try {
      validateNewPassword(password);
    } catch (error) {
      if (error instanceof InvalidPasswordError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }

  private toPublicUser(
    user: User,
    doctorStatus: PublicUser['doctorStatus'],
  ): PublicUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      doctorStatus,
    };
  }
}
