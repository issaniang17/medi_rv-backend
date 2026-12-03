import { InternalServerErrorException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentStatus,
  DoctorStatus,
  UserRole,
} from '../database/enums/index.js';
import { AdminDashboardService } from './admin-dashboard.service.js';

function createCountQueryBuilder(rows: unknown[]) {
  return {
    select: vi.fn().mockReturnThis(),
    addSelect: vi.fn().mockReturnThis(),
    groupBy: vi.fn().mockReturnThis(),
    addGroupBy: vi.fn().mockReturnThis(),
    getRawMany: vi.fn().mockResolvedValue(rows),
  };
}

function createHarness({
  userCounts = [],
  doctorCounts = [],
  appointmentCounts = [],
}: {
  userCounts?: unknown[];
  doctorCounts?: unknown[];
  appointmentCounts?: unknown[];
} = {}) {
  const userQuery = createCountQueryBuilder(userCounts);
  const doctorQuery = createCountQueryBuilder(doctorCounts);
  const appointmentQuery = createCountQueryBuilder(appointmentCounts);
  const users = { createQueryBuilder: vi.fn(() => userQuery) };
  const doctors = { createQueryBuilder: vi.fn(() => doctorQuery) };
  const appointments = {
    createQueryBuilder: vi.fn(() => appointmentQuery),
  };
  const service = new AdminDashboardService(
    users as unknown as Repository<User>,
    doctors as unknown as Repository<Doctor>,
    appointments as unknown as Repository<Appointment>,
  );

  return { service, userQuery, doctorQuery, appointmentQuery };
}

describe('AdminDashboardService', () => {
  it('aggregates account, doctor-profile, and appointment totals by their own statuses', async () => {
    const { service, userQuery, doctorQuery, appointmentQuery } =
      createHarness({
        userCounts: [
          { role: UserRole.PATIENT, isActive: true, count: '4' },
          { role: UserRole.PATIENT, isActive: false, count: '1' },
          { role: UserRole.DOCTOR, isActive: true, count: '3' },
          { role: UserRole.ADMIN, isActive: true, count: '1' },
          { role: UserRole.ADMIN, isActive: false, count: '1' },
        ],
        doctorCounts: [
          { status: DoctorStatus.PENDING, count: '2' },
          { status: DoctorStatus.APPROVED, count: '5' },
          { status: DoctorStatus.REJECTED, count: '1' },
        ],
        appointmentCounts: [
          { status: AppointmentStatus.PENDING, count: '2' },
          { status: AppointmentStatus.ACCEPTED, count: '3' },
          { status: AppointmentStatus.REJECTED, count: '1' },
          { status: AppointmentStatus.CANCELLED, count: '4' },
          { status: AppointmentStatus.COMPLETED, count: '2' },
        ],
      });

    await expect(service.getStats()).resolves.toEqual({
      totalPatients: 5,
      totalDoctors: 8,
      pendingDoctors: 2,
      approvedDoctors: 5,
      activeAccounts: 8,
      inactiveAccounts: 2,
      totalAppointments: 12,
      appointmentsByStatus: {
        pending: 2,
        accepted: 3,
        rejected: 1,
        cancelled: 4,
        completed: 2,
      },
    });
    expect(userQuery.groupBy).toHaveBeenCalledWith('user.role');
    expect(userQuery.addGroupBy).toHaveBeenCalledWith('user.isActive');
    expect(doctorQuery.groupBy).toHaveBeenCalledWith('doctor.status');
    expect(appointmentQuery.groupBy).toHaveBeenCalledWith(
      'appointment.status',
    );
  });

  it('returns zero for every statistic when the tables contain no rows', async () => {
    const { service } = createHarness();

    await expect(service.getStats()).resolves.toEqual({
      totalPatients: 0,
      totalDoctors: 0,
      pendingDoctors: 0,
      approvedDoctors: 0,
      activeAccounts: 0,
      inactiveAccounts: 0,
      totalAppointments: 0,
      appointmentsByStatus: {
        pending: 0,
        accepted: 0,
        rejected: 0,
        cancelled: 0,
        completed: 0,
      },
    });
  });

  it('rejects invalid aggregate values instead of returning misleading counts', async () => {
    const { service } = createHarness({
      userCounts: [{ role: UserRole.PATIENT, isActive: true, count: 'NaN' }],
    });

    await expect(service.getStats()).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});
