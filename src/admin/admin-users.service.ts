import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, type FindOptionsWhere, type Repository } from 'typeorm';
import { User } from '../database/entities/user.entity.js';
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
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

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
