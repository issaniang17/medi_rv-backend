import type {
  AppointmentStatus,
  DayOfWeek,
} from '../../database/enums/index.js';

export interface AppointmentResponse {
  id: string;
  patientId: string;
  doctorId: string;
  serviceId: string;
  date: string;
  startTime: string;
  endTime: string;
  priceAtBooking: number;
  reason: string;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentSlot {
  date: string;
  startTime: string;
  endTime: string;
}

export interface AppointmentSlotsResponse {
  doctorId: string;
  serviceId: string;
  duration: number;
  price: number;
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
  slots: AppointmentSlot[];
}
