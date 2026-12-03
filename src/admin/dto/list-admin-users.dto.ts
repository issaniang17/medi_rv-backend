import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { UserRole } from '../../database/enums/index.js';

function getRawValue(obj: unknown, key: string): unknown {
  if (!obj || typeof obj !== 'object') {
    return undefined;
  }
  return (obj as Record<string, unknown>)[key];
}

function trimQueryValue(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim() || undefined;
}

export class ListAdminUsersDto {
  @IsOptional()
  @Transform(({ value }) => trimQueryValue(value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @Transform(({ obj, key }) => {
    const rawValue = getRawValue(obj, key);
    if (rawValue === 'true') {
      return true;
    }
    if (rawValue === 'false') {
      return false;
    }
    return rawValue;
  })
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
