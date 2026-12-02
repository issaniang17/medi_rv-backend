import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { DoctorAvailability } from '../database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentStatus,
  DayOfWeek,
  DoctorStatus,
  UserRole,
} from '../database/enums/index.js';
import { CreateAvailabilityDto } from './dto/create-availability.dto.js';
import { CreateUnavailabilityDto } from './dto/create-unavailability.dto.js';
import { PublicAvailabilityQueryDto } from './dto/public-availability-query.dto.js';
import { UpdateAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateUnavailabilityDto } from './dto/update-unavailability.dto.js';
import { AvailabilitiesService } from './availabilities.service.js';

const userId = '66a7be31-a809-4b6c-9e03-3baab12a0001';
const doctorId = '66a7be31-a809-4b6c-9e03-3baab12a0002';
const availabilityId = '66a7be31-a809-4b6c-9e03-3baab12a0003';
const unavailabilityId = '66a7be31-a809-4b6c-9e03-3baab12a0004';

interface TestAppointment {
  id: string;
  doctorId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
}

function createHarness() {
  const doctor: Doctor = {
    id: doctorId,
    userId,
    status: DoctorStatus.APPROVED,
  } as Doctor;
  const owner = {
    id: userId,
    isActive: true,
    role: UserRole.DOCTOR,
  } as User;
  const doctors = {
    findOne: vi.fn(
      async (options: {
        where: { id?: string; userId?: string; status?: DoctorStatus };
      }) => {
        if (
          (options.where.id && options.where.id !== doctorId) ||
          (options.where.userId && options.where.userId !== userId) ||
          (options.where.status && options.where.status !== doctor.status)
        ) {
          return null;
        }
        return { ...doctor, user: owner };
      },
    ),
  };
  const availabilityRows: DoctorAvailability[] = [];
  const unavailabilityRows: DoctorUnavailability[] = [];
  const appointments: TestAppointment[] = [];
  let availabilitySaveError: unknown;

  const availabilityRepository = {
    create: vi.fn((values: Partial<DoctorAvailability>) => values),
    save: vi.fn(async (row: Partial<DoctorAvailability>) => {
      if (availabilitySaveError) {
        throw availabilitySaveError;
      }
      const saved = {
        id: row.id ?? availabilityId,
        ...row,
      } as DoctorAvailability;
      const index = availabilityRows.findIndex(
        (entry) => entry.id === saved.id,
      );
      if (index >= 0) {
        availabilityRows[index] = saved;
      } else {
        availabilityRows.push(saved);
      }
      return saved;
    }),
    find: vi.fn(async (options: { where: { doctorId: string } }) =>
      availabilityRows.filter((row) => row.doctorId === options.where.doctorId),
    ),
    findOne: vi.fn(
      async (options: { where: { id: string; doctorId: string } }) =>
        availabilityRows.find(
          (row) =>
            row.id === options.where.id &&
            row.doctorId === options.where.doctorId,
        ) ?? null,
    ),
    remove: vi.fn(async (row: DoctorAvailability) => {
      const index = availabilityRows.findIndex((entry) => entry.id === row.id);
      if (index >= 0) {
        availabilityRows.splice(index, 1);
      }
      return row;
    }),
  };
  const unavailabilityRepository = {
    create: vi.fn((values: Partial<DoctorUnavailability>) => values),
    save: vi.fn(async (row: Partial<DoctorUnavailability>) => {
      const saved = {
        id: row.id ?? unavailabilityId,
        ...row,
      } as DoctorUnavailability;
      const index = unavailabilityRows.findIndex(
        (entry) => entry.id === saved.id,
      );
      if (index >= 0) {
        unavailabilityRows[index] = saved;
      } else {
        unavailabilityRows.push(saved);
      }
      return saved;
    }),
    find: vi.fn(
      async (options: {
        where: {
          doctorId: string;
          date?: { _type?: string; _value?: unknown; _useParameter?: boolean };
        };
      }) =>
        unavailabilityRows.filter(
          (row) => row.doctorId === options.where.doctorId,
        ),
    ),
    findOne: vi.fn(
      async (options: { where: { id: string; doctorId: string } }) =>
        unavailabilityRows.find(
          (row) =>
            row.id === options.where.id &&
            row.doctorId === options.where.doctorId,
        ) ?? null,
    ),
    delete: vi.fn(async (criteria: { id: string; doctorId: string }) => {
      const index = unavailabilityRows.findIndex(
        (row) => row.id === criteria.id && row.doctorId === criteria.doctorId,
      );
      if (index < 0) {
        return { affected: 0 };
      }
      unavailabilityRows.splice(index, 1);
      return { affected: 1 };
    }),
  };

  const appointmentRepository = {
    createQueryBuilder: vi.fn(() => {
      let requestedDoctorId = '';
      let statuses: AppointmentStatus[] = [];
      let fromDate = '';
      const builder = {
        select: vi.fn().mockReturnThis(),
        where: vi.fn((_condition: string, values: { doctorId: string }) => {
          requestedDoctorId = values.doctorId;
          return builder;
        }),
        andWhere: vi.fn(
          (
            condition: string,
            values: {
              statuses?: AppointmentStatus[];
              fromDate?: string;
            },
          ) => {
            if (values.statuses) {
              statuses = values.statuses;
            }
            if (values.fromDate) {
              fromDate = values.fromDate;
            }
            return builder;
          },
        ),
        getMany: vi.fn(async () =>
          appointments.filter(
            (appointment) =>
              appointment.doctorId === requestedDoctorId &&
              statuses.includes(appointment.status) &&
              appointment.date >= fromDate,
          ),
        ),
      };
      return builder;
    }),
  };

  const manager = {
    getRepository: vi.fn((entity: unknown) => {
      if (entity === Doctor) {
        return {
          findOne: doctors.findOne,
        };
      }
      if (entity === User) {
        return {
          findOne: vi.fn(async () => owner),
        };
      }
      if (entity === DoctorAvailability) {
        return availabilityRepository;
      }
      if (entity === DoctorUnavailability) {
        return unavailabilityRepository;
      }
      if (entity === Appointment) {
        return appointmentRepository;
      }
      throw new Error('Unexpected repository request in test.');
    }),
  };
  const dataSource = {
    transaction: vi.fn(
      async <T>(callback: (transactionManager: EntityManager) => Promise<T>) =>
        callback(manager as unknown as EntityManager),
    ),
  };
  const service = new AvailabilitiesService(
    dataSource as unknown as DataSource,
    doctors as unknown as Repository<Doctor>,
    availabilityRepository as unknown as Repository<DoctorAvailability>,
    unavailabilityRepository as unknown as Repository<DoctorUnavailability>,
  );

  return {
    service,
    doctor,
    owner,
    availabilityRows,
    unavailabilityRows,
    appointments,
    availabilityRepository,
    unavailabilityRepository,
    dataSource,
    setAvailabilitySaveError(error: unknown) {
      availabilitySaveError = error;
    },
  };
}

