import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, Repository } from 'typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { DoctorAvailability } from '../database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentStatus,
  DayOfWeek,
  DoctorStatus,
} from '../database/enums/index.js';
import { CreateAvailabilityDto } from './dto/create-availability.dto.js';
import { CreateUnavailabilityDto } from './dto/create-unavailability.dto.js';
import { ListUnavailabilitiesQueryDto } from './dto/list-unavailabilities-query.dto.js';
import { PublicAvailabilityQueryDto } from './dto/public-availability-query.dto.js';
import { UpdateAvailabilityDto } from './dto/update-availability.dto.js';
import { UpdateUnavailabilityDto } from './dto/update-unavailability.dto.js';
import type {
  AvailabilityResponse,
  PublicAvailabilityResponse,
  UnavailabilityResponse,
} from './types/availability.types.js';

const blockingStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.ACCEPTED,
];
const dayOrder = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];
const weekdayByUtcDay: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

interface DakarDateTime {
  date: string;
  time: string;
}

interface BlockingAppointment {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
}

interface AvailabilityRange {
  day: DayOfWeek;
  startTime: string;
  endTime: string;
}

interface UnavailabilityRange {
  date: string;
  isFullDay: boolean;
  startTime: string | null;
  endTime: string | null;
}

function postgresErrorDetails(error: unknown): {
  code?: string;
  constraint?: string;
} {
  if (!error || typeof error !== 'object') {
    return {};
  }
  if ('driverError' in error) {
    return postgresErrorDetails(error.driverError);
  }
  return {
    code:
      'code' in error && typeof error.code === 'string'
        ? error.code
        : undefined,
    constraint:
      'constraint' in error && typeof error.constraint === 'string'
        ? error.constraint
        : undefined,
  };
}

function mapAvailabilityConstraintError(error: unknown): never {
  const { code, constraint } = postgresErrorDetails(error);
  if (
    code === '23P01' &&
    (constraint === 'ex_doctor_availabilities_no_overlap' ||
      constraint === 'ex_doctor_unavailabilities_no_overlap')
  ) {
    throw new ConflictException(
      'Cette plage chevauche une disponibilité ou une indisponibilité existante.',
    );
  }
  throw error;
}

function dakarDateTime(now = new Date()): DakarDateTime {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Dakar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    time: `${value('hour')}:${value('minute')}:${value('second')}`,
  };
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  if (value.startsWith('0000-')) {
    return false;
  }
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value
  );
}

function assertCalendarDate(value: string): void {
  if (!isCalendarDate(value)) {
    throw new BadRequestException(
      'La date doit être une date réelle au format YYYY-MM-DD.',
    );
  }
}

function assertDateRange(from: string, to: string, maxDays?: number): void {
  assertCalendarDate(from);
  assertCalendarDate(to);
  const firstDay = Date.parse(`${from}T00:00:00.000Z`);
  const lastDay = Date.parse(`${to}T00:00:00.000Z`);
  if (firstDay > lastDay) {
    throw new BadRequestException(
      'La date de début doit précéder la date de fin.',
    );
  }
  if (
    maxDays !== undefined &&
    (lastDay - firstDay) / 86_400_000 + 1 > maxDays
  ) {
    throw new BadRequestException(
      `La période ne peut pas dépasser ${maxDays} jours, bornes incluses.`,
    );
  }
}

function normalizeTime(value: string): string {
  const shortTime = value.slice(0, 5);
  return `${shortTime}:00`;
}

function isFutureAppointment(
  appointment: BlockingAppointment,
  now: DakarDateTime,
): boolean {
  const date = appointment.date.slice(0, 10);
  return (
    date > now.date ||
    (date === now.date && normalizeTime(appointment.startTime) >= now.time)
  );
}

function weekdayForDate(date: string): DayOfWeek {
  const weekday = new Date(`${date.slice(0, 10)}T00:00:00.000Z`).getUTCDay();
  return weekdayByUtcDay[weekday];
}

function intervalOverlaps(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
): boolean {
  return firstStart < secondEnd && secondStart < firstEnd;
}

