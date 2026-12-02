import { IsUUID } from 'class-validator';
import { IsCalendarDate } from '../../availabilities/dto/is-calendar-date.decorator.js';
import { IsPublicDateRange } from '../../availabilities/dto/is-public-date-range.decorator.js';

export class AppointmentSlotsQueryDto {
  @IsUUID('4')
  serviceId: string;

  @IsPublicDateRange()
  @IsCalendarDate()
  from: string;

  @IsCalendarDate()
  to: string;
}
