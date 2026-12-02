import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Doctor } from '../database/entities/doctor.entity.js';
import { Service } from '../database/entities/service.entity.js';
import { DoctorStatus } from '../database/enums/index.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import type { ServiceResponse } from './types/service.types.js';

function isAppointmentServiceReferenceViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  if ('driverError' in error) {
    return isAppointmentServiceReferenceViolation(error.driverError);
  }
  return (
    'code' in error &&
    error.code === '23503' &&
    'constraint' in error &&
    error.constraint === 'fk_appointments_doctor_service'
  );
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(Service)
    private readonly services: Repository<Service>,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
  ) {}

  async create(
    userId: string,
    input: CreateServiceDto,
  ): Promise<ServiceResponse> {
    const doctor = await this.requireApprovedDoctor(userId);
    const service = this.services.create({
      doctorId: doctor.id,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      duration: input.duration,
      price: input.price,
    });
    return this.toResponse(await this.services.save(service));
  }

  async listMine(userId: string): Promise<ServiceResponse[]> {
    const doctor = await this.requireApprovedDoctor(userId);
    const services = await this.services.find({
      where: { doctorId: doctor.id },
      order: { name: 'ASC', id: 'ASC' },
    });
    return services.map((service) => this.toResponse(service));
  }

  async update(
    userId: string,
    serviceId: string,
    input: UpdateServiceDto,
  ): Promise<ServiceResponse> {
    const doctor = await this.requireApprovedDoctor(userId);
    if (Object.values(input).every((value) => value === undefined)) {
      throw new BadRequestException(
        'Au moins un champ doit être fourni pour modifier le service.',
      );
    }

    const service = await this.services.findOne({
      where: { id: serviceId, doctorId: doctor.id },
    });
    if (!service) {
      throw new NotFoundException('Service introuvable.');
    }

    if (input.name !== undefined) {
      service.name = input.name.trim();
    }
    if (input.description !== undefined) {
      service.description = input.description?.trim() || null;
    }
    if (input.duration !== undefined) {
      service.duration = input.duration;
    }
    if (input.price !== undefined) {
      service.price = input.price;
    }

    return this.toResponse(await this.services.save(service));
  }

  async delete(userId: string, serviceId: string): Promise<void> {
    const doctor = await this.requireApprovedDoctor(userId);

    try {
      const result = await this.services.delete({
        id: serviceId,
        doctorId: doctor.id,
      });
      if (!result.affected) {
        throw new NotFoundException('Service introuvable.');
      }
    } catch (error) {
      if (isAppointmentServiceReferenceViolation(error)) {
        throw new ConflictException(
          'Ce service est associé à un rendez-vous et ne peut pas être supprimé.',
        );
      }
      throw error;
    }
  }

  async listPublic(doctorId: string): Promise<ServiceResponse[]> {
    const doctor = await this.doctors.findOne({
      where: { id: doctorId, status: DoctorStatus.APPROVED },
      relations: { user: true },
    });
    if (!doctor || !doctor.user?.isActive) {
      throw new NotFoundException('Médecin introuvable.');
    }

    const services = await this.services.find({
      where: { doctorId: doctor.id },
      order: { name: 'ASC', id: 'ASC' },
    });
    return services.map((service) => this.toResponse(service));
  }

  async getPublic(serviceId: string): Promise<ServiceResponse> {
    const service = await this.services.findOne({
      where: {
        id: serviceId,
        doctor: {
          status: DoctorStatus.APPROVED,
          user: { isActive: true },
        },
      },
    });
    if (!service) {
      throw new NotFoundException('Service introuvable.');
    }
    return this.toResponse(service);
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

  private toResponse(service: Service): ServiceResponse {
    return {
      id: service.id,
      doctorId: service.doctorId,
      name: service.name,
      description: service.description,
      duration: service.duration,
      price: service.price,
    };
  }
}
