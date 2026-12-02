import { IsEnum, Matches } from 'class-validator';
import { DayOfWeek } from '../../database/enums/index.js';

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export class CreateAvailabilityDto {
  @IsEnum(DayOfWeek)
  day: DayOfWeek;

  @Matches(timePattern)
  startTime: string;

  @Matches(timePattern)
  endTime: string;
}
