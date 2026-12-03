import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  In,
  Repository,
  type EntityManager,
} from 'typeorm';
import { Appointment } from '../database/entities/appointment.entity.js';
import { DoctorAvailability } from '../database/entities/doctor-availability.entity.js';
import { DoctorUnavailability } from '../database/entities/doctor-unavailability.entity.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { Service } from '../database/entities/service.entity.js';
import { User } from '../database/entities/user.entity.js';
import {
  AppointmentStatus,
  DayOfWeek,
  DoctorStatus,
  UserRole,
} from '../database/enums/index.js';
import { AppointmentSlotsQueryDto } from './dto/appointment-slots-query.dto.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import type {
  AppointmentDetailsResponse,
  AppointmentDoctorSummary,
  AppointmentPatientSummary,
  AppointmentResponse,
  AppointmentServiceSummary,
  AppointmentSlot,
  AppointmentSlotsResponse,
  DoctorAppointmentResponse,
  PatientAppointmentResponse,
} from './types/appointment.types.js';

const blockingStatuses = [
  AppointmentStatus.PENDING,
  AppointmentStatus.ACCEPTED,
];
const slotStepMinutes = 30;
const weekdayByUtcDay: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];
const weekdayOrder: DayOfWeek[] = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

interface DakarDateTime {
  date: string;
  time: string;
}

interface AppointmentInterval {
  date: string;
  startTime: string;
  endTime: string;
}

interface SlotInputs {
  date: string;
  duration: number;
  availabilities: DoctorAvailability[];
  unavailabilities: DoctorUnavailability[];
  appointments: AppointmentInterval[];
  now: DakarDateTime;
}

type DoctorAction = 'accept' | 'reject' | 'complete';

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

function normalizeTime(value: string): string {
  return `${value.slice(0, 5)}:00`;
}

