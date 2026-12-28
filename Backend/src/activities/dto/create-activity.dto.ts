import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimTransform } from '../../common/utils/sanitize.util';
import { ActivityStatus } from '../activity-status.enum';

export class CreateActivityDto {
  @ApiProperty({ example: 'RUAS 1: JL. MT HARYONO STA 0+000 - 1+200' })
  @IsString()
  @IsNotEmpty({ message: 'Nama kegiatan wajib diisi.' })
  @MinLength(3, { message: 'Nama kegiatan minimal 3 karakter.' })
  @MaxLength(150)
  @Transform(trimTransform)
  name: string;

  @ApiProperty({ example: 'Kec. Purbalingga, Kab. Purbalingga' })
  @IsString()
  @IsNotEmpty({ message: 'Lokasi kegiatan wajib diisi.' })
  @MaxLength(150)
  @Transform(trimTransform)
  location: string;

  @ApiProperty({ example: 'PT. BUMI REJEKI ABADI' })
  @IsString()
  @IsNotEmpty({ message: 'Nama kontraktor pelaksana wajib diisi.' })
  @MaxLength(150)
  @Transform(trimTransform)
  contractorName: string;

  @ApiProperty({ example: '2026-10-20', description: 'Tanggal mulai kegiatan (ISO 8601)' })
  @IsDateString({}, { message: 'Tanggal mulai kegiatan tidak valid.' })
  startDate: string;

  @ApiProperty({ example: '2027-01-10', description: 'Tanggal selesai kegiatan (ISO 8601)' })
  @IsDateString({}, { message: 'Tanggal selesai kegiatan tidak valid.' })
  endDate: string;

  @ApiPropertyOptional({ example: 1200000000, minimum: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Nilai kegiatan harus berupa angka.' })
  @Min(0, { message: 'Nilai kegiatan tidak boleh negatif.' })
  contractValue?: number;

  @ApiPropertyOptional({ enum: ActivityStatus, default: ActivityStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ActivityStatus, { message: 'Status harus ACTIVE atau COMPLETED.' })
  status?: ActivityStatus;
}
