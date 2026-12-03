import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import { Doctor } from '../database/entities/doctor.entity.js';
import { User } from '../database/entities/user.entity.js';
import { DoctorStatus, UserRole } from '../database/enums/index.js';
import { CreateDoctorApplicationDto } from './dto/create-doctor-application.dto.js';
import { ListPublicDoctorsDto } from './dto/list-public-doctors.dto.js';
import { UpdateDoctorApplicationStatusDto } from './dto/update-doctor-application-status.dto.js';
import { DoctorsService } from './doctors.service.js';

const password = 'Correct-Horse-Battery-123!';
const createdAt = new Date('2026-01-01T00:00:00.000Z');

function applicationInput(): CreateDoctorApplicationDto {
  return {
    firstName: '  Doctor ',
    lastName: ' Applicant  ',
    email: '  DOCTOR@EXAMPLE.TEST ',
    password,
    phone: ' +221000000000 ',
    specialty: ' Cardiology ',
    professionalNumber: ' PRO-123 ',
    address: ' 1 Medical Road ',
    city: ' Dakar ',
    establishmentName: ' Medi Clinic ',
  };
}

function createHarness({
  existingUser = null,
  existingProfessional = null,
  applicationDoctor = null,
  account = null,
  profileDoctor = null,
}: {
  existingUser?: User | null;
  existingProfessional?: Doctor | null;
  applicationDoctor?: Doctor | null;
  account?: User | null;
  profileDoctor?: Doctor | null;
} = {}) {
  const queryBuilder = {
    where: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(existingUser),
  };
  const users = {
    createQueryBuilder: vi.fn(() => queryBuilder),
    findOne: vi.fn().mockResolvedValue(account),
    create: vi.fn((values: Partial<User>) => values),
    save: vi.fn(async (values: Partial<User>) => ({
      id: 'user-id',
      createdAt,
      ...values,
    })),
  };
  const doctors = {
    createQueryBuilder: vi.fn(),
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn(async (options: { where: Record<string, unknown> }) => {
      if ('professionalNumber' in options.where) {
        return existingProfessional;
      }
      if ('id' in options.where) {
        return applicationDoctor;
      }
      if ('userId' in options.where) {
        return profileDoctor;
      }
      return null;
    }),
    create: vi.fn((values: Partial<Doctor>) => values),
    save: vi.fn(async (values: Partial<Doctor>) => ({
      id: 'doctor-id',
      createdAt,
      ...values,
    })),
  };
  const publicQueryBuilder = {
    innerJoinAndSelect: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    andWhere: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    addOrderBy: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    take: vi.fn().mockReturnThis(),
    getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    getOne: vi.fn().mockResolvedValue(null),
  };
  doctors.createQueryBuilder.mockReturnValue(publicQueryBuilder);
  const manager = {
    getRepository: vi.fn((entity: unknown) =>
      entity === User ? users : doctors,
    ),
  };
  let transactionRolledBack = false;
  const dataSource = {
    transaction: vi.fn(
      async <T>(callback: (entityManager: EntityManager) => Promise<T>) => {
        try {
          return await callback(manager as unknown as EntityManager);
        } catch (error) {
          transactionRolledBack = true;
          throw error;
        }
      },
    ),
  };
  const service = new DoctorsService(
    dataSource as unknown as DataSource,
    doctors as unknown as Repository<Doctor>,
  );

  return {
    service,
    dataSource,
    manager,
    users,
    doctors,
    publicQueryBuilder,
    queryBuilder,
    wasRolledBack: () => transactionRolledBack,
  };
}

