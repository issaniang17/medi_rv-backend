import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { UserGender, UserRole } from '../enums/index.js';
import { Appointment } from './appointment.entity.js';
import { Doctor } from './doctor.entity.js';
import { PasswordResetToken } from './password-reset-token.entity.js';

/**
 * Compte utilisateur (patient, médecin ou administrateur).
 */
@Entity({ name: 'users' })
@Index('idx_users_role_is_active', ['role', 'isActive'])
@Index('uq_users_email_lower', { synchronize: false })
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'firstName', type: 'varchar', length: 100 })
  firstName: string;

  @Column({ name: 'lastName', type: 'varchar', length: 100 })
  lastName: string;

  @Column({ type: 'varchar', length: 150 })
  email: string;

  @Column({ type: 'varchar', length: 255, select: false })
  password: string;

  @Column({ type: 'varchar', length: 30 })
  phone: string;

  @Column({ type: 'enum', enum: UserGender, nullable: true })
  gender: UserGender | null;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.PATIENT })
  role: UserRole;

  @Column({ name: 'isActive', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => Doctor, (doctor) => doctor.user)
  doctorProfile?: Relation<Doctor>;

  @OneToMany(() => Appointment, (appointment) => appointment.patient)
  appointments?: Relation<Appointment[]>;

  @OneToMany(() => PasswordResetToken, (token) => token.user)
  passwordResetTokens?: Relation<PasswordResetToken[]>;
}
