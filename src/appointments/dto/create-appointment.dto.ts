import { Transform } from 'class-transformer';
import { IsString, Matches, MinLength, IsUUID } from 'class-validator';
import { IsCalendarDate } from '../../availabilities/dto/is-calendar-date.decorator.js';

export class CreateAppointmentDto {
  @IsUUID('4')
  serviceId: string;

  @IsCalendarDate()
  date: string;

  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  startTime: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  reason: string;
}
