import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { DoctorStatus } from '../enums/index.js';
import { Appointment } from './appointment.entity.js';
import { DoctorAvailability } from './doctor-availability.entity.js';
import { DoctorUnavailability } from './doctor-unavailability.entity.js';
import { Service } from './service.entity.js';
import { User } from './user.entity.js';

/**
 * Profil professionnel d'un médecin rattaché à un compte User.
 */
@Entity({ name: 'doctors' })
@Index('idx_doctors_status', ['status'])
@Index('idx_doctors_specialty_city', ['specialty', 'city'])
@Unique('uq_doctors_user_id', ['userId'])
@Unique('uq_doctors_professional_number', ['professionalNumber'])
export class Doctor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'userId', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 100 })
  specialty: string;

  @Column({ name: 'professionalNumber', type: 'varchar', length: 100 })
  professionalNumber: string;

  @Column({ type: 'varchar', length: 255 })
  address: string;

  @Column({ type: 'varchar', length: 100 })
  city: string;

  @Column({ name: 'establishmentName', type: 'varchar', length: 150 })
  establishmentName: string;

  @Column({ type: 'enum', enum: DoctorStatus, default: DoctorStatus.PENDING })
  status: DoctorStatus;

  @Column({ name: 'rejectionReason', type: 'text', nullable: true })
  rejectionReason: string | null;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => User, (user) => user.doctorProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'fk_doctors_user' })
  user?: Relation<User>;

  @OneToMany(() => Service, (service) => service.doctor)
  services?: Relation<Service[]>;

  @OneToMany(() => DoctorAvailability, (availability) => availability.doctor)
  availabilities?: Relation<DoctorAvailability[]>;

  @OneToMany(() => DoctorUnavailability, (unavailability) => unavailability.doctor)
  unavailabilities?: Relation<DoctorUnavailability[]>;

  @OneToMany(() => Appointment, (appointment) => appointment.doctor)
  appointments?: Relation<Appointment[]>;
}
