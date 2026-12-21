import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { lowerTrimTransform, trimTransform } from '../../common/utils/sanitize.util';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'CV. Tata Saka Consultant' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trimTransform)
  fullName?: string;

  @ApiPropertyOptional({ example: 'konsultan@tatasakaconsultant.id' })
  @IsOptional()
  @IsEmail({}, { message: 'Format email tidak valid.' })
  @Transform(lowerTrimTransform)
  email?: string;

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

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Transform(trimTransform)
  avatarUrl?: string;
}
