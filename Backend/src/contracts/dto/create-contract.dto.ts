import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { trimTransform } from '../../common/utils/sanitize.util';
import { ContractStatus } from '../contract-status.enum';

export class CreateContractDto {
  @ApiProperty({ example: 'PEMELIHARAAN BERKALA JL. MT HARYONO' })
  @IsString()
  @IsNotEmpty({ message: 'Nama kontrak wajib diisi.' })
  @MinLength(3, { message: 'Nama kontrak minimal 3 karakter.' })
  @MaxLength(150)
  @Transform(trimTransform)
  name: string;

  @ApiProperty({ example: 'Pengawasan Teknis' })
  @IsString()
  @IsNotEmpty({ message: 'Jenis kegiatan wajib diisi.' })
  @MaxLength(100)
  @Transform(trimTransform)
  activityType: string;

  @ApiProperty({ example: '000.3.3/1128/KONST/BM/X/2026' })
  @IsString()
  @IsNotEmpty({ message: 'Nomor SPK wajib diisi.' })
  @MinLength(3)
  @MaxLength(60)
  @Transform(trimTransform)
  spkNumber: string;

  @ApiProperty({ example: '000.3.3/1128/KONST/BM/X/2026' })
  @IsString()
  @IsNotEmpty({ message: 'Nomor SPMK wajib diisi.' })
  @MinLength(3)
  @MaxLength(60)
  @Transform(trimTransform)
  spmkNumber: string;

  @ApiProperty({ example: '2026-10-20', description: 'Tanggal mulai kontrak (ISO 8601)' })
  @IsDateString({}, { message: 'Tanggal mulai tidak valid.' })
  startDate: string;

  @ApiProperty({ example: '2027-01-18', description: 'Tanggal selesai kontrak (ISO 8601)' })
  @IsDateString({}, { message: 'Tanggal selesai tidak valid.' })
  endDate: string;

  @ApiProperty({ example: 2450000000 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Nilai kontrak harus berupa angka.' })
  @IsPositive({ message: 'Nilai kontrak harus lebih besar dari 0.' })
  contractValue: number;

  @ApiProperty({ example: 'APBD Kab. Purbalingga' })
  @IsString()
  @IsNotEmpty({ message: 'Sumber dana wajib diisi.' })
  @MaxLength(120)
  @Transform(trimTransform)
  fundingSource: string;

  @ApiPropertyOptional({ example: 'Pengawasan teknis pemeliharaan berkala 3 ruas jalan.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(trimTransform)
  description?: string;

  @ApiPropertyOptional({ enum: ContractStatus, default: ContractStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ContractStatus, { message: 'Status harus ACTIVE atau COMPLETED.' })
  status?: ContractStatus;

  @ApiProperty({ example: 'b8f0e2c4-1a2b-4c3d-9e8f-1234567890ab' })
  @IsString()
  @IsNotEmpty({ message: 'Akun Dinas wajib dipilih.' })
  @Transform(trimTransform)
  dinasId: string;
}
