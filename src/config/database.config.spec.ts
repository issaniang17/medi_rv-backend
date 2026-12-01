import { ConfigService } from '@nestjs/config';
import {
  Appointment,
  Doctor,
  DoctorAvailability,
  DoctorUnavailability,
  PasswordResetToken,
  Service,
  User,
} from '../database/entities/index.js';
import { buildTypeOrmOptions } from './database.config.js';

describe('buildTypeOrmOptions', () => {
  it('registers every entity with relations, including Appointment', () => {
    const config = {
      get: (_key: string, defaultValue?: string) => defaultValue,
    } as unknown as ConfigService;

    const options = buildTypeOrmOptions(config);

    expect(options.entities).toEqual([
      User,
      Doctor,
      Service,
      DoctorAvailability,
      DoctorUnavailability,
      Appointment,
      PasswordResetToken,
    ]);
    expect(options).not.toHaveProperty('autoLoadEntities');
  });
});
