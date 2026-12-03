import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '../database/enums/index.js';
import type { AdminDashboardStats } from './admin-dashboard.types.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

@Controller('admin/dashboard')
@Roles(UserRole.ADMIN)
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  getStats(): Promise<AdminDashboardStats> {
    return this.dashboard.getStats();
  }
}
