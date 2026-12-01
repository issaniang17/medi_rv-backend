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
import { DayOfWeek } from '../enums/index.js';
import { Doctor } from './doctor.entity.js';

/**
 * Plage horaire hebdomadaire habituelle d'un médecin ([startTime, endTime)).
 */
@Entity({ name: 'doctor_availabilities' })
@Index('idx_doctor_availabilities_doctor_day', ['doctorId', 'day'])
@Index('ex_doctor_availabilities_no_overlap', { synchronize: false })
@Check('chk_doctor_availabilities_day', `"day" IN ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday')`)
@Check('chk_doctor_availabilities_time_order', '"startTime" < "endTime"')
export class DoctorAvailability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'doctorId', type: 'uuid' })
  doctorId: string;

  @Column({ type: 'varchar', length: 15 })
  day: DayOfWeek;

  @Column({ name: 'startTime', type: 'time' })
  startTime: string;

  @Column({ name: 'endTime', type: 'time' })
  endTime: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Doctor, (doctor) => doctor.availabilities, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'doctorId',
    foreignKeyConstraintName: 'fk_doctor_availabilities_doctor',
  })
  doctor?: Relation<Doctor>;
}
