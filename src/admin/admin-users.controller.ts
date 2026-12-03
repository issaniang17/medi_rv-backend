import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../database/enums/index.js';
import { ListAdminUsersDto } from './dto/list-admin-users.dto.js';
import { UpdateAdminUserStatusDto } from './dto/update-admin-user-status.dto.js';
import { CreateAdminUserDto } from './dto/create-admin-user.dto.js';
import type { AdminCreatedUserResponse } from './admin-created-user.types.js';
import type {
  AdminUserListResponse,
  AdminUserResponse,
} from './admin-user.types.js';
import { AdminUsersService } from './admin-users.service.js';

@Controller('admin/users')
@Roles(UserRole.ADMIN)
export class AdminUsersController {
  constructor(private readonly adminUsers: AdminUsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createUser(
    @Body() input: CreateAdminUserDto,
  ): Promise<AdminCreatedUserResponse> {
    return this.adminUsers.createUser(input);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  listUsers(
    @Query() query: ListAdminUsersDto,
  ): Promise<AdminUserListResponse> {
    return this.adminUsers.listUsers(query);
  }

  @Patch(':userId/status')
  @HttpCode(HttpStatus.OK)
  updateUserStatus(
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
    @CurrentUser() admin: AuthPrincipal,
    @Body() input: UpdateAdminUserStatusDto,
  ): Promise<AdminUserResponse> {
    return this.adminUsers.updateUserStatus(userId, admin.id, input);
  }
}
