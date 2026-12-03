import type {
  AppointmentStatus,
} from '../database/enums/index.js';

export interface AdminDashboardStats {
  totalPatients: number;
  totalDoctors: number;
  pendingDoctors: number;
  approvedDoctors: number;
  activeAccounts: number;
  inactiveAccounts: number;
  totalAppointments: number;
  appointmentsByStatus: Record<AppointmentStatus, number>;
}
