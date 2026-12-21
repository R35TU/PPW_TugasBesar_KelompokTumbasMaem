import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Role } from '../../common/enums/role.enum';
import { lowerTrimTransform, trimTransform } from '../../common/utils/sanitize.util';

export class CreateUserDto {
  @ApiProperty({ example: 'konsultan_budi' })
  @IsString()
  @IsNotEmpty()
  @MinLength(4)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9_]+$/, {
    message: 'Username hanya boleh berisi huruf, angka, dan underscore (_).',
  })
  @Transform(lowerTrimTransform)
  username: string;

  @ApiProperty({ example: 'budi@tatasaka.id' })
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @Transform(lowerTrimTransform)
  email: string;

  @ApiProperty({ example: 'Password123' })
  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password harus mengandung minimal 1 huruf dan 1 angka.',
  })
  password: string;

  @ApiProperty({ example: 'Budi Santoso, ST' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Transform(trimTransform)
  fullName: string;

  @ApiPropertyOptional({ example: '081234567890' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trimTransform)
  phone?: string;

  @ApiPropertyOptional({ example: 'CV. Tata Saka Consultant' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @Transform(trimTransform)
  companyOrAgency?: string;

  @ApiProperty({ enum: Role, example: Role.KONSULTAN })
  @IsEnum(Role, { message: 'Role harus ADMIN, KONSULTAN, atau DINAS.' })
  role: Role;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