@Injectable()
export class AvailabilitiesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
    @InjectRepository(DoctorAvailability)
    private readonly availabilities: Repository<DoctorAvailability>,
    @InjectRepository(DoctorUnavailability)
    private readonly unavailabilities: Repository<DoctorUnavailability>,
  ) {}

  async createAvailability(
    userId: string,
    input: CreateAvailabilityDto,
  ): Promise<AvailabilityResponse> {
    this.assertTimeRange(input.startTime, input.endTime);
    return this.withDoctorMutation(userId, async (manager, doctor) => {
      const repository = manager.getRepository(DoctorAvailability);
      const availability = await repository.save(
        repository.create({
          doctorId: doctor.id,
          day: input.day,
          startTime: input.startTime,
          endTime: input.endTime,
        }),
      );
      return this.toAvailabilityResponse(availability);
    });
  }

  async listAvailabilities(userId: string): Promise<AvailabilityResponse[]> {
    const doctor = await this.requireApprovedDoctor(userId);
    const availabilities = await this.availabilities.find({
      where: { doctorId: doctor.id },
    });
    return this.sortAvailabilities(availabilities).map((availability) =>
      this.toAvailabilityResponse(availability),
    );
  }

  async updateAvailability(
    userId: string,
    availabilityId: string,
    input: UpdateAvailabilityDto,
  ): Promise<AvailabilityResponse> {
    if (Object.values(input).every((value) => value === undefined)) {
      throw new BadRequestException(
        'Au moins un champ doit être fourni pour modifier la disponibilité.',
      );
    }

    return this.withDoctorMutation(userId, async (manager, doctor) => {
      const repository = manager.getRepository(DoctorAvailability);
      const availability = await repository.findOne({
        where: { id: availabilityId, doctorId: doctor.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!availability) {
        throw new NotFoundException('Disponibilité introuvable.');
      }

      const updated: AvailabilityRange = {
        day: input.day ?? availability.day,
        startTime: input.startTime ?? availability.startTime.slice(0, 5),
        endTime: input.endTime ?? availability.endTime.slice(0, 5),
      };
      this.assertTimeRange(updated.startTime, updated.endTime);

      const current = await repository.find({ where: { doctorId: doctor.id } });
      const resultingSchedule = current
        .filter((entry) => entry.id !== availability.id)
        .map((entry) => ({
          day: entry.day,
          startTime: entry.startTime.slice(0, 5),
          endTime: entry.endTime.slice(0, 5),
        }));
      resultingSchedule.push(updated);
      await this.assertAppointmentsRemainCovered(
        manager,
        doctor.id,
        resultingSchedule,
      );

      availability.day = updated.day;
      availability.startTime = updated.startTime;
      availability.endTime = updated.endTime;
      return this.toAvailabilityResponse(await repository.save(availability));
    });
  }

  async deleteAvailability(
    userId: string,
    availabilityId: string,
  ): Promise<void> {
    await this.withDoctorMutation(userId, async (manager, doctor) => {
      const repository = manager.getRepository(DoctorAvailability);
      const availability = await repository.findOne({
        where: { id: availabilityId, doctorId: doctor.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!availability) {
        throw new NotFoundException('Disponibilité introuvable.');
      }

      const remaining = (
        await repository.find({
          where: { doctorId: doctor.id },
        })
      )
        .filter((entry) => entry.id !== availability.id)
        .map((entry) => ({
          day: entry.day,
          startTime: entry.startTime.slice(0, 5),
          endTime: entry.endTime.slice(0, 5),
        }));
      await this.assertAppointmentsRemainCovered(manager, doctor.id, remaining);
      await repository.remove(availability);
    });
  }

  async createUnavailability(
    userId: string,
    input: CreateUnavailabilityDto,
  ): Promise<UnavailabilityResponse> {
    assertCalendarDate(input.date);
    this.assertDateIsNotPast(input.date);
    const value = this.normalizeUnavailability({
      date: input.date,
      isFullDay: input.isFullDay,
      startTime: input.startTime ?? null,
      endTime: input.endTime ?? null,
      reason: input.reason ?? null,
    });

    return this.withDoctorMutation(userId, async (manager, doctor) => {
      await this.assertNoAppointmentConflict(manager, doctor.id, value);
      const repository = manager.getRepository(DoctorUnavailability);
      const unavailability = await repository.save(
        repository.create({ doctorId: doctor.id, ...value }),
      );
      return this.toUnavailabilityResponse(unavailability);
    });
  }

  async listUnavailabilities(
    userId: string,
    query: ListUnavailabilitiesQueryDto,
  ): Promise<UnavailabilityResponse[]> {
    const doctor = await this.requireApprovedDoctor(userId);
    if ((query.from && !query.to) || (!query.from && query.to)) {
      throw new BadRequestException(
        'Les paramètres from et to doivent être fournis ensemble.',
      );
    }
    if (query.from && query.to) {
      assertDateRange(query.from, query.to);
    }

    const rows = await this.unavailabilities.find({
      where:
        query.from && query.to
          ? {
              doctorId: doctor.id,
              date: Between(query.from, query.to),
            }
          : { doctorId: doctor.id },
      order: { date: 'ASC', startTime: 'ASC' },
    });
    return rows.map((row) => this.toUnavailabilityResponse(row));
  }

  async updateUnavailability(
    userId: string,
    unavailabilityId: string,
    input: UpdateUnavailabilityDto,
  ): Promise<UnavailabilityResponse> {
    if (Object.values(input).every((value) => value === undefined)) {
      throw new BadRequestException(
        'Au moins un champ doit être fourni pour modifier l’indisponibilité.',
      );
    }

    return this.withDoctorMutation(userId, async (manager, doctor) => {
      const repository = manager.getRepository(DoctorUnavailability);
      const existing = await repository.findOne({
        where: { id: unavailabilityId, doctorId: doctor.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!existing) {
        throw new NotFoundException('Indisponibilité introuvable.');
      }

      const mergedDate = input.date ?? existing.date;
      assertCalendarDate(mergedDate);
      this.assertDateIsNotPast(mergedDate);
      const value = this.normalizeUnavailability({
        date: mergedDate,
        isFullDay: input.isFullDay ?? existing.isFullDay,
        startTime:
          input.isFullDay === true && input.startTime === undefined
            ? null
            : input.startTime === undefined
              ? (existing.startTime?.slice(0, 5) ?? null)
              : input.startTime,
        endTime:
          input.isFullDay === true && input.endTime === undefined
            ? null
            : input.endTime === undefined
              ? (existing.endTime?.slice(0, 5) ?? null)
              : input.endTime,
        reason: input.reason === undefined ? existing.reason : input.reason,
      });

      await this.assertNoAppointmentConflict(manager, doctor.id, value);
      existing.date = value.date;
      existing.isFullDay = value.isFullDay;
      existing.startTime = value.startTime;
      existing.endTime = value.endTime;
      existing.reason = value.reason;
      return this.toUnavailabilityResponse(await repository.save(existing));
    });
  }

  async deleteUnavailability(
    userId: string,
    unavailabilityId: string,
  ): Promise<void> {
    await this.withDoctorMutation(userId, async (manager, doctor) => {
      const repository = manager.getRepository(DoctorUnavailability);
      const result = await repository.delete({
        id: unavailabilityId,
        doctorId: doctor.id,
      });
      if (!result.affected) {
        throw new NotFoundException('Indisponibilité introuvable.');
      }
    });
  }

  async getPublicAvailability(
    doctorId: string,
    query: PublicAvailabilityQueryDto,
  ): Promise<PublicAvailabilityResponse> {
    assertDateRange(query.from, query.to, 31);
    const doctor = await this.doctors.findOne({
      where: { id: doctorId, status: DoctorStatus.APPROVED },
      relations: { user: true },
    });
    if (!doctor?.user?.isActive) {
      throw new NotFoundException('Médecin introuvable.');
    }

    const [weekly, exceptions] = await Promise.all([
      this.availabilities.find({ where: { doctorId: doctor.id } }),
      this.unavailabilities.find({
        where: { doctorId: doctor.id, date: Between(query.from, query.to) },
        order: { date: 'ASC', startTime: 'ASC' },
      }),
    ]);

    return {
      weeklyAvailabilities: this.sortAvailabilities(weekly).map((entry) => ({
        day: entry.day,
        startTime: entry.startTime.slice(0, 5),
        endTime: entry.endTime.slice(0, 5),
      })),
      unavailabilities: exceptions.map((entry) => ({
        date: entry.date,
        isFullDay: entry.isFullDay,
        startTime: entry.startTime?.slice(0, 5) ?? null,
        endTime: entry.endTime?.slice(0, 5) ?? null,
      })),
    };
  }

  private async withDoctorMutation<T>(
    userId: string,
    operation: (
      manager: import('typeorm').EntityManager,
      doctor: Doctor,
    ) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        // Toutes les mutations et le futur flux de réservation doivent verrouiller cette ligne.
        const doctor = await manager.getRepository(Doctor).findOne({
          where: { userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!doctor || doctor.status !== DoctorStatus.APPROVED) {
          throw new ForbiddenException(
            'Un profil médecin approuvé est requis.',
          );
        }
        const user = await manager.getRepository(User).findOne({
          where: { id: doctor.userId },
        });
        if (!user?.isActive) {
          throw new ForbiddenException(
            'Le compte utilisateur doit être actif.',
          );
        }
        return operation(manager, doctor);
      });
    } catch (error) {
      mapAvailabilityConstraintError(error);
    }
  }

  private async requireApprovedDoctor(userId: string): Promise<Doctor> {
    const doctor = await this.doctors.findOne({
      where: { userId, status: DoctorStatus.APPROVED },
      relations: { user: true },
    });
    if (!doctor || !doctor.user?.isActive) {
      throw new ForbiddenException(
        'Un compte médecin actif et approuvé est requis.',
      );
    }
    return doctor;
  }

  private async assertAppointmentsRemainCovered(
    manager: import('typeorm').EntityManager,
    doctorId: string,
    schedule: AvailabilityRange[],
  ): Promise<void> {
    const now = dakarDateTime();
    const appointments = await this.findBlockingAppointments(
      manager,
      doctorId,
      now.date,
    );
    const incompatible = appointments.find((appointment) => {
      if (!isFutureAppointment(appointment, now)) {
        return false;
      }
      const weekday = weekdayForDate(appointment.date);
      return !schedule.some(
        (range) =>
          range.day === weekday &&
          normalizeTime(range.startTime) <=
            normalizeTime(appointment.startTime) &&
          normalizeTime(range.endTime) >= normalizeTime(appointment.endTime),
      );
    });
    if (incompatible) {
      throw new ConflictException(
        'La modification rendrait indisponible un rendez-vous futur en attente ou accepté.',
      );
    }
  }

  private async assertNoAppointmentConflict(
    manager: import('typeorm').EntityManager,
    doctorId: string,
    unavailable: UnavailabilityRange,
  ): Promise<void> {
    const now = dakarDateTime();
    const appointments = await this.findBlockingAppointments(
      manager,
      doctorId,
      unavailable.date,
    );
    const conflict = appointments.some((appointment) => {
      if (
        appointment.date.slice(0, 10) !== unavailable.date ||
        !isFutureAppointment(appointment, now)
      ) {
        return false;
      }
      if (unavailable.isFullDay) {
        return true;
      }
      return intervalOverlaps(
        normalizeTime(appointment.startTime),
        normalizeTime(appointment.endTime),
        normalizeTime(unavailable.startTime!),
        normalizeTime(unavailable.endTime!),
      );
    });
    if (conflict) {
      throw new ConflictException(
        'Cette indisponibilité chevauche un rendez-vous futur en attente ou accepté.',
      );
    }
  }

  private async findBlockingAppointments(
    manager: import('typeorm').EntityManager,
    doctorId: string,
    fromDate: string,
  ): Promise<BlockingAppointment[]> {
    return manager
      .getRepository(Appointment)
      .createQueryBuilder('appointment')
      .select([
        'appointment.id',
        'appointment.date',
        'appointment.startTime',
        'appointment.endTime',
      ])
      .where('appointment.doctorId = :doctorId', { doctorId })
      .andWhere('appointment.status IN (:...statuses)', {
        statuses: blockingStatuses,
      })
      .andWhere('appointment.date >= :fromDate', { fromDate })
      .getMany();
  }

  private assertDateIsNotPast(date: string): void {
    if (date < dakarDateTime().date) {
      throw new BadRequestException(
        'La création ou la modification d’une indisponibilité passée est interdite.',
      );
    }
  }

  private assertTimeRange(startTime: string, endTime: string): void {
    if (
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime) ||
      startTime >= endTime
    ) {
      throw new BadRequestException(
        'Les heures doivent être au format HH:mm et l’heure de début doit précéder l’heure de fin.',
      );
    }
  }

  private normalizeUnavailability(
    input: UnavailabilityRange & { reason: string | null },
  ): UnavailabilityRange & { reason: string | null } {
    assertCalendarDate(input.date);
    if (input.isFullDay) {
      if (input.startTime !== null || input.endTime !== null) {
        throw new BadRequestException(
          'Une indisponibilité sur une journée entière ne doit pas contenir d’heures.',
        );
      }
      return { ...input, startTime: null, endTime: null };
    }
    if (!input.startTime || !input.endTime) {
      throw new BadRequestException(
        'Une indisponibilité partielle doit contenir une heure de début et une heure de fin.',
      );
    }
    this.assertTimeRange(input.startTime, input.endTime);
    return {
      ...input,
      startTime: input.startTime,
      endTime: input.endTime,
      reason: input.reason?.trim() || null,
    };
  }

  private sortAvailabilities(
    availabilities: DoctorAvailability[],
  ): DoctorAvailability[] {
    return [...availabilities].sort(
      (left, right) =>
        dayOrder.indexOf(left.day) - dayOrder.indexOf(right.day) ||
        left.startTime.localeCompare(right.startTime),
    );
  }

  private toAvailabilityResponse(
    availability: DoctorAvailability,
  ): AvailabilityResponse {
    return {
      id: availability.id,
      day: availability.day,
      startTime: availability.startTime.slice(0, 5),
      endTime: availability.endTime.slice(0, 5),
    };
  }

  private toUnavailabilityResponse(
    unavailability: DoctorUnavailability,
  ): UnavailabilityResponse {
    return {
      id: unavailability.id,
      date: unavailability.date,
      isFullDay: unavailability.isFullDay,
      startTime: unavailability.startTime?.slice(0, 5) ?? null,
      endTime: unavailability.endTime?.slice(0, 5) ?? null,
      reason: unavailability.reason,
    };
  }
}
