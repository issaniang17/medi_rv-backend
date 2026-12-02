import { ValidateIf, IsEnum, Matches } from 'class-validator';
import { DayOfWeek } from '../../database/enums/index.js';

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export class UpdateAvailabilityDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(DayOfWeek)
  day?: DayOfWeek;

  @ValidateIf((_object, value) => value !== undefined)
  @Matches(timePattern)
  startTime?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Matches(timePattern)
  endTime?: string;
}
