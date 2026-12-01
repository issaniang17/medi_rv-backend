import { IsEnum, IsOptional } from 'class-validator';
import { DoctorStatus } from '../../database/enums/index.js';

export class ListDoctorApplicationsDto {
  @IsOptional()
  @IsEnum(DoctorStatus)
  status?: DoctorStatus;
}