describe('AvailabilitiesService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-01T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates and lists a weekly range for the authenticated approved doctor', async () => {
    const { service, availabilityRepository, dataSource } = createHarness();
    const result = await service.createAvailability(userId, {
      day: DayOfWeek.MONDAY,
      startTime: '09:00',
      endTime: '12:00',
    } as CreateAvailabilityDto);

    expect(dataSource.transaction).toHaveBeenCalledOnce();
    expect(availabilityRepository.create).toHaveBeenCalledWith({
      doctorId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00',
      endTime: '12:00',
    });
    expect(result).toEqual({
      id: availabilityId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00',
      endTime: '12:00',
    });
    await expect(service.listAvailabilities(userId)).resolves.toEqual([result]);
  });

  it('rejects invalid and reversed weekly hours', async () => {
    const { service } = createHarness();
    await expect(
      service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '09:00',
        endTime: '09:00',
      } as CreateAvailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '9:00',
        endTime: '12:00',
      } as CreateAvailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts adjacent ranges and maps only known exclusion constraints to 409', async () => {
    const { service, setAvailabilitySaveError } = createHarness();
    await service.createAvailability(userId, {
      day: DayOfWeek.MONDAY,
      startTime: '09:00',
      endTime: '12:00',
    } as CreateAvailabilityDto);
    const adjacent = createHarness();
    adjacent.availabilityRows.push({
      id: 'existing',
      doctorId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00:00',
      endTime: '12:00:00',
    } as DoctorAvailability);
    await expect(
      adjacent.service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '12:00',
        endTime: '15:00',
      } as CreateAvailabilityDto),
    ).resolves.toMatchObject({ startTime: '12:00' });

    setAvailabilitySaveError({
      driverError: {
        code: '23P01',
        constraint: 'ex_doctor_availabilities_no_overlap',
      },
    });
    await expect(
      service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '10:00',
        endTime: '13:00',
      } as CreateAvailabilityDto),
    ).rejects.toBeInstanceOf(ConflictException);

    setAvailabilitySaveError({
      driverError: { code: '23503', constraint: 'some_other_constraint' },
    });
    await expect(
      service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '10:00',
        endTime: '13:00',
      } as CreateAvailabilityDto),
    ).rejects.toMatchObject({
      driverError: { code: '23503' },
    });
  });

  it('blocks weekly updates and deletion that would uncover future active appointments', async () => {
    const { service, availabilityRows, appointments } = createHarness();
    availabilityRows.push({
      id: availabilityId,
      doctorId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00:00',
      endTime: '12:00:00',
    } as DoctorAvailability);
    appointments.push({
      id: 'appointment-1',
      doctorId,
      date: '2030-01-07',
      startTime: '09:30:00',
      endTime: '10:30:00',
      status: AppointmentStatus.PENDING,
    });

    await expect(
      service.updateAvailability(userId, availabilityId, {
        startTime: '10:00',
      } as UpdateAvailabilityDto),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.deleteAvailability(userId, availabilityId),
    ).rejects.toBeInstanceOf(ConflictException);

    appointments[0].status = AppointmentStatus.REJECTED;
    await expect(
      service.updateAvailability(userId, availabilityId, {
        startTime: '10:00',
      } as UpdateAvailabilityDto),
    ).resolves.toMatchObject({ startTime: '10:00' });

    const accepted = createHarness();
    accepted.availabilityRows.push({
      id: availabilityId,
      doctorId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00:00',
      endTime: '12:00:00',
    } as DoctorAvailability);
    accepted.appointments.push({
      id: 'appointment-accepted',
      doctorId,
      date: '2030-01-07',
      startTime: '09:30:00',
      endTime: '10:30:00',
      status: AppointmentStatus.ACCEPTED,
    });
    await expect(
      accepted.service.deleteAvailability(userId, availabilityId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns 404 for availability not owned and rejects an empty patch', async () => {
    const { service } = createHarness();
    await expect(
      service.updateAvailability(userId, 'another-id', {
        startTime: '10:00',
      } as UpdateAvailabilityDto),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.updateAvailability(userId, availabilityId, {}),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates full-day and partial exceptions, while validating date and hours', async () => {
    const { service } = createHarness();
    await expect(
      service.createUnavailability(userId, {
        date: '2030-01-07',
        isFullDay: true,
      } as CreateUnavailabilityDto),
    ).resolves.toMatchObject({
      date: '2030-01-07',
      isFullDay: true,
      startTime: null,
      endTime: null,
    });

    const partial = createHarness();
    await expect(
      partial.service.createUnavailability(userId, {
        date: '2030-01-07',
        isFullDay: false,
        startTime: '14:00',
        endTime: '16:00',
        reason: '  Fermeture exceptionnelle  ',
      } as CreateUnavailabilityDto),
    ).resolves.toMatchObject({
      startTime: '14:00',
      endTime: '16:00',
      reason: 'Fermeture exceptionnelle',
    });

    await expect(
      partial.service.createUnavailability(userId, {
        date: '2030-02-31',
        isFullDay: true,
      } as CreateUnavailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      partial.service.createUnavailability(userId, {
        date: '2030-01-07',
        isFullDay: false,
        startTime: '16:00',
        endTime: '14:00',
      } as CreateUnavailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      partial.service.createUnavailability(userId, {
        date: '2029-12-31',
        isFullDay: true,
      } as CreateUnavailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('blocks only overlapping future pending or accepted appointments for exceptions', async () => {
    for (const status of [
      AppointmentStatus.PENDING,
      AppointmentStatus.ACCEPTED,
    ]) {
      const harness = createHarness();
      harness.appointments.push({
        id: 'appointment-1',
        doctorId,
        date: '2030-01-07',
        startTime: '14:00:00',
        endTime: '15:00:00',
        status,
      });
      await expect(
        harness.service.createUnavailability(userId, {
          date: '2030-01-07',
          isFullDay: false,
          startTime: '14:30',
          endTime: '16:00',
        } as CreateUnavailabilityDto),
      ).rejects.toBeInstanceOf(ConflictException);
    }

    for (const status of [
      AppointmentStatus.REJECTED,
      AppointmentStatus.CANCELLED,
      AppointmentStatus.COMPLETED,
    ]) {
      const harness = createHarness();
      harness.appointments.push({
        id: 'appointment-1',
        doctorId,
        date: '2030-01-07',
        startTime: '14:00:00',
        endTime: '15:00:00',
        status,
      });
      await expect(
        harness.service.createUnavailability(userId, {
          date: '2030-01-07',
          isFullDay: false,
          startTime: '14:30',
          endTime: '16:00',
        } as CreateUnavailabilityDto),
      ).resolves.toBeDefined();
    }
  });

  it('uses half-open ranges and allows past non-blocking appointment statuses', async () => {
    const adjacent = createHarness();
    adjacent.appointments.push({
      id: 'appointment-adjacent',
      doctorId,
      date: '2030-01-07',
      startTime: '12:00:00',
      endTime: '13:00:00',
      status: AppointmentStatus.ACCEPTED,
    });
    await expect(
      adjacent.service.createUnavailability(userId, {
        date: '2030-01-07',
        isFullDay: false,
        startTime: '09:00',
        endTime: '12:00',
      } as CreateUnavailabilityDto),
    ).resolves.toBeDefined();

    for (const status of [
      AppointmentStatus.REJECTED,
      AppointmentStatus.CANCELLED,
      AppointmentStatus.COMPLETED,
    ]) {
      const harness = createHarness();
      harness.appointments.push({
        id: `appointment-${status}`,
        doctorId,
        date: '2030-01-07',
        startTime: '14:00:00',
        endTime: '15:00:00',
        status,
      });
      await expect(
        harness.service.createUnavailability(userId, {
          date: '2030-01-07',
          isFullDay: true,
        } as CreateUnavailabilityDto),
      ).resolves.toBeDefined();
    }
  });

  it('merges updates before validation and allows deleting past exceptions', async () => {
    const { service, unavailabilityRows } = createHarness();
    unavailabilityRows.push({
      id: unavailabilityId,
      doctorId,
      date: '2030-01-07',
      isFullDay: false,
      startTime: '14:00:00',
      endTime: '16:00:00',
      reason: null,
    } as DoctorUnavailability);
    await expect(
      service.updateUnavailability(userId, unavailabilityId, {
        isFullDay: true,
      } as UpdateUnavailabilityDto),
    ).resolves.toMatchObject({
      isFullDay: true,
      startTime: null,
      endTime: null,
    });

    const partial = createHarness();
    partial.unavailabilityRows.push({
      id: unavailabilityId,
      doctorId,
      date: '2030-01-07',
      isFullDay: false,
      startTime: '14:00:00',
      endTime: '16:00:00',
      reason: null,
    } as DoctorUnavailability);
    await expect(
      partial.service.updateUnavailability(userId, unavailabilityId, {
        reason: 'Reason updated',
      } as UpdateUnavailabilityDto),
    ).resolves.toMatchObject({
      startTime: '14:00',
      endTime: '16:00',
      reason: 'Reason updated',
    });

    const past = createHarness();
    past.unavailabilityRows.push({
      id: unavailabilityId,
      doctorId,
      date: '2029-12-31',
      isFullDay: true,
      startTime: null,
      endTime: null,
      reason: null,
    } as DoctorUnavailability);
    await expect(
      past.service.updateUnavailability(userId, unavailabilityId, {
        reason: 'updated',
      } as UpdateUnavailabilityDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      past.service.deleteUnavailability(userId, unavailabilityId),
    ).resolves.toBeUndefined();
  });

  it('filters private exceptions by a validated date range', async () => {
    const { service, unavailabilityRepository } = createHarness();
    await expect(
      service.listUnavailabilities(userId, { from: '2030-01-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listUnavailabilities(userId, {
        from: '2030-01-08',
        to: '2030-01-07',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.listUnavailabilities(userId, {
      from: '2030-01-01',
      to: '2030-01-31',
    });
    expect(unavailabilityRepository.find).toHaveBeenCalled();
  });

  it('serves a bounded public schedule without exposing exception reasons', async () => {
    const harness = createHarness();
    harness.availabilityRows.push({
      id: availabilityId,
      doctorId,
      day: DayOfWeek.MONDAY,
      startTime: '09:00:00',
      endTime: '12:00:00',
    } as DoctorAvailability);
    harness.unavailabilityRows.push({
      id: unavailabilityId,
      doctorId,
      date: '2030-01-07',
      isFullDay: false,
      startTime: '14:00:00',
      endTime: '16:00:00',
      reason: 'Secret internal reason',
    } as DoctorUnavailability);

    const response = await harness.service.getPublicAvailability(doctorId, {
      from: '2030-01-01',
      to: '2030-01-31',
    } as PublicAvailabilityQueryDto);
    expect(response).toEqual({
      weeklyAvailabilities: [
        { day: DayOfWeek.MONDAY, startTime: '09:00', endTime: '12:00' },
      ],
      unavailabilities: [
        {
          date: '2030-01-07',
          isFullDay: false,
          startTime: '14:00',
          endTime: '16:00',
        },
      ],
    });
    expect(response.unavailabilities[0]).not.toHaveProperty('reason');

    await expect(
      harness.service.getPublicAvailability(doctorId, {
        from: '2030-01-01',
        to: '2030-02-01',
      } as PublicAvailabilityQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      harness.service.getPublicAvailability(doctorId, {
        from: '2030-02-01',
        to: '2030-01-01',
      } as PublicAvailabilityQueryDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('hides public schedules for non-approved doctors and inactive accounts', async () => {
    const pending = createHarness();
    pending.doctor.status = DoctorStatus.PENDING;
    await expect(
      pending.service.getPublicAvailability(doctorId, {
        from: '2030-01-01',
        to: '2030-01-31',
      } as PublicAvailabilityQueryDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    const inactive = createHarness();
    inactive.owner.isActive = false;
    await expect(
      inactive.service.getPublicAvailability(doctorId, {
        from: '2030-01-01',
        to: '2030-01-31',
      } as PublicAvailabilityQueryDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies private mutations when the doctor is not approved or active', async () => {
    const notApproved = createHarness();
    notApproved.doctor.status = DoctorStatus.PENDING;
    await expect(
      notApproved.service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '09:00',
        endTime: '12:00',
      } as CreateAvailabilityDto),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const inactive = createHarness();
    inactive.owner.isActive = false;
    await expect(
      inactive.service.createAvailability(userId, {
        day: DayOfWeek.MONDAY,
        startTime: '09:00',
        endTime: '12:00',
      } as CreateAvailabilityDto),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