function minutesOfDay(value: string): number {
  const [hours, minutes] = value.slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(remainingMinutes).padStart(2, '0')}`;
}

function weekdayForDate(date: string): DayOfWeek {
  const day = new Date(`${date}T00:00:00.000Z`).getUTCDay();
  return weekdayByUtcDay[day];
}

function overlaps(
  firstStart: number,
  firstEnd: number,
  secondStart: number,
  secondEnd: number,
): boolean {
  return firstStart < secondEnd && secondStart < firstEnd;
}

function isSlotInFuture(date: string, startTime: string, now: DakarDateTime) {
  return (
    date > now.date ||
    (date === now.date && normalizeTime(startTime) > now.time)
  );
}

function generateSlotsForDate(input: SlotInputs): AppointmentSlot[] {
  const day = weekdayForDate(input.date);
  const intervals = input.appointments
    .filter((appointment) => appointment.date === input.date)
    .map((appointment) => ({
      start: minutesOfDay(appointment.startTime),
      end: minutesOfDay(appointment.endTime),
    }));
  const exceptions = input.unavailabilities.filter(
    (unavailability) => unavailability.date === input.date,
  );
  const slots: AppointmentSlot[] = [];

  for (const availability of input.availabilities) {
    if (availability.day !== day) continue;

    const rangeStart = minutesOfDay(availability.startTime);
    const rangeEnd = minutesOfDay(availability.endTime);
    const firstCandidate =
      Math.ceil(rangeStart / slotStepMinutes) * slotStepMinutes;

    for (
      let start = firstCandidate;
      start + input.duration <= rangeEnd;
      start += slotStepMinutes
    ) {
      const end = start + input.duration;
      const startTime = formatTime(start);
      if (!isSlotInFuture(input.date, startTime, input.now)) continue;

      const conflictsWithException = exceptions.some((unavailability) => {
        if (unavailability.isFullDay) return true;
        if (!unavailability.startTime || !unavailability.endTime) return false;
        return overlaps(
          start,
          end,
          minutesOfDay(unavailability.startTime),
          minutesOfDay(unavailability.endTime),
        );
      });
      if (conflictsWithException) continue;

      const conflictsWithAppointment = intervals.some((interval) =>
        overlaps(start, end, interval.start, interval.end),
      );
      if (conflictsWithAppointment) continue;

      slots.push({
        date: input.date,
        startTime,
        endTime: formatTime(end),
      });
    }
  }

  return slots;
}

function postgresErrorDetails(error: unknown): {
  code?: string;
  constraint?: string;
} {
  if (!error || typeof error !== 'object') return {};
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

function mapAppointmentConstraintError(error: unknown): never {
  const { code, constraint } = postgresErrorDetails(error);
  if (code === '23P01' && constraint === 'ex_appointments_doctor_no_overlap') {
    throw new ConflictException(
      'Ce créneau vient d’être réservé. Veuillez en choisir un autre.',
    );
  }
  throw error;
}

function toResponse(appointment: Appointment): AppointmentResponse {
  return {
    id: appointment.id,
    patientId: appointment.patientId,
    doctorId: appointment.doctorId,
    serviceId: appointment.serviceId,
    date: appointment.date,
    startTime: appointment.startTime.slice(0, 5),
    endTime: appointment.endTime.slice(0, 5),
    priceAtBooking: appointment.priceAtBooking,
    reason: appointment.reason,
    status: appointment.status,
    createdAt: appointment.createdAt.toISOString(),
    updatedAt: appointment.updatedAt.toISOString(),
  };
}

function toServiceSummary(
  service: Service | undefined,
): AppointmentServiceSummary | null {
  if (!service) return null;
  return {
    id: service.id,
    name: service.name,
    duration: service.duration,
    price: service.price,
  };
}

function toPatientSummary(
  patient: User | undefined,
): AppointmentPatientSummary | null {
  if (!patient) return null;
  return {
    id: patient.id,
    firstName: patient.firstName,
    lastName: patient.lastName,
    phone: patient.phone,
  };
}

function toDoctorSummary(
  doctor: Doctor | undefined,
): AppointmentDoctorSummary | null {
  if (!doctor?.user) return null;
  return {
    id: doctor.id,
    firstName: doctor.user.firstName,
    lastName: doctor.user.lastName,
    specialty: doctor.specialty,
    city: doctor.city,
    address: doctor.address,
  };
}

function toDoctorAppointmentResponse(
  appointment: Appointment,
): DoctorAppointmentResponse {
  return {
    ...toResponse(appointment),
    patient: toPatientSummary(appointment.patient),
    service: toServiceSummary(appointment.service),
  };
}

function toPatientAppointmentResponse(
  appointment: Appointment,
): PatientAppointmentResponse {
  return {
    ...toResponse(appointment),
    doctor: toDoctorSummary(appointment.doctor),
    service: toServiceSummary(appointment.service),
  };
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Appointment)
    private readonly appointments: Repository<Appointment>,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
    @InjectRepository(DoctorAvailability)
    private readonly availabilities: Repository<DoctorAvailability>,
    @InjectRepository(DoctorUnavailability)
    private readonly unavailabilities: Repository<DoctorUnavailability>,
    @InjectRepository(Service)
    private readonly services: Repository<Service>,
  ) {}

  async getAvailableSlots(
    doctorId: string,
    query: AppointmentSlotsQueryDto,
  ): Promise<AppointmentSlotsResponse> {
    const doctor = await this.doctors.findOne({
      where: { id: doctorId, status: DoctorStatus.APPROVED },
      relations: { user: true },
    });
    if (!doctor || !doctor.user?.isActive) {
      throw new NotFoundException('Médecin introuvable.');
    }

    const service = await this.services.findOne({
      where: { id: query.serviceId, doctorId: doctor.id },
    });
    if (!service) {
      throw new NotFoundException('Service introuvable pour ce médecin.');
    }

    const [availabilities, unavailabilities, appointments] = await Promise.all([
      this.availabilities.find({ where: { doctorId: doctor.id } }),
      this.unavailabilities.find({
        where: { doctorId: doctor.id, date: Between(query.from, query.to) },
        order: { date: 'ASC', startTime: 'ASC' },
      }),
      this.findBlockingAppointments(
        this.appointments,
        doctor.id,
        query.from,
        query.to,
      ),
    ]);

    const now = dakarDateTime();
    const slots: AppointmentSlot[] = [];
    for (const date of datesInRange(query.from, query.to)) {
      slots.push(
        ...generateSlotsForDate({
          date,
          duration: service.duration,
          availabilities,
          unavailabilities,
          appointments,
          now,
        }),
      );
    }
    slots.sort(
      (first, second) =>
        first.date.localeCompare(second.date) ||
        first.startTime.localeCompare(second.startTime),
    );

    return {
      doctorId: doctor.id,
      serviceId: service.id,
      duration: service.duration,
      price: service.price,
      weeklyAvailabilities: availabilities
        .sort(
          (first, second) =>
            weekdayOrder.indexOf(first.day) -
              weekdayOrder.indexOf(second.day) ||
            first.startTime.localeCompare(second.startTime),
        )
        .map((availability) => ({
          day: availability.day,
          startTime: availability.startTime.slice(0, 5),
          endTime: availability.endTime.slice(0, 5),
        })),
      unavailabilities: unavailabilities.map((unavailability) => ({
        date: unavailability.date,
        isFullDay: unavailability.isFullDay,
        startTime: unavailability.startTime?.slice(0, 5) ?? null,
        endTime: unavailability.endTime?.slice(0, 5) ?? null,
      })),
      slots,
    };
  }

  async create(
    patientId: string,
    input: CreateAppointmentDto,
  ): Promise<AppointmentResponse> {
    if (minutesOfDay(input.startTime) % slotStepMinutes !== 0) {
      throw new BadRequestException(
        'L’heure de début doit correspondre à un créneau de 30 minutes.',
      );
    }

    const serviceReference = await this.services.findOne({
      where: { id: input.serviceId },
    });
    if (!serviceReference) {
      throw new NotFoundException('Service introuvable.');
    }

    try {
      const appointment = await this.dataSource.transaction(async (manager) => {
        const user = await manager.getRepository(User).findOne({
          where: { id: patientId },
          lock: { mode: 'pessimistic_read' },
        });
        if (!user || user.role !== UserRole.PATIENT || !user.isActive) {
          throw new ForbiddenException('Un compte patient actif est requis.');
        }

        const doctor = await manager.getRepository(Doctor).findOne({
          where: { id: serviceReference.doctorId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!doctor || doctor.status !== DoctorStatus.APPROVED) {
          throw new NotFoundException('Service introuvable.');
        }

        const doctorUser = await manager.getRepository(User).findOne({
          where: { id: doctor.userId },
          lock: { mode: 'pessimistic_read' },
        });
        if (!doctorUser?.isActive) {
          throw new NotFoundException('Service introuvable.');
        }

        const service = await manager.getRepository(Service).findOne({
          where: { id: input.serviceId, doctorId: doctor.id },
          lock: { mode: 'pessimistic_read' },
        });
        if (!service) {
          throw new NotFoundException('Service introuvable.');
        }

        const now = dakarDateTime();
        if (
          input.date < now.date ||
          (input.date === now.date &&
            normalizeTime(input.startTime) <= now.time)
        ) {
          throw new BadRequestException(
            'La date et l’heure du rendez-vous doivent être dans le futur.',
          );
        }

        const [availabilities, unavailabilities, appointments] =
          await Promise.all([
            manager.getRepository(DoctorAvailability).find({
              where: { doctorId: doctor.id },
            }),
            manager.getRepository(DoctorUnavailability).find({
              where: { doctorId: doctor.id, date: input.date },
            }),
            this.findBlockingAppointments(
              manager.getRepository(Appointment),
              doctor.id,
              input.date,
              input.date,
            ),
          ]);
        const slot = generateSlotsForDate({
          date: input.date,
          duration: service.duration,
          availabilities,
          unavailabilities,
          appointments,
          now,
        }).find((candidate) => candidate.startTime === input.startTime);
        if (!slot) {
          throw new ConflictException(
            'Le créneau demandé n’est plus disponible.',
          );
        }

        const repository = manager.getRepository(Appointment);
        const created = repository.create({
          patientId: user.id,
          doctorId: doctor.id,
          serviceId: service.id,
          date: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
          priceAtBooking: service.price,
          reason: input.reason,
          status: AppointmentStatus.PENDING,
        });
        return repository.save(created);
      });
      return toResponse(appointment);
    } catch (error) {
      mapAppointmentConstraintError(error);
    }
  }

  async listForPatient(patientId: string): Promise<PatientAppointmentResponse[]> {
    const appointments = await this.appointments.find({
      where: { patientId },
      relations: { doctor: { user: true }, service: true },
      select: {
        id: true,
        patientId: true,
        doctorId: true,
        serviceId: true,
        date: true,
        startTime: true,
        endTime: true,
        priceAtBooking: true,
        reason: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        doctor: {
          id: true,
          specialty: true,
          city: true,
          address: true,
          user: { id: true, firstName: true, lastName: true },
        },
        service: { id: true, name: true, duration: true, price: true },
      },
      order: { date: 'ASC', startTime: 'ASC', createdAt: 'ASC' },
    });
    return appointments.map(toPatientAppointmentResponse);
  }

  async listForDoctor(userId: string): Promise<DoctorAppointmentResponse[]> {
    const doctor = await this.requireApprovedDoctor(userId);
    const appointments = await this.appointments.find({
      where: { doctorId: doctor.id },
      relations: { patient: true, service: true },
      select: {
        id: true,
        patientId: true,
        doctorId: true,
        serviceId: true,
        date: true,
        startTime: true,
        endTime: true,
        priceAtBooking: true,
        reason: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        patient: { id: true, firstName: true, lastName: true, phone: true },
        service: { id: true, name: true, duration: true, price: true },
      },
      order: { date: 'ASC', startTime: 'ASC', createdAt: 'ASC' },
    });
    return appointments.map(toDoctorAppointmentResponse);
  }

  async getOne(
    user: { id: string; role: UserRole },
    appointmentId: string,
  ): Promise<AppointmentDetailsResponse> {
    const appointment = await this.appointments.findOne({
      where: { id: appointmentId },
    });
    if (!appointment) {
      throw new NotFoundException('Rendez-vous introuvable.');
    }
    if (user.role === UserRole.PATIENT && appointment.patientId === user.id) {
      const details = await this.appointments.findOne({
        where: { id: appointmentId },
        relations: { doctor: { user: true }, service: true },
        select: {
          id: true,
          patientId: true,
          doctorId: true,
          serviceId: true,
          date: true,
          startTime: true,
          endTime: true,
          priceAtBooking: true,
          reason: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          doctor: {
            id: true,
            specialty: true,
            city: true,
            address: true,
            user: { id: true, firstName: true, lastName: true },
          },
          service: { id: true, name: true, duration: true, price: true },
        },
      });
      if (!details) throw new NotFoundException('Rendez-vous introuvable.');
      return {
        ...toResponse(details),
        doctor: toDoctorSummary(details.doctor),
        service: toServiceSummary(details.service),
      };
    }
    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.doctors.findOne({
        where: { userId: user.id },
        relations: { user: true },
      });
      if (
        doctor?.id === appointment.doctorId &&
        doctor.status === DoctorStatus.APPROVED &&
        doctor.user?.isActive
      ) {
        const details = await this.appointments.findOne({
          where: { id: appointmentId },
          relations: { patient: true, service: true },
          select: {
            id: true,
            patientId: true,
            doctorId: true,
            serviceId: true,
            date: true,
            startTime: true,
            endTime: true,
            priceAtBooking: true,
            reason: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            patient: { id: true, firstName: true, lastName: true, phone: true },
            service: { id: true, name: true, duration: true, price: true },
          },
        });
        if (!details) throw new NotFoundException('Rendez-vous introuvable.');
        return toDoctorAppointmentResponse(details);
      }
    }
    throw new NotFoundException('Rendez-vous introuvable.');
  }

  async cancel(
    user: { id: string; role: UserRole },
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    if (user.role === UserRole.DOCTOR) {
      return this.cancelByDoctor(user.id, appointmentId);
    }
    if (user.role === UserRole.PATIENT) {
      return this.cancelByPatient(user.id, appointmentId);
    }
    throw new NotFoundException('Rendez-vous introuvable.');
  }

  async transitionByDoctor(
    userId: string,
    appointmentId: string,
    action: DoctorAction,
  ): Promise<AppointmentResponse> {
    return this.withLockedAppointment(
      userId,
      appointmentId,
      async (manager, appointment) => {
        if (
          action === 'accept' &&
          appointment.status === AppointmentStatus.PENDING
        ) {
          appointment.status = AppointmentStatus.ACCEPTED;
        } else if (
          action === 'reject' &&
          appointment.status === AppointmentStatus.PENDING
        ) {
          appointment.status = AppointmentStatus.REJECTED;
        } else if (
          action === 'complete' &&
          appointment.status === AppointmentStatus.ACCEPTED
        ) {
          if (!hasEnded(appointment.date, appointment.endTime)) {
            throw new ConflictException(
              'Le rendez-vous ne peut être terminé qu’après son heure de fin.',
            );
          }
          appointment.status = AppointmentStatus.COMPLETED;
        } else {
          throw new ConflictException(
            'Cette transition de statut n’est pas autorisée.',
          );
        }

        return toResponse(
          await manager.getRepository(Appointment).save(appointment),
        );
      },
    );
  }

  private async cancelByDoctor(
    userId: string,
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    return this.withLockedAppointment(
      userId,
      appointmentId,
      async (manager, appointment) => {
        if (
          appointment.status !== AppointmentStatus.PENDING &&
          appointment.status !== AppointmentStatus.ACCEPTED
        ) {
          throw new ConflictException(
            'Seul un rendez-vous en attente ou accepté peut être annulé.',
          );
        }
        appointment.status = AppointmentStatus.CANCELLED;
        return toResponse(
          await manager.getRepository(Appointment).save(appointment),
        );
      },
    );
  }

  private async cancelByPatient(
    patientId: string,
    appointmentId: string,
  ): Promise<AppointmentResponse> {
    const reference = await this.appointments.findOne({
      where: { id: appointmentId },
      select: { id: true, doctorId: true },
    });
    if (!reference) {
      throw new NotFoundException('Rendez-vous introuvable.');
    }

    return this.dataSource.transaction(async (manager) => {
      const doctor = await manager.getRepository(Doctor).findOne({
        where: { id: reference.doctorId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!doctor) {
        throw new NotFoundException('Rendez-vous introuvable.');
      }
      const patient = await manager.getRepository(User).findOne({
        where: { id: patientId },
        lock: { mode: 'pessimistic_read' },
      });
      if (!patient || patient.role !== UserRole.PATIENT || !patient.isActive) {
        throw new ForbiddenException('Un compte patient actif est requis.');
      }
      const appointment = await manager.getRepository(Appointment).findOne({
        where: { id: appointmentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!appointment || appointment.patientId !== patientId) {
        throw new NotFoundException('Rendez-vous introuvable.');
      }

      if (appointment.status === AppointmentStatus.PENDING) {
        appointment.status = AppointmentStatus.CANCELLED;
      } else if (appointment.status === AppointmentStatus.ACCEPTED) {
        const startsAt = dakarTimestamp(
          appointment.date,
          appointment.startTime,
        );
        const current = dakarDateTime();
        const now = dakarTimestamp(current.date, current.time);
        if (startsAt - now < 24 * 60 * 60 * 1000) {
          throw new ConflictException(
            'Un rendez-vous accepté ne peut être annulé moins de 24 heures avant son début.',
          );
        }
        appointment.status = AppointmentStatus.CANCELLED;
      } else {
        throw new ConflictException('Ce rendez-vous ne peut plus être annulé.');
      }

      return toResponse(
        await manager.getRepository(Appointment).save(appointment),
      );
    });
  }

  private async withLockedAppointment(
    userId: string,
    appointmentId: string,
    operation: (
      manager: EntityManager,
      appointment: Appointment,
    ) => Promise<AppointmentResponse>,
  ): Promise<AppointmentResponse> {
    const reference = await this.appointments.findOne({
      where: { id: appointmentId },
      select: { id: true, doctorId: true },
    });
    if (!reference) {
      throw new NotFoundException('Rendez-vous introuvable.');
    }

    return this.dataSource.transaction(async (manager) => {
      const doctor = await manager.getRepository(Doctor).findOne({
        where: { id: reference.doctorId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!doctor) {
        throw new NotFoundException('Rendez-vous introuvable.');
      }
      if (doctor.userId !== userId) {
        throw new NotFoundException('Rendez-vous introuvable.');
      }
      await this.assertDoctorIsActive(manager, doctor);
      const appointment = await manager.getRepository(Appointment).findOne({
        where: { id: appointmentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!appointment || appointment.doctorId !== doctor.id) {
        throw new NotFoundException('Rendez-vous introuvable.');
      }
      return operation(manager, appointment);
    });
  }

  private async assertDoctorIsActive(
    manager: EntityManager,
    doctor: Doctor,
  ): Promise<void> {
    if (doctor.status !== DoctorStatus.APPROVED) {
      throw new ForbiddenException('Un profil médecin approuvé est requis.');
    }
    const user = await manager.getRepository(User).findOne({
      where: { id: doctor.userId },
      lock: { mode: 'pessimistic_read' },
    });
    if (!user?.isActive) {
      throw new ForbiddenException('Le compte utilisateur doit être actif.');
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

  private async findBlockingAppointments(
    repository: Repository<Appointment>,
    doctorId: string,
    from: string,
    to: string,
  ): Promise<AppointmentInterval[]> {
    return repository.find({
      where: {
        doctorId,
        date: Between(from, to),
        status: In(blockingStatuses),
      },
      select: {
        id: true,
        date: true,
        startTime: true,
        endTime: true,
      },
    });
  }
}

function datesInRange(from: string, to: string): string[] {
  const first = Date.parse(`${from}T00:00:00.000Z`);
  const last = Date.parse(`${to}T00:00:00.000Z`);
  const dates: string[] = [];
  for (let timestamp = first; timestamp <= last; timestamp += 86_400_000) {
    dates.push(new Date(timestamp).toISOString().slice(0, 10));
  }
  return dates;
}

function dakarTimestamp(date: string, time: string): number {
  return Date.parse(`${date}T${time.slice(0, 8)}Z`);
}

function hasEnded(date: string, endTime: string): boolean {
  return dakarTimestamp(date, endTime) < Date.now();
}