describe('DoctorsService', () => {
  it('returns only the approved doctor profile selected by account userId', async () => {
    const doctor = {
      id: 'doctor-profile-id',
      userId: 'account-user-id',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      address: '1 Medical Road',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
      status: DoctorStatus.APPROVED,
      rejectionReason: 'private reason',
      user: {
        id: 'account-user-id',
        isActive: true,
        email: 'private@example.test',
        password: 'stored-hash',
      },
    } as Doctor;
    const { service, doctors } = createHarness({ profileDoctor: doctor });

    const result = await service.getMyProfile('account-user-id');

    expect(doctors.findOne).toHaveBeenCalledWith({
      where: { userId: 'account-user-id' },
      relations: { user: true },
      select: {
        id: true,
        userId: true,
        specialty: true,
        professionalNumber: true,
        address: true,
        city: true,
        establishmentName: true,
        status: true,
        user: { id: true, isActive: true },
      },
    });
    expect(result).toEqual({
      doctorId: 'doctor-profile-id',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      address: '1 Medical Road',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
    });
    expect(Object.keys(result)).toHaveLength(6);
    expect(result).not.toHaveProperty('userId');
    expect(result).not.toHaveProperty('status');
    expect(result).not.toHaveProperty('rejectionReason');
    expect(result).not.toHaveProperty('email');
    expect(result).not.toHaveProperty('password');
  });

  it('returns 404 when the authenticated account has no doctor profile', async () => {
    const { service, doctors } = createHarness();

    await expect(service.getMyProfile('account-user-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(doctors.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'account-user-id' } }),
    );
  });

  it.each([DoctorStatus.PENDING, DoctorStatus.REJECTED])(
    'forbids a doctor profile with status %s',
    async (status) => {
      const { service } = createHarness({
        profileDoctor: {
          id: 'doctor-profile-id',
          userId: 'account-user-id',
          status,
          user: { id: 'account-user-id', isActive: true },
        } as Doctor,
      });

      await expect(
        service.getMyProfile('account-user-id'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    },
  );

  it('forbids an inactive account even if its doctor profile is approved', async () => {
    const { service } = createHarness({
      profileDoctor: {
        id: 'doctor-profile-id',
        userId: 'account-user-id',
        status: DoctorStatus.APPROVED,
        user: { id: 'account-user-id', isActive: false },
      } as Doctor,
    });

    await expect(
      service.getMyProfile('account-user-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists only approved active doctors with safe fields, filters and pagination', async () => {
    const { service, publicQueryBuilder } = createHarness();
    publicQueryBuilder.getManyAndCount.mockResolvedValue([
      [
        {
          id: 'doctor-id',
          specialty: 'Cardiology',
          professionalNumber: 'PRO-123',
          city: 'Dakar',
          establishmentName: 'Medi Clinic',
          address: '1 Medical Road',
          status: DoctorStatus.APPROVED,
          rejectionReason: 'Must stay private',
          user: {
            id: 'user-id',
            firstName: 'Awa',
            lastName: 'Diallo',
            email: 'private@example.test',
            password: 'stored-hash',
            phone: '+221000000000',
            role: UserRole.DOCTOR,
            isActive: true,
          },
        } as Doctor,
      ],
      1,
    ]);

    const result = await service.listPublicDoctors({
      search: 'a_%',
      city: 'Dakar',
      specialty: 'Cardiology',
      page: 2,
      limit: 10,
    } as ListPublicDoctorsDto);

    expect(publicQueryBuilder.where).toHaveBeenCalledWith(
      'doctor.status = :approvedStatus',
      { approvedStatus: DoctorStatus.APPROVED },
    );
    expect(publicQueryBuilder.andWhere).toHaveBeenCalledWith(
      'user.isActive = :isActive',
      { isActive: true },
    );
    expect(publicQueryBuilder.andWhere).toHaveBeenCalledWith(
      '(user.firstName ILIKE :search OR user.lastName ILIKE :search)',
      { search: '%a\\_\\%%' },
    );
    expect(publicQueryBuilder.andWhere).toHaveBeenCalledWith(
      'LOWER(doctor.city) = LOWER(:city)',
      { city: 'Dakar' },
    );
    expect(publicQueryBuilder.andWhere).toHaveBeenCalledWith(
      'LOWER(doctor.specialty) = LOWER(:specialty)',
      { specialty: 'Cardiology' },
    );
    expect(publicQueryBuilder.skip).toHaveBeenCalledWith(10);
    expect(publicQueryBuilder.take).toHaveBeenCalledWith(10);
    expect(result).toEqual({
      data: [
        {
          id: 'doctor-id',
          firstName: 'Awa',
          lastName: 'Diallo',
          specialty: 'Cardiology',
          professionalNumber: 'PRO-123',
          city: 'Dakar',
          establishmentName: 'Medi Clinic',
          address: '1 Medical Road',
          phone: '+221000000000',
        },
      ],
      page: 2,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
    expect(result.data[0]).not.toHaveProperty('email');
    expect(result.data[0]).not.toHaveProperty('password');
    expect(result.data[0]).not.toHaveProperty('rejectionReason');
    expect(result.data[0]).not.toHaveProperty('isActive');
    expect(result.data[0]).not.toHaveProperty('role');
  });

  it('uses the default catalogue pagination and hides unavailable doctors', async () => {
    const { service, publicQueryBuilder } = createHarness();

    const result = await service.listPublicDoctors({} as ListPublicDoctorsDto);
    expect(result).toEqual({
      data: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
    expect(publicQueryBuilder.skip).toHaveBeenCalledWith(0);
    expect(publicQueryBuilder.take).toHaveBeenCalledWith(20);

    await expect(
      service.getPublicDoctor('hidden-doctor-id'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(publicQueryBuilder.andWhere).toHaveBeenCalledWith(
      'doctor.id = :doctorId',
      { doctorId: 'hidden-doctor-id' },
    );
  });

  it('maps an approved doctor detail to public fields only', async () => {
    const { service, publicQueryBuilder } = createHarness();
    publicQueryBuilder.getOne.mockResolvedValue({
      id: 'doctor-id',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
      address: '1 Medical Road',
      status: DoctorStatus.APPROVED,
      rejectionReason: null,
      user: {
        firstName: 'Awa',
        lastName: 'Diallo',
        email: 'private@example.test',
        password: 'stored-hash',
        phone: '+221000000000',
        role: UserRole.DOCTOR,
        isActive: true,
      },
    } as Doctor);

    const result = await service.getPublicDoctor('doctor-id');

    expect(result).toEqual({
      id: 'doctor-id',
      firstName: 'Awa',
      lastName: 'Diallo',
      specialty: 'Cardiology',
      professionalNumber: 'PRO-123',
      city: 'Dakar',
      establishmentName: 'Medi Clinic',
      address: '1 Medical Road',
      phone: '+221000000000',
    });
    expect(result).not.toHaveProperty('email');
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('rejectionReason');
  });

  it('creates a doctor account and pending profile atomically without returning its hash', async () => {
    const { service, users, doctors, dataSource } = createHarness();

    const result = await service.submitApplication(applicationInput());

    expect(dataSource.transaction).toHaveBeenCalledOnce();
    expect(users.create).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Doctor',
        lastName: 'Applicant',
        email: 'doctor@example.test',
        role: UserRole.DOCTOR,
        isActive: true,
      }),
    );
    const savedUser = users.save.mock.calls[0][0] as Partial<User>;
    expect(savedUser.password).not.toBe(password);
    expect(savedUser.password?.split('$')[2]).toBe('12');
    expect(doctors.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-id',
        professionalNumber: 'PRO-123',
        status: DoctorStatus.PENDING,
        rejectionReason: null,
      }),
    );
    expect(result.profile.status).toBe(DoctorStatus.PENDING);
    expect(result.account.email).toBe('doctor@example.test');
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('returns 409 when the email already belongs to an account', async () => {
    const { service, users, doctors } = createHarness({
      existingUser: { id: 'existing-user' } as User,
    });

    await expect(
      service.submitApplication(applicationInput()),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
    expect(doctors.save).not.toHaveBeenCalled();
  });

  it('returns 409 when the professional number is already used', async () => {
    const { service, users, doctors } = createHarness({
      existingProfessional: { id: 'existing-doctor' } as Doctor,
    });

    await expect(
      service.submitApplication(applicationInput()),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(users.save).not.toHaveBeenCalled();
    expect(doctors.save).not.toHaveBeenCalled();
  });

  it('rejects invalid account or profile data before opening a transaction', async () => {
    const { service, dataSource } = createHarness();

    await expect(
      service.submitApplication({
        ...applicationInput(),
        password: 'short',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.submitApplication({
        ...applicationInput(),
        specialty: '   ',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rolls back the account transaction when saving the profile hits a unique constraint', async () => {
    const { service, users, doctors, dataSource, wasRolledBack } =
      createHarness();
    doctors.save.mockRejectedValue({
      driverError: { code: '23505' },
    });

    await expect(
      service.submitApplication(applicationInput()),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(dataSource.transaction).toHaveBeenCalledOnce();
    expect(users.save).toHaveBeenCalledOnce();
    expect(wasRolledBack()).toBe(true);
  });

  it('defaults the administrative list to pending and maps only safe account fields', async () => {
    const { service, doctors } = createHarness();
    const applicant = {
      id: 'user-id',
      email: 'doctor@example.test',
      firstName: 'Doctor',
      lastName: 'Applicant',
      phone: '0000000000',
      password: 'stored-hash',
      role: UserRole.DOCTOR,
    } as User;
    doctors.find.mockResolvedValue([
      {
        id: 'doctor-id',
        userId: 'user-id',
        user: applicant,
        specialty: 'Cardiology',
        professionalNumber: 'PRO-123',
        address: '1 Medical Road',
        city: 'Dakar',
        establishmentName: 'Medi Clinic',
        status: DoctorStatus.PENDING,
        rejectionReason: null,
        createdAt,
      } as Doctor,
    ]);

    const result = await service.listApplications();

    expect(doctors.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: DoctorStatus.PENDING } }),
    );
    expect(result[0].account).not.toHaveProperty('password');
    expect(result[0].account.email).toBe('doctor@example.test');
  });

  it('approves a pending application and clears its previous reason', async () => {
    const doctor = {
      id: 'doctor-id',
      userId: 'user-id',
      status: DoctorStatus.PENDING,
      rejectionReason: 'Old reason',
      createdAt,
    } as Doctor;
    const user = {
      id: 'user-id',
      email: 'doctor@example.test',
    } as User;
    const { service, doctors } = createHarness({
      applicationDoctor: doctor,
      account: user,
    });

    const result = await service.updateApplicationStatus('doctor-id', {
      status: DoctorStatus.APPROVED,
    } as UpdateDoctorApplicationStatusDto);

    expect(doctors.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: DoctorStatus.APPROVED,
        rejectionReason: null,
      }),
    );
    expect(result.profile.status).toBe(DoctorStatus.APPROVED);
  });

  it('rejects a pending application only with a non-empty reason', async () => {
    const doctor = {
      id: 'doctor-id',
      userId: 'user-id',
      status: DoctorStatus.PENDING,
      rejectionReason: null,
      createdAt,
    } as Doctor;
    const user = { id: 'user-id' } as User;
    const { service, doctors } = createHarness({
      applicationDoctor: doctor,
      account: user,
    });

    await expect(
      service.updateApplicationStatus('doctor-id', {
        status: DoctorStatus.REJECTED,
      } as UpdateDoctorApplicationStatusDto),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(doctors.save).not.toHaveBeenCalled();

    const result = await service.updateApplicationStatus('doctor-id', {
      status: DoctorStatus.REJECTED,
      rejectionReason: 'Dossier incomplet',
    } as UpdateDoctorApplicationStatusDto);
    expect(result.profile).toMatchObject({
      status: DoctorStatus.REJECTED,
      rejectionReason: 'Dossier incomplet',
    });
  });

  it('reopens a rejected application and clears its old reason', async () => {
    const doctor = {
      id: 'doctor-id',
      userId: 'user-id',
      status: DoctorStatus.REJECTED,
      rejectionReason: 'Dossier incomplet',
      createdAt,
    } as Doctor;
    const user = { id: 'user-id' } as User;
    const { service, doctors } = createHarness({
      applicationDoctor: doctor,
      account: user,
    });

    const result = await service.reopenApplication('doctor-id');

    expect(doctors.save).toHaveBeenCalledWith(
      expect.objectContaining({
        status: DoctorStatus.PENDING,
        rejectionReason: null,
      }),
    );
    expect(result.profile.status).toBe(DoctorStatus.PENDING);
  });

  it('returns 404 for a missing application and rejects invalid transitions', async () => {
    const missing = createHarness();
    await expect(
      missing.service.updateApplicationStatus('missing-id', {
        status: DoctorStatus.APPROVED,
      } as UpdateDoctorApplicationStatusDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    const approvedDoctor = {
      id: 'doctor-id',
      userId: 'user-id',
      status: DoctorStatus.APPROVED,
    } as Doctor;
    const approved = createHarness({
      applicationDoctor: approvedDoctor,
      account: { id: 'user-id' } as User,
    });
    await expect(
      approved.service.updateApplicationStatus('doctor-id', {
        status: DoctorStatus.REJECTED,
        rejectionReason: 'Reason',
      } as UpdateDoctorApplicationStatusDto),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      approved.service.reopenApplication('doctor-id'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
