import { IsCalendarDate } from './is-calendar-date.decorator.js';
import { IsPublicDateRange } from './is-public-date-range.decorator.js';

export class PublicAvailabilityQueryDto {
  @IsPublicDateRange()
  @IsCalendarDate()
  from: string;

  @IsCalendarDate()
  to: string;
}
