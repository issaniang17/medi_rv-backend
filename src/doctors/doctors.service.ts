import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { isPostgresUniqueViolation } from '../common/is-postgres-unique-violation.js';
import { normalizeEmail } from '../common/normalize-email.js';
import {
  hashPassword,
  InvalidPasswordError,
  validateNewPassword,
} from '../common/security/password-hasher.js';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../database/enums/index.js';
import { CreateDoctorApplicationDto } from './dto/create-doctor-application.dto.js';
import { UpdateDoctorApplicationStatusDto } from './dto/update-doctor-application-status.dto.js';
import type { DoctorApplicationResponse } from './doctor-application.types.js';

@Injectable()
export class DoctorsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Doctor)
    private readonly doctors: Repository<Doctor>,
  ) {}

  async submitApplication(
    input: CreateDoctorApplicationDto,
  ): Promise<DoctorApplicationResponse> {
    const values = {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: normalizeEmail(input.email),
      phone: input.phone.trim(),
      specialty: input.specialty.trim(),
      professionalNumber: input.professionalNumber.trim(),
      address: input.address.trim(),
      city: input.city.trim(),
      establishmentName: input.establishmentName.trim(),
    };
    if (Object.values(values).some((value) => !value)) {
      throw new BadRequestException(
        'Les informations de candidature sont invalides.',
      );
    }

    try {
      validateNewPassword(input.password);
    } catch (error) {
      if (error instanceof InvalidPasswordError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }

    const passwordHash = await hashPassword(input.password);

    try {
      // Le compte et le profil sont validés ensemble ou annulés ensemble.
      return await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const doctors = manager.getRepository(Doctor);

        const existingUser = await users
          .createQueryBuilder('user')
          .where('LOWER(user.email) = :email', { email: values.email })
          .getOne();
        if (existingUser) {
          throw new ConflictException(
            'Un compte utilise déjà cette adresse email.',
          );
        }

        const existingDoctor = await doctors.findOne({
          where: { professionalNumber: values.professionalNumber },
        });
        if (existingDoctor) {
          throw new ConflictException(
            'Ce numéro professionnel est déjà utilisé.',
          );
        }

        const user = await users.save(
          users.create({
            firstName: values.firstName,
            lastName: values.lastName,
            email: values.email,
            password: passwordHash,
            phone: values.phone,
            gender: input.gender ?? null,
            role: UserRole.DOCTOR,
            isActive: true,
          }),
        );
        const doctor = await doctors.save(
          doctors.create({
            userId: user.id,
            specialty: values.specialty,
            professionalNumber: values.professionalNumber,
            address: values.address,
            city: values.city,
            establishmentName: values.establishmentName,
            status: DoctorStatus.PENDING,
            rejectionReason: null,
          }),
        );

        return this.toApplicationResponse(user, doctor);
      });
    } catch (error) {
      if (isPostgresUniqueViolation(error)) {
        throw new ConflictException(
          'Cette adresse email ou ce numéro professionnel est déjà utilisé.',
        );
      }
      throw error;
    }
  }

  async listApplications(
    status: DoctorStatus = DoctorStatus.PENDING,
  ): Promise<DoctorApplicationResponse[]> {
    const applications = await this.doctors.find({
      where: { status },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    });

    return applications.map((doctor) =>
      this.toApplicationResponse(this.requireUser(doctor), doctor),
    );
  }

  async updateApplicationStatus(
    doctorId: string,
    input: UpdateDoctorApplicationStatusDto,
  ): Promise<DoctorApplicationResponse> {
    return this.dataSource.transaction(async (manager) => {
      const doctors = manager.getRepository(Doctor);
      // Le verrou évite deux décisions administratives concurrentes sur le même dossier.
      const doctor = await doctors.findOne({
        where: { id: doctorId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!doctor) {
        throw new NotFoundException('Candidature médecin introuvable.');
      }
      const user = await manager.getRepository(User).findOne({
        where: { id: doctor.userId },
      });
      if (!user) {
        throw new NotFoundException(
          'Le compte associé à cette candidature est introuvable.',
        );
      }

      if (
        doctor.status === DoctorStatus.APPROVED &&
        input.status === DoctorStatus.APPROVED
      ) {
        return this.toApplicationResponse(user, doctor);
      }
      if (doctor.status !== DoctorStatus.PENDING) {
        throw new ConflictException(
          'Seule une candidature en attente peut être traitée; rouvrez-la avant une nouvelle décision.',
        );
      }

      const rejectionReason = input.rejectionReason?.trim();
      if (input.status === DoctorStatus.REJECTED && !rejectionReason) {
        throw new BadRequestException(
          'Un motif est obligatoire pour rejeter une candidature.',
        );
      }

      doctor.status = input.status;
      doctor.rejectionReason =
        input.status === DoctorStatus.REJECTED ? rejectionReason! : null;
      const updatedDoctor = await doctors.save(doctor);
      return this.toApplicationResponse(user, updatedDoctor);
    });
  }

  async reopenApplication(
    doctorId: string,
  ): Promise<DoctorApplicationResponse> {
    return this.dataSource.transaction(async (manager) => {
      const doctors = manager.getRepository(Doctor);
      // La réouverture ne concerne que les dossiers toujours rejetés.
      const doctor = await doctors.findOne({
        where: { id: doctorId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!doctor) {
        throw new NotFoundException('Candidature médecin introuvable.');
      }
      const user = await manager.getRepository(User).findOne({
        where: { id: doctor.userId },
      });
      if (!user) {
        throw new NotFoundException(
          'Le compte associé à cette candidature est introuvable.',
        );
      }
      if (doctor.status !== DoctorStatus.REJECTED) {
        throw new ConflictException(
          'Seule une candidature rejetée peut être rouverte.',
        );
      }

      doctor.status = DoctorStatus.PENDING;
      doctor.rejectionReason = null;
      const reopenedDoctor = await doctors.save(doctor);
      return this.toApplicationResponse(user, reopenedDoctor);
    });
  }

  private requireUser(doctor: Doctor): User {
    if (!doctor.user) {
      throw new NotFoundException(
        'Le compte associé à cette candidature est introuvable.',
      );
    }
    return doctor.user;
  }

  private toApplicationResponse(
    user: User,
    doctor: Doctor,
  ): DoctorApplicationResponse {
    return {
      account: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        gender: user.gender,
      },
      profile: {
        id: doctor.id,
        specialty: doctor.specialty,
        professionalNumber: doctor.professionalNumber,
        address: doctor.address,
        city: doctor.city,
        establishmentName: doctor.establishmentName,
        status: doctor.status,
        rejectionReason: doctor.rejectionReason,
        createdAt: doctor.createdAt,
      },
    };
  }
}
