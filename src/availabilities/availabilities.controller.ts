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
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { InactiveAccountForbidden } from '../auth/decorators/inactive-account-forbidden.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../database/enums/index.js';
import { CreateAvailabilityDto } from './dto/create-availability.dto.js';
import { CreateUnavailabilityDto } from './dto/create-unavailability.dto.js';
import { ListUnavailabilitiesQueryDto } from './dto/list-unavailabilities-query.dto.js';
import { PublicAvailabilityQueryDto } from './dto/public-availability-query.dto.js';
import { UpdateAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateUnavailabilityDto } from './dto/update-unavailability.dto.js';
import { AvailabilitiesService } from './availabilities.service.js';
import type {
  AvailabilityResponse,
  PublicAvailabilityResponse,
  UnavailabilityResponse,
} from './types/availability.types.js';

@Controller('doctors/me/availabilities')
@Roles(UserRole.DOCTOR)
@InactiveAccountForbidden()
export class DoctorAvailabilitiesController {
  constructor(private readonly availabilities: AvailabilitiesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateAvailabilityDto,
  ): Promise<AvailabilityResponse> {
    return this.availabilities.createAvailability(user.id, input);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  list(@CurrentUser() user: AuthPrincipal): Promise<AvailabilityResponse[]> {
    return this.availabilities.listAvailabilities(user.id);
  }

  @Patch(':availabilityId')
  @HttpCode(HttpStatus.OK)
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('availabilityId', new ParseUUIDPipe({ version: '4' }))
    availabilityId: string,
    @Body() input: UpdateAvailabilityDto,
  ): Promise<AvailabilityResponse> {
    return this.availabilities.updateAvailability(
      user.id,
      availabilityId,
      input,
    );
  }

  @Delete(':availabilityId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @CurrentUser() user: AuthPrincipal,
    @Param('availabilityId', new ParseUUIDPipe({ version: '4' }))
    availabilityId: string,
  ): Promise<void> {
    return this.availabilities.deleteAvailability(user.id, availabilityId);
  }
}

@Controller('doctors/me/unavailabilities')
@Roles(UserRole.DOCTOR)
@InactiveAccountForbidden()
export class DoctorUnavailabilitiesController {
  constructor(private readonly availabilities: AvailabilitiesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthPrincipal,
    @Body() input: CreateUnavailabilityDto,
  ): Promise<UnavailabilityResponse> {
    return this.availabilities.createUnavailability(user.id, input);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  list(
    @CurrentUser() user: AuthPrincipal,
    @Query() query: ListUnavailabilitiesQueryDto,
  ): Promise<UnavailabilityResponse[]> {
    return this.availabilities.listUnavailabilities(user.id, query);
  }

  @Patch(':unavailabilityId')
  @HttpCode(HttpStatus.OK)
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('unavailabilityId', new ParseUUIDPipe({ version: '4' }))
    unavailabilityId: string,
    @Body() input: UpdateUnavailabilityDto,
  ): Promise<UnavailabilityResponse> {
    return this.availabilities.updateUnavailability(
      user.id,
      unavailabilityId,
      input,
    );
  }

  @Delete(':unavailabilityId')
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(
    @CurrentUser() user: AuthPrincipal,
    @Param('unavailabilityId', new ParseUUIDPipe({ version: '4' }))
    unavailabilityId: string,
  ): Promise<void> {
    return this.availabilities.deleteUnavailability(user.id, unavailabilityId);
  }
}

@Controller('doctors/:doctorId/availability')
export class PublicAvailabilitiesController {
  constructor(private readonly availabilities: AvailabilitiesService) {}

  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  get(
    @Param('doctorId', new ParseUUIDPipe({ version: '4' })) doctorId: string,
    @Query() query: PublicAvailabilityQueryDto,
  ): Promise<PublicAvailabilityResponse> {
    return this.availabilities.getPublicAvailability(doctorId, query);
  }
}
