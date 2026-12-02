import { IsOptional } from 'class-validator';
import { IsCalendarDate } from './is-calendar-date.decorator.js';

export class ListUnavailabilitiesQueryDto {
  @IsOptional()
  @IsCalendarDate()
  from?: string;

  @IsOptional()
  @IsCalendarDate()
  to?: string;
}
