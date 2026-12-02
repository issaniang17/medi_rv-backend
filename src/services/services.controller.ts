import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../database/enums/index.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServicesService } from './services.service.js';
import type { ServiceResponse } from './types/service.types.js';

@Controller('doctors/me/services')
@Roles(UserRole.DOCTOR)
export class DoctorOwnServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateServiceDto,
  ): Promise<ServiceResponse> {
    return this.servicesService.create(user.id, input);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  list(@CurrentUser() user: AuthPrincipal): Promise<ServiceResponse[]> {
    return this.servicesService.listMine(user.id);
  }

  @Patch(':serviceId')
  @HttpCode(HttpStatus.OK)
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('serviceId', new ParseUUIDPipe({ version: '4' })) serviceId: string,
    @Body() input: UpdateServiceDto,
  ): Promise<ServiceResponse> {
    return this.servicesService.update(user.id, serviceId, input);
  }

  @Delete(':serviceId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @CurrentUser() user: AuthPrincipal,
    @Param('serviceId', new ParseUUIDPipe({ version: '4' })) serviceId: string,
  ): Promise<void> {
    return this.servicesService.delete(user.id, serviceId);
  }
}

@Controller('doctors/:doctorId/services')
export class PublicDoctorServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  list(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
  ): Promise<ServiceResponse[]> {
    return this.servicesService.listPublic(doctorId);
  }
}

@Controller('services')
export class PublicServicesController {
  constructor(private readonly servicesService: ServicesService) {}

  @Public()
  @Get(':serviceId')
  @HttpCode(HttpStatus.OK)
  get(
    @Param('serviceId', new ParseUUIDPipe({ version: '4' })) serviceId: string,
  ): Promise<ServiceResponse> {
    return this.servicesService.getPublic(serviceId);
  }
}
