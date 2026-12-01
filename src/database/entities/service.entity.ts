import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Appointment } from './appointment.entity.js';
import { Doctor } from './doctor.entity.js';

/**
 * Prestation médicale proposée par un médecin approuvé.
 */
@Entity({ name: 'services' })
@Index('idx_services_doctor_id', ['doctorId'])
@Unique('uq_services_id_doctor_id', ['id', 'doctorId'])
@Check('chk_services_duration_positive', '"duration" > 0')
@Check('chk_services_price_non_negative', '"price" >= 0')
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'doctorId', type: 'uuid' })
  doctorId: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'integer' })
  duration: number;

  /** Prix entier en FCFA. */
  @Column({ type: 'integer' })
  price: number;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.services, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'doctorId', foreignKeyConstraintName: 'fk_services_doctor' })
  doctor?: Relation<Doctor>;

  @OneToMany(() => Appointment, (appointment) => appointment.service)
  appointments?: Relation<Appointment[]>;
}
