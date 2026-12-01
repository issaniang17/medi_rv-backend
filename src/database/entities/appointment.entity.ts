import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { AppointmentStatus } from '../enums/index.js';
import { Doctor } from './doctor.entity.js';
import { Service } from './service.entity.js';
import { User } from './user.entity.js';

/**
 * Rendez-vous réel réservé par un patient pour un service médical ([startTime, endTime)).
 */
@Entity({ name: 'appointments' })
@Index('idx_appointments_doctor_date_status', ['doctorId', 'date', 'status'])
@Index('idx_appointments_patient_status', ['patientId', 'status'])
@Index('ex_appointments_doctor_no_overlap', { synchronize: false })
@Check('chk_appointments_time_order', '"startTime" < "endTime"')
@Check('chk_appointments_price_non_negative', '"priceAtBooking" >= 0')
export class Appointment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patientId', type: 'uuid' })
  patientId: string;

  @Column({ name: 'doctorId', type: 'uuid' })
  doctorId: string;

  @Column({ name: 'serviceId', type: 'uuid' })
  serviceId: string;

  @Column({ type: 'date' })
  date: string;

  @Column({ name: 'startTime', type: 'time' })
  startTime: string;

  @Column({ name: 'endTime', type: 'time' })
  endTime: string;

  /** Tarif historique entier en FCFA. */
  @Column({ name: 'priceAtBooking', type: 'integer' })
  priceAtBooking: number;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'enum', enum: AppointmentStatus, default: AppointmentStatus.PENDING })
  status: AppointmentStatus;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => User, (user) => user.appointments, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patientId', foreignKeyConstraintName: 'fk_appointments_patient' })
  patient?: Relation<User>;

  @ManyToOne(() => Doctor, (doctor) => doctor.appointments, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'doctorId', foreignKeyConstraintName: 'fk_appointments_doctor' })
  doctor?: Relation<Doctor>;

  @ManyToOne(() => Service, (service) => service.appointments, { onDelete: 'RESTRICT' })
  @JoinColumn([
    {
      name: 'doctorId',
      referencedColumnName: 'doctorId',
      foreignKeyConstraintName: 'fk_appointments_doctor_service',
    },
    { name: 'serviceId', referencedColumnName: 'id' },
  ])
  service?: Relation<Service>;
}
