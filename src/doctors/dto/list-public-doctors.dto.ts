import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

function trimQueryValue(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  return value.trim() || undefined;
}

export class ListPublicDoctorsDto {
  @IsOptional()
  @Transform(({ value }) => trimQueryValue(value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @Transform(({ value }) => trimQueryValue(value))
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @Transform(({ value }) => trimQueryValue(value))
  @IsString()
  @MaxLength(100)
  specialty?: string;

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
