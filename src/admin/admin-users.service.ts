import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  ILike,
  type FindOptionsWhere,
  type Repository,
} from 'typeorm';
import { isPostgresUniqueViolation } from '../common/is-postgres-unique-violation.js';
import { normalizeEmail } from '../common/normalize-email.js';
import {
  hashPassword,
  InvalidPasswordError,
  validateNewPassword,
} from '../common/security/password-hasher.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../database/enums/index.js';
import { CreateAdminUserDto } from './dto/create-admin-user.dto.js';
import type { AdminCreatedUserResponse } from './admin-created-user.types.js';
import { ListAdminUsersDto } from './dto/list-admin-users.dto.js';
import { UpdateAdminUserStatusDto } from './dto/update-admin-user-status.dto.js';
import type {
  AdminUserListResponse,
  AdminUserResponse,
} from './admin-user.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  async createUser(
    input: CreateAdminUserDto,
  ): Promise<AdminCreatedUserResponse> {
    const values = {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizeEmail(input.email),
      phone: input.phone.trim(),
      specialty: input.specialty?.trim(),
      professionalNumber: input.professionalNumber?.trim(),
      address: input.address?.trim(),
      city: input.city?.trim(),
      establishmentName: input.establishmentName?.trim(),
    };
    if (!values.firstName || !values.lastName || !values.phone) {
      throw new BadRequestException(
        'Les informations du compte sont invalides.',
      );
    }

    const doctorValues = [
      values.specialty,
      values.professionalNumber,
      values.address,
      values.city,
      values.establishmentName,
    ];
    if (input.role === UserRole.DOCTOR) {
      if (doctorValues.some((value) => !value)) {
        throw new BadRequestException(
          'Les informations du profil médecin sont obligatoires.',
        );
      }
    } else if (doctorValues.some((value) => value !== undefined)) {
      throw new BadRequestException(
        'Les champs du profil médecin ne sont valides que pour le rôle médecin.',
      );
    }

    try {
      validateNewPassword(input.password);
    } catch (error) {
      if (error instanceof InvalidPasswordError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
    const passwordHash = await hashPassword(input.password);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const existingUser = await users
          .createQueryBuilder('user')
          .where('LOWER(user.email) = :email', { email: values.email })
          .getOne();
        if (existingUser) {
          throw new ConflictException(
            'Un compte utilise déjà cette adresse email.',
          );
        }

        const user = await users.save(
          users.create({
            firstName: values.firstName,
            lastName: values.lastName,
            email: values.email,
            password: passwordHash,
            phone: values.phone,
            gender: input.gender ?? null,
            role: input.role,
            isActive: true,
          }),
        );

        const doctorRepository = manager.getRepository(Doctor);
        const doctorProfile = input.role === UserRole.DOCTOR
          ? await doctorRepository.save(
              doctorRepository.create({
                userId: user.id,
                specialty: values.specialty!,
                professionalNumber: values.professionalNumber!,
                address: values.address!,
                city: values.city!,
                establishmentName: values.establishmentName!,
                status: DoctorStatus.PENDING,
                rejectionReason: null,
              }),
            )
          : null;

        return {
          ...this.toResponse(user),
          gender: user.gender,
          doctorProfile: doctorProfile
            ? {
                id: doctorProfile.id,
                specialty: doctorProfile.specialty,
                professionalNumber: doctorProfile.professionalNumber,
                address: doctorProfile.address,
                city: doctorProfile.city,
                establishmentName: doctorProfile.establishmentName,
                status: doctorProfile.status,
              }
            : null,
        };
      });
    } catch (error) {
      if (isPostgresUniqueViolation(error)) {
        throw new ConflictException(
          'Cette adresse email ou ce numéro professionnel est déjà utilisé.',
        );
      }
      throw error;
    }
  }

  async listUsers(
    query: ListAdminUsersDto,
  ): Promise<AdminUserListResponse> {
    const page = query.page ?? DEFAULT_PAGE;
    const limit = query.limit ?? DEFAULT_LIMIT;
    const filters: FindOptionsWhere<User> = {};

    if (query.role !== undefined) {
      filters.role = query.role;
    }
    if (query.isActive !== undefined) {
      filters.isActive = query.isActive;
    }

    const search = query.search?.trim();
    const escapedSearch = search?.replace(/[\\%_]/g, '\\$&');
    const where: FindOptionsWhere<User>[] = escapedSearch
      ? [
          { ...filters, firstName: ILike(`%${escapedSearch}%`) },
          { ...filters, lastName: ILike(`%${escapedSearch}%`) },
          { ...filters, email: ILike(`%${escapedSearch}%`) },
        ]
      : [filters];

    const [users, total] = await this.users.findAndCount({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data: users.map((user) => this.toResponse(user)),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateUserStatus(
    userId: string,
    adminUserId: string,
    input: UpdateAdminUserStatusDto,
  ): Promise<AdminUserResponse> {
    if (userId.toLowerCase() === adminUserId.toLowerCase()) {
      throw new ForbiddenException(
        'Un administrateur ne peut pas modifier le statut de son propre compte.',
      );
    }

    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Utilisateur introuvable.');
    }

    if (user.isActive === input.isActive) {
      return this.toResponse(user);
    }

    user.isActive = input.isActive;
    const updatedUser = await this.users.save(user);
    return this.toResponse(updatedUser);
  }

  private toResponse(user: User): AdminUserResponse {
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    };
  }
}
