import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { IsCalendarDate } from './is-calendar-date.decorator.js';
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export class UpdateUnavailabilityDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsCalendarDate()
  date?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isFullDay?: boolean;

  @IsOptional()
  @ValidateIf((input: UpdateUnavailabilityDto) => input.isFullDay !== true)
  @Matches(timePattern)
  startTime?: string | null;

  @IsOptional()
  @ValidateIf((input: UpdateUnavailabilityDto) => input.isFullDay !== true)
  @Matches(timePattern)
  endTime?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  reason?: string | null;
}
