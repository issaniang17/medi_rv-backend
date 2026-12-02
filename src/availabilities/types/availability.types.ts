import type { DayOfWeek } from '../../database/enums/index.js';

export interface AvailabilityResponse {
  id: string;
  day: DayOfWeek;
  startTime: string;
  endTime: string;
}

export interface UnavailabilityResponse {
  id: string;
  date: string;
  isFullDay: boolean;
  startTime: string | null;
  endTime: string | null;
  reason: string | null;
}

export interface PublicAvailabilityResponse {
  weeklyAvailabilities: Array<{
    day: DayOfWeek;
    startTime: string;
    endTime: string;
  }>;
  unavailabilities: Array<{
    date: string;
    isFullDay: boolean;
    startTime: string | null;
    endTime: string | null;
  }>;
}
