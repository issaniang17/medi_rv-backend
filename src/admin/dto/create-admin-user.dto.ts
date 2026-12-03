import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { UserGender, UserRole } from '../../database/enums/index.js';

export class CreateAdminUserDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsEmail()
  @MaxLength(150)
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  @MinLength(1)
  @MaxLength(30)
  phone: string;

  @IsEnum(UserRole)
  role: UserRole;

  @IsOptional()
  @IsEnum(UserGender)
  gender?: UserGender;

  @ValidateIf((input: CreateAdminUserDto) => input.role === UserRole.DOCTOR)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  specialty?: string;

  @ValidateIf((input: CreateAdminUserDto) => input.role === UserRole.DOCTOR)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  professionalNumber?: string;

  @ValidateIf((input: CreateAdminUserDto) => input.role === UserRole.DOCTOR)
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  address?: string;

  @ValidateIf((input: CreateAdminUserDto) => input.role === UserRole.DOCTOR)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  city?: string;

  @ValidateIf((input: CreateAdminUserDto) => input.role === UserRole.DOCTOR)
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  establishmentName?: string;
}
