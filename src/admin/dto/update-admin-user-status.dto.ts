import { Transform } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export class UpdateAdminUserStatusDto {
  @Transform(({ obj, key }) => {
    if (!obj || typeof obj !== 'object') {
      return undefined;
    }
    return (obj as Record<string, unknown>)[key];
  })
  @IsBoolean()
  isActive: boolean;
}
