import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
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
import { AppointmentsService } from './appointments.service.js';

const ids = {
  patient: '66a7be31-a809-4b6c-9e03-3baab12a0001',
  doctorUser: '66a7be31-a809-4b6c-9e03-3baab12a0002',
  doctor: '66a7be31-a809-4b6c-9e03-3baab12a0003',
  otherDoctor: '66a7be31-a809-4b6c-9e03-3baab12a0004',
  service: '66a7be31-a809-4b6c-9e03-3baab12a0005',
  appointment: '66a7be31-a809-4b6c-9e03-3baab12a0006',
};
const monday = '2030-01-07';

function createHarness() {
  const patient = {
    id: ids.patient,
    firstName: 'Awa',
    lastName: 'Ndiaye',
    phone: '+221770000001',
    password: 'sensitive-hash-fixture',
    role: UserRole.PATIENT,
    isActive: true,
  } as User;
  const doctorUser = {
    id: ids.doctorUser,
    firstName: 'Moussa',
    lastName: 'Diop',
    role: UserRole.DOCTOR,
    isActive: true,
  } as User;
  const doctor = {
    id: ids.doctor,
    userId: ids.doctorUser,
    status: DoctorStatus.APPROVED,
    specialty: 'Cardiologie',
    city: 'Dakar',
    address: 'Plateau',
    user: doctorUser,
  } as Doctor;
  const otherDoctor = {
    ...doctor,
    id: ids.otherDoctor,
  } as Doctor;
  const service = {
    id: ids.service,
    doctorId: ids.doctor,
    name: 'Consultation cardiologique',
    duration: 30,
    price: 5000,
  } as Service;
  const availabilities = [
    {
      id: 'availability-1',
      doctorId: ids.doctor,
      day: DayOfWeek.MONDAY,
      startTime: '09:00:00',
      endTime: '12:00:00',
    } as DoctorAvailability,
  ];
  const unavailabilities: DoctorUnavailability[] = [];
  const appointments: Appointment[] = [];

  const userRepository = {
    findOne: vi.fn(({ where }: { where: { id: string } }) =>
      Promise.resolve(
        [patient, doctorUser].find((user) => user.id === where.id) ?? null,
      ),
    ),
  };
  const doctorRepository = {
    findOne: vi.fn(
      ({
        where,
      }: {
        where: { id?: string; userId?: string; status?: DoctorStatus };
      }) => {
        const found = where.id
          ? ([doctor, otherDoctor].find((entry) => entry.id === where.id) ??
            null)
          : ([doctor, otherDoctor].find(
              (entry) => entry.userId === where.userId,
            ) ?? null);
        return Promise.resolve(
          found && where.status && found.status !== where.status ? null : found,
        );
      },
    ),
  };
  const serviceRepository = {
    findOne: vi.fn(
      ({ where }: { where: { id: string; doctorId?: string } }) => {
        if (where.id !== service.id) return Promise.resolve(null);
        if (where.doctorId && where.doctorId !== service.doctorId) {
          return Promise.resolve(null);
        }
        return Promise.resolve(service);
      },
    ),
  };
  const availabilityRepository = {
    find: vi.fn(() => Promise.resolve(availabilities)),
  };
  const unavailabilityRepository = {
    find: vi.fn(({ where }: { where?: { date?: unknown } } = {}) =>
      Promise.resolve(
        typeof where?.date === 'string'
          ? unavailabilities.filter((entry) => entry.date === where.date)
          : unavailabilities,
      ),
    ),
  };
  const appointmentRepository = {
    find: vi.fn(
      ({
        where,
      }: {
        where?: {
          patientId?: string;
          doctorId?: string;
          status?: unknown;
        };
      } = {}) =>
        Promise.resolve(
          appointments.filter((appointment) => {
            if (where?.patientId && appointment.patientId !== where.patientId) {
              return false;
            }
            if (where?.doctorId && appointment.doctorId !== where.doctorId) {
              return false;
            }
            return (
              !where?.status ||
              appointment.status === AppointmentStatus.PENDING ||
              appointment.status === AppointmentStatus.ACCEPTED
            );
          }),
        ),
    ),
    findOne: vi.fn(({ where }: { where: { id: string } }) =>
      Promise.resolve(
        appointments.find((appointment) => appointment.id === where.id) ?? null,
      ),
    ),
    create: vi.fn((input: Partial<Appointment>) => input as Appointment),
    save: vi.fn(async (appointment: Appointment) => {
      const saved = {
        ...appointment,
        id: appointment.id ?? ids.appointment,
        createdAt:
          appointment.createdAt ?? new Date('2030-01-01T00:00:00.000Z'),
        updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      } as Appointment;
      const existingIndex = appointments.findIndex(
        (entry) => entry.id === saved.id,
      );
      if (existingIndex < 0) appointments.push(saved);
      else appointments[existingIndex] = saved;
      return saved;
    }),
  };
  const repositories = new Map<Function, unknown>();
  repositories.set(User, userRepository);
  repositories.set(Doctor, doctorRepository);
  repositories.set(Service, serviceRepository);
  repositories.set(DoctorAvailability, availabilityRepository);
  repositories.set(DoctorUnavailability, unavailabilityRepository);
  repositories.set(Appointment, appointmentRepository);
  const manager = {
    getRepository: (entity: Function) => repositories.get(entity),
  };
  const dataSource = {
    transaction: vi.fn(
      async <T>(callback: (transactionManager: typeof manager) => Promise<T>) =>
        callback(manager),
    ),
  };

  return {
    service: new AppointmentsService(
      dataSource as never,
      appointmentRepository as never,
      doctorRepository as never,
      availabilityRepository as never,
      unavailabilityRepository as never,
      serviceRepository as never,
    ),
    patient,
    doctor,
    doctorUser,
    serviceRow: service,
    availabilityRows: availabilities,
    unavailabilityRows: unavailabilities,
    appointmentRows: appointments,
    appointmentRepository,
    doctorRepository,
    serviceRepository,
    dataSource,
  };
}

