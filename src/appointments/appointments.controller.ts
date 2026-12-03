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
import { InactiveAccountForbidden } from '../auth/decorators/inactive-account-forbidden.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../database/enums/index.js';
import { AppointmentSlotsQueryDto } from './dto/appointment-slots-query.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { EmptyActionDto } from './dto/empty-action.dto.js';
import { AppointmentsService } from './appointments.service.js';
import type {
  AppointmentDetailsResponse,
  AppointmentResponse,
  AppointmentSlotsResponse,
  DoctorAppointmentResponse,
  PatientAppointmentResponse,
} from './types/appointment.types.js';

@Controller('doctors/:doctorId/appointment-slots')
export class PublicAppointmentSlotsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  list(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
    @Query() query: AppointmentSlotsQueryDto,
  ): Promise<AppointmentSlotsResponse> {
    return this.appointments.getAvailableSlots(doctorId, query);
  }
}

@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post()
  @Roles(UserRole.PATIENT)
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateAppointmentDto,
  ): Promise<AppointmentResponse> {
    return this.appointments.create(user.id, input);
  }

  @Get('me')
  @Roles(UserRole.PATIENT)
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  listMine(
    @CurrentUser() user: AuthPrincipal,
  ): Promise<PatientAppointmentResponse[]> {
    return this.appointments.listForPatient(user.id);
  }

  @Get(':appointmentId')
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  get(
    @CurrentUser() user: AuthPrincipal,
    @Param('appointmentId', new ParseUUIDPipe({ version: '4' }))
    appointmentId: string,
  ): Promise<AppointmentDetailsResponse> {
    return this.appointments.getOne(user, appointmentId);
  }

  @Patch(':appointmentId/cancel')
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  cancel(
    @CurrentUser() user: AuthPrincipal,
    @Param('appointmentId', new ParseUUIDPipe({ version: '4' }))
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    return this.appointments.cancel(user, appointmentId);
  }

  @Patch(':appointmentId/accept')
  @Roles(UserRole.DOCTOR)
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  accept(
    @CurrentUser() user: AuthPrincipal,
    @Param('appointmentId', new ParseUUIDPipe({ version: '4' }))
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    return this.appointments.transitionByDoctor(
      user.id,
      appointmentId,
      'accept',
    );
  }

  @Patch(':appointmentId/reject')
  @Roles(UserRole.DOCTOR)
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  reject(
    @CurrentUser() user: AuthPrincipal,
    @Param('appointmentId', new ParseUUIDPipe({ version: '4' }))
    appointmentId: string,
    @Body() _input: EmptyActionDto,
  ): Promise<AppointmentResponse> {
    return this.appointments.transitionByDoctor(
      user.id,
      appointmentId,
      'reject',
    );
  }

  @Patch(':appointmentId/complete')
  @Roles(UserRole.DOCTOR)
  @InactiveAccountForbidden()
  @HttpCode(HttpStatus.OK)
  complete(
    @CurrentUser() user: AuthPrincipal,
    @Param('appointmentId', new ParseUUIDPipe({ version: '4' }))
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    return this.appointments.transitionByDoctor(
      user.id,
      appointmentId,
      'complete',
    );
  }
}

@Controller('doctors/me/appointments')
@Roles(UserRole.DOCTOR)
@InactiveAccountForbidden()
export class DoctorAppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  listMine(
    @CurrentUser() user: AuthPrincipal,
  ): Promise<DoctorAppointmentResponse[]> {
    return this.appointments.listForDoctor(user.id);
  }
}
