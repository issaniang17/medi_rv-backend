import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AdminDoctorsController,
  DoctorsController,
} from './doctors.controller.js';
import { DoctorsService } from './doctors.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, Doctor])],
  controllers: [DoctorsController, AdminDoctorsController],
  providers: [DoctorsService],
})
export class DoctorsModule {}
