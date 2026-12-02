import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { DoctorAvailability } from '../database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  DoctorAvailabilitiesController,
  DoctorUnavailabilitiesController,
  PublicAvailabilitiesController,
} from './availabilities.controller.js';
import { AvailabilitiesService } from './availabilities.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Appointment,
      Doctor,
      DoctorAvailability,
      DoctorUnavailability,
      User,
    ]),
  ],
  controllers: [
    DoctorAvailabilitiesController,
    DoctorUnavailabilitiesController,
    PublicAvailabilitiesController,
  ],
  providers: [AvailabilitiesService],
})
export class AvailabilitiesModule {}
