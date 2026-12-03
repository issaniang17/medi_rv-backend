import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  type Repository,
} from 'typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentStatus,
  DoctorStatus,
  UserRole,
} from '../database/enums/index.js';
import type { AdminDashboardStats } from './admin-dashboard.types.js';

interface UserCountRow {
  role: UserRole;
  isActive: boolean;
  count: string | number;
}

interface StatusCountRow<Status extends string> {
  status: Status;
  count: string | number;
}

@Injectable()
export class AdminDashboardService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
  ) {}

  async getStats(): Promise<AdminDashboardStats> {
    const [userCounts, doctorCounts, appointmentCounts] = await Promise.all([
      this.users
        .createQueryBuilder('user')
        .select('user.role', 'role')
        .addSelect('user.isActive', 'isActive')
        .addSelect('COUNT(user.id)', 'count')
        .groupBy('user.role')
        .addGroupBy('user.isActive')
        .getRawMany<UserCountRow>(),
      this.doctors
        .createQueryBuilder('doctor')
        .select('doctor.status', 'status')
        .addSelect('COUNT(doctor.id)', 'count')
        .groupBy('doctor.status')
        .getRawMany<StatusCountRow<DoctorStatus>>(),
      this.appointments
        .createQueryBuilder('appointment')
        .select('appointment.status', 'status')
        .addSelect('COUNT(appointment.id)', 'count')
        .groupBy('appointment.status')
        .getRawMany<StatusCountRow<AppointmentStatus>>(),
    ]);

    let totalPatients = 0;
    let activeAccounts = 0;
    let inactiveAccounts = 0;
    for (const row of userCounts) {
      const count = this.toCount(row.count);
      if (row.role === UserRole.PATIENT) {
        totalPatients += count;
      }
      if (row.isActive) {
        activeAccounts += count;
      } else {
        inactiveAccounts += count;
      }
    }

    const doctorCountsByStatus: Record<DoctorStatus, number> = {
      [DoctorStatus.PENDING]: 0,
      [DoctorStatus.APPROVED]: 0,
      [DoctorStatus.REJECTED]: 0,
    };
    for (const row of doctorCounts) {
      doctorCountsByStatus[row.status] = this.toCount(row.count);
    }

    const appointmentsByStatus: Record<AppointmentStatus, number> = {
      [AppointmentStatus.PENDING]: 0,
      [AppointmentStatus.ACCEPTED]: 0,
      [AppointmentStatus.REJECTED]: 0,
      [AppointmentStatus.CANCELLED]: 0,
      [AppointmentStatus.COMPLETED]: 0,
    };
    for (const row of appointmentCounts) {
      appointmentsByStatus[row.status] = this.toCount(row.count);
    }

    return {
      totalPatients,
      totalDoctors: Object.values(doctorCountsByStatus).reduce(
        (total, count) => total + count,
        0,
      ),
      pendingDoctors: doctorCountsByStatus[DoctorStatus.PENDING],
      approvedDoctors: doctorCountsByStatus[DoctorStatus.APPROVED],
      activeAccounts,
      inactiveAccounts,
      totalAppointments: Object.values(appointmentsByStatus).reduce(
        (total, count) => total + count,
        0,
      ),
      appointmentsByStatus,
    };
  }

  private toCount(value: string | number): number {
    const count = Number(value);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new InternalServerErrorException(
        'La base de données a retourné un agrégat invalide.',
      );
    }
    return count;
  }
}
