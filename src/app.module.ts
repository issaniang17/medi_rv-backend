import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildTypeOrmOptions } from './config/database.config.js';
import { validateEnv } from './config/env.validation.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { DoctorsModule } from './doctors/doctors.module.js';
import { ServicesModule } from './services/services.module.js';
import { AvailabilitiesModule } from './availabilities/availabilities.module.js';
import { AppointmentsModule } from './appointments/appointments.module.js';
import { AdminModule } from './admin/admin.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: buildTypeOrmOptions,
    }),
    AuthModule,
    DoctorsModule,
    ServicesModule,
    AvailabilitiesModule,
    AppointmentsModule,
    AdminModule,
    HealthModule,
  ],
})
export class AppModule {}
