import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import { Doctor } from '../database/entities/doctor.entity.js';
import { Service } from '../database/entities/service.entity.js';
import { DoctorStatus } from '../database/enums/index.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { ServicesService } from './services.service.js';

const doctorId = '66a7be31-a809-4b6c-9e03-3baab12a0001';
const otherDoctorId = '66a7be31-a809-4b6c-9e03-3baab12a0002';
const userId = '66a7be31-a809-4b6c-9e03-3baab12a0003';
const otherUserId = '66a7be31-a809-4b6c-9e03-3baab12a0004';
const serviceId = '66a7be31-a809-4b6c-9e03-3baab12a0005';
const otherServiceId = '66a7be31-a809-4b6c-9e03-3baab12a0006';

function createHarness() {
  const doctorsById = new Map<string, Partial<Doctor>>([
    [
      doctorId,
      {
        id: doctorId,
        userId,
        status: DoctorStatus.APPROVED,
        user: { id: userId, isActive: true } as Doctor['user'],
      },
    ],
    [
      otherDoctorId,
      {
        id: otherDoctorId,
        userId: otherUserId,
        status: DoctorStatus.APPROVED,
        user: { id: otherUserId, isActive: true } as Doctor['user'],
      },
    ],
  ]);
  const doctors = {
    findOne: vi.fn(
      async (options: {
        where: { id?: string; userId?: string; status?: DoctorStatus };
      }) => {
        const doctor = options.where.id
          ? doctorsById.get(options.where.id)
          : [...doctorsById.values()].find(
              (candidate) => candidate.userId === options.where.userId,
            );
        if (
          !doctor ||
          (options.where.status && doctor.status !== options.where.status)
        ) {
          return null;
        }
        return doctor as Doctor;
      },
    ),
  };
  const servicesById = new Map<string, Service>([
    [
      serviceId,
      {
        id: serviceId,
        doctorId,
        name: 'Consultation générale',
        description: null,
        duration: 30,
        price: 10000,
      } as Service,
    ],
    [
      otherServiceId,
      {
        id: otherServiceId,
        doctorId: otherDoctorId,
        name: 'Consultation spécialisée',
        description: null,
        duration: 45,
        price: 15000,
      } as Service,
    ],
  ]);
  const services = {
    create: vi.fn((values: Partial<Service>) => values as Service),
    save: vi.fn(async (service: Service) => {
      const saved = {
        ...service,
        id: service.id ?? serviceId,
      } as Service;
      servicesById.set(saved.id, saved);
      return saved;
    }),
    find: vi.fn(async (options: { where: { doctorId: string } }) =>
      [...servicesById.values()].filter(
        (service) => service.doctorId === options.where.doctorId,
      ),
    ),
    findOne: vi.fn(
      async (options: {
        where: {
          id: string;
          doctorId?: string;
          doctor?: {
            status: DoctorStatus;
            user: { isActive: boolean };
          };
        };
      }) => {
        const service = servicesById.get(options.where.id);
        if (
          !service ||
          (options.where.doctorId &&
            service.doctorId !== options.where.doctorId)
        ) {
          return null;
        }
        if (options.where.doctor) {
          const doctor = doctorsById.get(service.doctorId);
          const owner = doctor?.user as { isActive: boolean } | undefined;
          if (
            doctor?.status !== options.where.doctor.status ||
            owner?.isActive !== options.where.doctor.user.isActive
          ) {
            return null;
          }
        }
        return service;
      },
    ),
    delete: vi.fn(async (criteria: { id: string; doctorId: string }) => {
      const service = servicesById.get(criteria.id);
      if (!service || service.doctorId !== criteria.doctorId) {
        return { affected: 0 };
      }
      if (service.id === otherServiceId) {
        throw {
          driverError: {
            code: '23503',
            constraint: 'fk_appointments_doctor_service',
          },
        };
      }
      servicesById.delete(criteria.id);
      return { affected: 1 };
    }),
  };
  const service = new ServicesService(
    services as unknown as Repository<Service>,
    doctors as unknown as Repository<Doctor>,
  );
  return { service, doctors, services, servicesById, doctorsById };
}

