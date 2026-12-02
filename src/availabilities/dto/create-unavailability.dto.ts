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

export class CreateUnavailabilityDto {
  @IsCalendarDate()
  date: string;

  @IsBoolean()
  isFullDay: boolean;

  @ValidateIf((input: CreateUnavailabilityDto) => !input.isFullDay)
  @Matches(timePattern)
  startTime?: string;

  @ValidateIf((input: CreateUnavailabilityDto) => !input.isFullDay)
  @Matches(timePattern)
  endTime?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  reason?: string | null;
}
