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
import { Doctor } from './doctor.entity.js';

/**
 * Absence exceptionnelle d'un médecin à une date donnée (journée entière ou plage [startTime, endTime)).
 */
@Entity({ name: 'doctor_unavailabilities' })
@Index('idx_doctor_unavailabilities_doctor_date', ['doctorId', 'date'])
@Index('ex_doctor_unavailabilities_no_overlap', { synchronize: false })
@Check(
  'chk_doctor_unavailabilities_full_day_or_range',
  `("isFullDay" = true AND "startTime" IS NULL AND "endTime" IS NULL) OR ("isFullDay" = false AND "startTime" IS NOT NULL AND "endTime" IS NOT NULL AND "startTime" < "endTime")`,
)
export class DoctorUnavailability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'doctorId', type: 'uuid' })
  doctorId: string;

  @Column({ type: 'date' })
  date: string;

  @Column({ name: 'isFullDay', type: 'boolean', default: false })
  isFullDay: boolean;

  @Column({ name: 'startTime', type: 'time', nullable: true })
  startTime: string | null;

  @Column({ name: 'endTime', type: 'time', nullable: true })
  endTime: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.unavailabilities, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'doctorId',
    foreignKeyConstraintName: 'fk_doctor_unavailabilities_doctor',
  })
  doctor?: Relation<Doctor>;
}