describe('Service DTO validation', () => {
  it('trims a required name and accepts a zero price', async () => {
    const dto = plainToInstance(CreateServiceDto, {
      name: ' Consultation générale ',
      duration: 30,
      price: 0,
    });

    expect(dto.name).toBe('Consultation générale');
    await expect(validate(dto)).resolves.toHaveLength(0);
  });

  it('rejects empty or oversized names, non-positive durations, and invalid prices', async () => {
    for (const name of ['', ' '.repeat(151), 'x'.repeat(151)]) {
      const dto = plainToInstance(CreateServiceDto, {
        name,
        duration: 30,
        price: 100,
      });
      expect(await validate(dto)).not.toHaveLength(0);
    }

    for (const duration of [0, -1, 1.5, 2_147_483_648]) {
      const dto = plainToInstance(CreateServiceDto, {
        name: 'Consultation',
        duration,
        price: 100,
      });
      expect(await validate(dto)).not.toHaveLength(0);
    }

    for (const price of [-1, 1.5, 2_147_483_648]) {
      const dto = plainToInstance(CreateServiceDto, {
        name: 'Consultation',
        duration: 30,
        price,
      });
      expect(await validate(dto)).not.toHaveLength(0);
    }
  });
});

describe('ServicesService', () => {
  it('creates a service for the authenticated approved doctor only', async () => {
    const { service, services } = createHarness();
    const result = await service.create(userId, {
      name: ' Consultation générale ',
      description: '  Consultation médicale  ',
      duration: 30,
      price: 0,
    });

    expect(services.create).toHaveBeenCalledWith({
      doctorId,
      name: 'Consultation générale',
      description: 'Consultation médicale',
      duration: 30,
      price: 0,
    });
    expect(result).toEqual({
      id: serviceId,
      doctorId,
      name: 'Consultation générale',
      description: 'Consultation médicale',
      duration: 30,
      price: 0,
    });
    expect(result).not.toHaveProperty('appointments');
    expect(result).not.toHaveProperty('doctor');
  });

  it('lists only the authenticated doctor’s services', async () => {
    const { service, services } = createHarness();

    const result = await service.listMine(userId);

    expect(services.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { doctorId } }),
    );
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(serviceId);
    expect(result[0]).not.toHaveProperty('email');
  });

  it('updates an owned service but returns 404 for another doctor’s service', async () => {
    const { service, servicesById } = createHarness();

    const updated = await service.update(userId, serviceId, {
      price: 12000,
    });
    expect(updated.price).toBe(12000);
    expect(servicesById.get(serviceId)?.price).toBe(12000);

    await expect(
      service.update(userId, otherServiceId, { price: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an empty patch', async () => {
    const { service } = createHarness();
    await expect(service.update(userId, serviceId, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('deletes an unreferenced service and maps only its appointment FK to 409', async () => {
    const { service, servicesById } = createHarness();

    await expect(service.delete(userId, serviceId)).resolves.toBeUndefined();
    expect(servicesById.has(serviceId)).toBe(false);

    await expect(
      service.delete(otherUserId, otherServiceId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not disclose or return services for non-public doctors', async () => {
    const { service, doctorsById, services } = createHarness();

    await expect(service.listPublic(doctorId)).resolves.toHaveLength(1);
    expect(services.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { doctorId } }),
    );

    doctorsById.set(doctorId, {
      ...doctorsById.get(doctorId),
      status: DoctorStatus.PENDING,
    });
    await expect(service.listPublic(doctorId)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    doctorsById.set(doctorId, {
      ...doctorsById.get(doctorId),
      status: DoctorStatus.APPROVED,
      user: { id: userId, isActive: false } as Doctor['user'],
    });
    await expect(service.listPublic(doctorId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.getPublic(serviceId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('requires an active approved doctor even when called outside HTTP guards', async () => {
    const { service, doctorsById } = createHarness();
    doctorsById.set(doctorId, {
      ...doctorsById.get(doctorId),
      status: DoctorStatus.REJECTED,
    });

    await expect(
      service.create(userId, {
        name: 'Consultation',
        duration: 30,
        price: 0,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
