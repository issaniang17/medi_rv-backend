import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { DoctorAvailability } from '../database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { Service } from '../database/entities/service.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentsController,
  DoctorAppointmentsController,
  PublicAppointmentSlotsController,
} from './appointments.controller.js';
import { AppointmentsService } from './appointments.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Appointment,
      Doctor,
      DoctorAvailability,
      DoctorUnavailability,
      Service,
      User,
    ]),
  ],
  controllers: [
    PublicAppointmentSlotsController,
    AppointmentsController,
    DoctorAppointmentsController,
  ],
  providers: [AppointmentsService],
})
export class AppointmentsModule {}
