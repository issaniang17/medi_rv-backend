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
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { DoctorApprovalCheckedInService } from '../auth/decorators/doctor-approval-checked-in-service.decorator.js';
import { InactiveAccountForbidden } from '../auth/decorators/inactive-account-forbidden.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../database/enums/index.js';
import { CreateDoctorApplicationDto } from './dto/create-doctor-application.dto.js';
import { ListDoctorApplicationsDto } from './dto/list-doctor-applications.dto.js';
import { UpdateDoctorApplicationStatusDto } from './dto/update-doctor-application-status.dto.js';
import type { DoctorApplicationResponse } from './doctor-application.types.js';
import { ListPublicDoctorsDto } from './dto/list-public-doctors.dto.js';
import type {
  PublicDoctorListResponse,
  PublicDoctorResponse,
} from './public-doctor.types.js';
import type { DoctorProfileResponse } from './doctor-profile.types.js';
import { DoctorsService } from './doctors.service.js';

@Controller('doctors')
export class DoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get('me')
  @Roles(UserRole.DOCTOR)
  @DoctorApprovalCheckedInService()
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  getMyProfile(
    @CurrentUser() user: AuthPrincipal,
  ): Promise<DoctorProfileResponse> {
    return this.doctorsService.getMyProfile(user.id);
  }

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  listPublicDoctors(
    @Query() query: ListPublicDoctorsDto,
  ): Promise<PublicDoctorListResponse> {
    return this.doctorsService.listPublicDoctors(query);
  }

  @Public()
  @Get(':doctorId')
  @HttpCode(HttpStatus.OK)
  getPublicDoctor(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
  ): Promise<PublicDoctorResponse> {
    return this.doctorsService.getPublicDoctor(doctorId);
  }

  @Public()
  @Post('applications')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submitApplication(
    @Body() input: CreateDoctorApplicationDto,
  ): Promise<DoctorApplicationResponse> {
    return this.doctorsService.submitApplication(input);
  }
}

@Controller('admin/doctors')
@Roles(UserRole.ADMIN)
export class AdminDoctorsController {
  constructor(private readonly doctorsService: DoctorsService) {}

  @Get('applications')
  @HttpCode(HttpStatus.OK)
  listApplications(
    @Query() query: ListDoctorApplicationsDto,
  ): Promise<DoctorApplicationResponse[]> {
    return this.doctorsService.listApplications(query.status);
  }

  @Patch(':doctorId/status')
  @HttpCode(HttpStatus.OK)
  updateApplicationStatus(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
    @Body() input: UpdateDoctorApplicationStatusDto,
  ): Promise<DoctorApplicationResponse> {
    return this.doctorsService.updateApplicationStatus(doctorId, input);
  }

  @Patch(':doctorId/reopen')
  @HttpCode(HttpStatus.OK)
  reopenApplication(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
  ): Promise<DoctorApplicationResponse> {
    return this.doctorsService.reopenApplication(doctorId);
  }
}