describe('AppointmentsService', () => {
  it('generates 30-minute starts using the service duration and weekly range', async () => {
    const harness = createHarness();
    harness.serviceRow.duration = 45;

    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: monday,
    } as AppointmentSlotsQueryDto);

    expect(result.slots).toEqual([
      { date: monday, startTime: '09:00', endTime: '09:45' },
      { date: monday, startTime: '09:30', endTime: '10:15' },
      { date: monday, startTime: '10:00', endTime: '10:45' },
      { date: monday, startTime: '10:30', endTime: '11:15' },
      { date: monday, startTime: '11:00', endTime: '11:45' },
    ]);
  });

  it('returns slots chronologically when availability rows are unordered', async () => {
    const harness = createHarness();
    const tuesday = '2030-01-08';
    harness.availabilityRows.splice(
      0,
      harness.availabilityRows.length,
      {
        id: 'tuesday-afternoon',
        doctorId: ids.doctor,
        day: DayOfWeek.TUESDAY,
        startTime: '14:00:00',
        endTime: '14:30:00',
      } as DoctorAvailability,
      {
        id: 'monday-afternoon',
        doctorId: ids.doctor,
        day: DayOfWeek.MONDAY,
        startTime: '14:00:00',
        endTime: '14:30:00',
      } as DoctorAvailability,
      {
        id: 'tuesday-morning',
        doctorId: ids.doctor,
        day: DayOfWeek.TUESDAY,
        startTime: '09:00:00',
        endTime: '09:30:00',
      } as DoctorAvailability,
      {
        id: 'monday-morning',
        doctorId: ids.doctor,
        day: DayOfWeek.MONDAY,
        startTime: '09:00:00',
        endTime: '09:30:00',
      } as DoctorAvailability,
    );

    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: tuesday,
    } as AppointmentSlotsQueryDto);

    expect(result.slots).toEqual([
      { date: monday, startTime: '09:00', endTime: '09:30' },
      { date: monday, startTime: '14:00', endTime: '14:30' },
      { date: tuesday, startTime: '09:00', endTime: '09:30' },
      { date: tuesday, startTime: '14:00', endTime: '14:30' },
    ]);
  });

  it('uses the service duration for longer services without extending past closing', async () => {
    const harness = createHarness();
    harness.serviceRow.duration = 60;
    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: monday,
    } as AppointmentSlotsQueryDto);

    expect(result.slots.map((slot) => slot.endTime)).toEqual([
      '10:00',
      '10:30',
      '11:00',
      '11:30',
      '12:00',
    ]);
  });

  it('excludes unavailable and blocking intervals, but ignores released statuses', async () => {
    const harness = createHarness();
    harness.unavailabilityRows.push({
      doctorId: ids.doctor,
      date: monday,
      isFullDay: false,
      startTime: '09:30:00',
      endTime: '10:00:00',
    } as DoctorUnavailability);
    harness.appointmentRows.push(
      {
        id: 'pending',
        doctorId: ids.doctor,
        date: monday,
        startTime: '10:00:00',
        endTime: '10:30:00',
        status: AppointmentStatus.PENDING,
      } as Appointment,
      {
        id: 'rejected',
        doctorId: ids.doctor,
        date: monday,
        startTime: '11:00:00',
        endTime: '11:30:00',
        status: AppointmentStatus.REJECTED,
      } as Appointment,
    );

    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: monday,
    } as AppointmentSlotsQueryDto);

    expect(result.slots.map((slot) => slot.startTime)).toEqual([
      '09:00',
      '10:30',
      '11:00',
      '11:30',
    ]);
  });

  it('excludes full-day absences and slots that do not fit the schedule', async () => {
    const harness = createHarness();
    harness.availabilityRows[0].endTime = '09:45:00';
    harness.serviceRow.duration = 45;
    const availableBeforeException = await harness.service.getAvailableSlots(
      ids.doctor,
      {
        serviceId: ids.service,
        from: monday,
        to: monday,
      } as AppointmentSlotsQueryDto,
    );
    expect(availableBeforeException.slots).toEqual([
      { date: monday, startTime: '09:00', endTime: '09:45' },
    ]);

    harness.unavailabilityRows.push({
      doctorId: ids.doctor,
      date: monday,
      isFullDay: true,
      startTime: null,
      endTime: null,
    } as DoctorUnavailability);

    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: monday,
    } as AppointmentSlotsQueryDto);

    expect(result.slots).toEqual([]);
  });

  it('omits past slots and hides doctors who are inactive or not approved', async () => {
    const past = createHarness();
    const pastSlots = await past.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: '2020-01-06',
      to: '2020-01-06',
    } as AppointmentSlotsQueryDto);
    expect(pastSlots.slots).toEqual([]);

    const inactive = createHarness();
    inactive.doctorUser.isActive = false;
    await expect(
      inactive.service.getAvailableSlots(ids.doctor, {
        serviceId: ids.service,
        from: monday,
        to: monday,
      } as AppointmentSlotsQueryDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    const unapproved = createHarness();
    unapproved.doctor.status = DoctorStatus.PENDING;
    await expect(
      unapproved.service.getAvailableSlots(ids.doctor, {
        serviceId: ids.service,
        from: monday,
        to: monday,
      } as AppointmentSlotsQueryDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('omits starts already passed on the current Dakar date', async () => {
    const harness = createHarness();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-07T09:30:00.000Z'));
    try {
      const result = await harness.service.getAvailableSlots(ids.doctor, {
        serviceId: ids.service,
        from: monday,
        to: monday,
      } as AppointmentSlotsQueryDto);
      expect(result.slots[0].startTime).toBe('10:00');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    AppointmentStatus.REJECTED,
    AppointmentStatus.CANCELLED,
    AppointmentStatus.COMPLETED,
  ])('does not block a slot for status %s', async (status) => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: `non-blocking-${status}`,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status,
    } as Appointment);

    const result = await harness.service.getAvailableSlots(ids.doctor, {
      serviceId: ids.service,
      from: monday,
      to: monday,
    } as AppointmentSlotsQueryDto);
    expect(result.slots[0]).toMatchObject({ startTime: '09:00' });
  });

  it('hides a service that belongs to a different doctor', async () => {
    const harness = createHarness();
    harness.serviceRow.doctorId = ids.otherDoctor;

    await expect(
      harness.service.getAvailableSlots(ids.doctor, {
        serviceId: ids.service,
        from: monday,
        to: monday,
      } as AppointmentSlotsQueryDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a pending appointment using the current service duration and price', async () => {
    const harness = createHarness();
    harness.serviceRow.duration = 45;
    const result = await harness.service.create(ids.patient, {
      serviceId: ids.service,
      date: monday,
      startTime: '09:30',
      reason: 'Consultation',
    } as CreateAppointmentDto);

    expect(result).toMatchObject({
      patientId: ids.patient,
      doctorId: ids.doctor,
      serviceId: ids.service,
      date: monday,
      startTime: '09:30',
      endTime: '10:15',
      priceAtBooking: 5000,
      status: AppointmentStatus.PENDING,
      reason: 'Consultation',
    });
    harness.serviceRow.price = 9000;
    harness.serviceRow.duration = 60;
    expect(harness.appointmentRows[0]).toMatchObject({
      endTime: '10:15',
      priceAtBooking: 5000,
    });
    expect(harness.dataSource.transaction).toHaveBeenCalledOnce();
    expect(harness.doctorRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ids.doctor },
        lock: { mode: 'pessimistic_write' },
      }),
    );
    expect(harness.serviceRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ids.service, doctorId: ids.doctor },
        lock: { mode: 'pessimistic_read' },
      }),
    );
  });

  it('maps the PostgreSQL appointment exclusion violation to a conflict', async () => {
    const harness = createHarness();
    harness.dataSource.transaction.mockRejectedValueOnce({
      driverError: {
        code: '23P01',
        constraint: 'ex_appointments_doctor_no_overlap',
      },
    });

    await expect(
      harness.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects past appointments and starts outside the 30-minute grid', async () => {
    const harness = createHarness();
    await expect(
      harness.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:15',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      harness.service.create(ids.patient, {
        serviceId: ids.service,
        date: '2020-01-06',
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requires an active patient and an approved doctor when booking', async () => {
    const inactivePatient = createHarness();
    inactivePatient.patient.isActive = false;
    await expect(
      inactivePatient.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const unapprovedDoctor = createHarness();
    unapprovedDoctor.doctor.status = DoctorStatus.REJECTED;
    await expect(
      unapprovedDoctor.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects bookings that overlap an absence or reference an unknown service', async () => {
    const absent = createHarness();
    absent.unavailabilityRows.push({
      doctorId: ids.doctor,
      date: monday,
      isFullDay: false,
      startTime: '09:00:00',
      endTime: '09:30:00',
    } as DoctorUnavailability);
    await expect(
      absent.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(ConflictException);

    const unknownService = createHarness();
    await expect(
      unknownService.service.create(ids.otherDoctor, {
        serviceId: ids.otherDoctor,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lists only the authenticated patient appointments', async () => {
    const harness = createHarness();
    harness.appointmentRows.push(
      {
        id: 'patient-appointment',
        patientId: ids.patient,
        doctorId: ids.doctor,
        date: monday,
        startTime: '09:00:00',
        endTime: '09:30:00',
        priceAtBooking: 5000,
        reason: 'Consultation',
        status: AppointmentStatus.PENDING,
        createdAt: new Date('2030-01-01T00:00:00.000Z'),
        updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      } as Appointment,
      {
        id: 'other-patient-appointment',
        patientId: ids.otherDoctor,
        doctorId: ids.doctor,
        date: monday,
        startTime: '10:00:00',
        endTime: '10:30:00',
        priceAtBooking: 5000,
        reason: 'Autre consultation',
        status: AppointmentStatus.REJECTED,
        createdAt: new Date('2030-01-01T00:00:00.000Z'),
        updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      } as Appointment,
    );

    const result = await harness.service.listForPatient(ids.patient);

    expect(result).toHaveLength(1);
    expect(result[0].patientId).toBe(ids.patient);
  });

  it('returns safe doctor and service summaries to the appointment patient', async () => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      serviceId: ids.service,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      priceAtBooking: 5000,
      reason: 'Consultation',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      doctor: harness.doctor,
      service: harness.serviceRow,
    } as Appointment);

    const result = await harness.service.listForPatient(ids.patient);

    expect(result).toHaveLength(1);
    expect(result[0].doctor).toEqual({
      id: ids.doctor,
      firstName: 'Moussa',
      lastName: 'Diop',
      specialty: 'Cardiologie',
      city: 'Dakar',
      address: 'Plateau',
    });
    expect(result[0].service).toEqual({
      id: ids.service,
      name: 'Consultation cardiologique',
      duration: 30,
      price: 5000,
    });
    expect(result[0].doctor).not.toHaveProperty('phone');
    expect(result[0]).not.toHaveProperty('patient');
  });

  it('returns patient contact and service summaries only for this doctor appointments', async () => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      serviceId: ids.service,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      priceAtBooking: 5000,
      reason: 'Consultation',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      patient: harness.patient,
      service: harness.serviceRow,
    } as Appointment);

    const result = await harness.service.listForDoctor(ids.doctorUser);

    expect(result).toHaveLength(1);
    expect(result[0].patient).toEqual({
      id: ids.patient,
      firstName: 'Awa',
      lastName: 'Ndiaye',
      phone: '+221770000001',
    });
    expect(result[0].service).toEqual({
      id: ids.service,
      name: 'Consultation cardiologique',
      duration: 30,
      price: 5000,
    });
    expect(result[0].patient).not.toHaveProperty('password');
    expect(harness.appointmentRepository.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { doctorId: ids.doctor } }),
    );
  });

  it('rejects a slot occupied by a pending or accepted appointment', async () => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: 'blocking-appointment',
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.ACCEPTED,
    } as Appointment);

    await expect(
      harness.service.create(ids.patient, {
        serviceId: ids.service,
        date: monday,
        startTime: '09:00',
        reason: 'Consultation',
      } as CreateAppointmentDto),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows only valid doctor transitions and rejects completion before the end', async () => {
    const harness = createHarness();
    const appointment = {
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      serviceId: ids.service,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      priceAtBooking: 5000,
      reason: 'Consultation',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment;
    harness.appointmentRows.push(appointment);

    await expect(
      harness.service.transitionByDoctor(
        ids.doctorUser,
        ids.appointment,
        'accept',
      ),
    ).resolves.toMatchObject({ status: AppointmentStatus.ACCEPTED });
    await expect(
      harness.service.transitionByDoctor(
        ids.doctorUser,
        ids.appointment,
        'reject',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      harness.service.transitionByDoctor(
        ids.doctorUser,
        ids.appointment,
        'complete',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('allows accepted-appointment cancellation at 24 hours, but not inside the window', async () => {
    const atDeadline = createHarness();
    atDeadline.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.ACCEPTED,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-06T09:00:00.000Z'));
    try {
      await expect(
        atDeadline.service.cancel(
          { id: ids.patient, role: UserRole.PATIENT },
          ids.appointment,
        ),
      ).resolves.toMatchObject({ status: AppointmentStatus.CANCELLED });
    } finally {
      vi.useRealTimers();
    }

    const tooLate = createHarness();
    tooLate.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.ACCEPTED,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-06T09:00:01.000Z'));
    try {
      await expect(
        tooLate.service.cancel(
          { id: ids.patient, role: UserRole.PATIENT },
          ids.appointment,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets patients cancel pending appointments and enforces the permitted doctor transitions', async () => {
    const patientCancellation = createHarness();
    patientCancellation.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    await expect(
      patientCancellation.service.cancel(
        { id: ids.patient, role: UserRole.PATIENT },
        ids.appointment,
      ),
    ).resolves.toMatchObject({ status: AppointmentStatus.CANCELLED });

    const doctorRejection = createHarness();
    doctorRejection.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    await expect(
      doctorRejection.service.transitionByDoctor(
        ids.doctorUser,
        ids.appointment,
        'reject',
      ),
    ).resolves.toMatchObject({ status: AppointmentStatus.REJECTED });
    await expect(
      doctorRejection.service.transitionByDoctor(
        ids.otherDoctor,
        ids.appointment,
        'accept',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('allows doctor cancellation without a time limit and completes strictly after the end', async () => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    await expect(
      harness.service.cancel(
        { id: ids.doctorUser, role: UserRole.DOCTOR },
        ids.appointment,
      ),
    ).resolves.toMatchObject({ status: AppointmentStatus.CANCELLED });

    const completed = createHarness();
    completed.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      status: AppointmentStatus.ACCEPTED,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
    } as Appointment);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2030-01-07T09:30:00.000Z'));
    try {
      await expect(
        completed.service.transitionByDoctor(
          ids.doctorUser,
          ids.appointment,
          'complete',
        ),
      ).rejects.toBeInstanceOf(ConflictException);

      vi.setSystemTime(new Date('2030-01-07T09:30:00.001Z'));
      await expect(
        completed.service.transitionByDoctor(
          ids.doctorUser,
          ids.appointment,
          'complete',
        ),
      ).resolves.toMatchObject({ status: AppointmentStatus.COMPLETED });
    } finally {
      vi.useRealTimers();
    }
  });

  it('returns 404 when a patient who is not the owner requests appointment details', async () => {
    const harness = createHarness();
    harness.appointmentRows.push({
      id: ids.appointment,
      patientId: ids.patient,
      doctorId: ids.doctor,
      date: monday,
      startTime: '09:00:00',
      endTime: '09:30:00',
      priceAtBooking: 5000,
      reason: 'Consultation',
      status: AppointmentStatus.PENDING,
      createdAt: new Date('2030-01-01T00:00:00.000Z'),
      updatedAt: new Date('2030-01-01T00:00:00.000Z'),
      patient: harness.patient,
      doctor: harness.doctor,
      service: harness.serviceRow,
    } as Appointment);

    await expect(
      harness.service.getOne(
        { id: ids.patient, role: UserRole.PATIENT },
        ids.appointment,
      ),
    ).resolves.toMatchObject({
      doctor: { firstName: 'Moussa', lastName: 'Diop' },
      service: { name: 'Consultation cardiologique' },
    });
    await expect(
      harness.service.getOne(
        { id: ids.otherDoctor, role: UserRole.PATIENT },
        ids.appointment,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      harness.service.getOne(
        { id: ids.doctorUser, role: UserRole.DOCTOR },
        ids.appointment,
      ),
    ).resolves.toMatchObject({
      id: ids.appointment,
      patient: { firstName: 'Awa', lastName: 'Ndiaye', phone: '+221770000001' },
      service: { name: 'Consultation cardiologique' },
    });
  });
});
