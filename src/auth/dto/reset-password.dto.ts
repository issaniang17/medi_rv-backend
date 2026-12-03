import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(1024)
  newPassword: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1024)
  confirmPassword: string;
}
