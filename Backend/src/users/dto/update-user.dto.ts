import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum';
import { lowerTrimTransform, trimTransform } from '../../common/utils/sanitize.util';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'konsultan_budi' })
  @IsOptional()
  @IsString()
  @MinLength(4)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username hanya boleh berisi huruf, angka, dan underscore (_).',
  })
  @Transform(lowerTrimTransform)
  username?: string;

  @ApiPropertyOptional({ example: 'budi@tatasaka.id' })
  @IsOptional()
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @Transform(lowerTrimTransform)
  email?: string;

  @ApiPropertyOptional({ example: 'PasswordBaru123' })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password harus mengandung minimal 1 huruf dan 1 angka.',
  })
  password?: string;

  @ApiPropertyOptional({ example: 'Budi Santoso, MT' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trimTransform)
  fullName?: string;

  @ApiPropertyOptional({ example: '081234567890' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trimTransform)
  phone?: string;

  @ApiPropertyOptional({ example: 'DPUPR Kab. Purbalingga' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trimTransform)
  companyOrAgency?: string;

  @ApiPropertyOptional({ enum: Role })
  @IsOptional()
  @IsEnum(Role, { message: 'Role harus ADMIN, KONSULTAN, atau DINAS.' })
  role?: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
