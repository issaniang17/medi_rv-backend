import { Transform } from 'class-transformer';
import {
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { DoctorStatus } from '../../database/enums/index.js';

export class UpdateDoctorApplicationStatusDto {
  @IsIn([DoctorStatus.APPROVED, DoctorStatus.REJECTED])
  status: DoctorStatus.APPROVED | DoctorStatus.REJECTED;

  @ValidateIf(
    (input: UpdateDoctorApplicationStatusDto) =>
      input.status === DoctorStatus.REJECTED,
  )
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  rejectionReason?: string;
}
