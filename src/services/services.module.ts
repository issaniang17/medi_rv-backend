import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Doctor } from '../database/entities/doctor.entity.js';
import { Service } from '../database/entities/service.entity.js';
import {
  DoctorOwnServicesController,
  PublicDoctorServicesController,
  PublicServicesController,
} from './services.controller.js';
import { ServicesService } from './services.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Doctor, Service])],
  controllers: [
    DoctorOwnServicesController,
    PublicDoctorServicesController,
    PublicServicesController,
  ],
  providers: [ServicesService],
})
export class ServicesModule {}
