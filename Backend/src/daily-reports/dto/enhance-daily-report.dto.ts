import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { sanitizeTextTransform } from '../html-sanitize.util';

export class EnhanceDailyReportItemDto {
  @ApiProperty({ example: 'Laston Lapis Aus (AC-WC)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  @Transform(sanitizeTextTransform)
  description: string;

  @ApiProperty({ example: 'ton' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  @Transform(sanitizeTextTransform)
  unit: string;

  @ApiProperty({ example: 42.5, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0, { message: 'actualVolume tidak boleh negatif.' })
  actualVolume: number;

  @ApiPropertyOptional({ example: 'Suhu hampar 142 C' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(sanitizeTextTransform)
  notes?: string;
}

export class EnhanceDailyReportDto {
  @ApiPropertyOptional({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'ID kegiatan opsional untuk konteks tambahan',
  })
  @IsOptional()
  @IsUUID('4')
  activityId?: string;

  @ApiProperty({ example: 'RUAS 1: JL. MT HARYONO STA 0+000 - 1+200' })
  @IsString()
  @IsNotEmpty({ message: 'Nama kegiatan wajib diisi.' })
  @MaxLength(250)
  @Transform(sanitizeTextTransform)
  activityName: string;

  @ApiProperty({ example: '2026-11-12' })
  @IsDateString({}, { message: 'reportDate harus berupa tanggal ISO yang valid.' })
  reportDate: string;

  @ApiProperty({ example: 'STA 0+200 - 0+500' })
  @IsString()
  @IsNotEmpty({ message: 'Lokasi/STA wajib diisi.' })
  @MaxLength(200)
  @Transform(sanitizeTextTransform)
  locationSta: string;

  @ApiProperty({ example: 'Cerah Berawan' })
  @IsString()
  @IsNotEmpty({ message: 'Kondisi cuaca wajib diisi.' })
  @MaxLength(100)
  @Transform(sanitizeTextTransform)
  weatherCondition: string;

  @ApiProperty({
    example: 'tadi siang gelar aspal ac wc 42 ton terus sore gerimis jd stop dulu',
  })
  @IsString()
  @IsNotEmpty({ message: 'Ringkasan pekerjaan mentah wajib diisi.' })
  @MaxLength(4000)
  @Transform(sanitizeTextTransform)
  workSummary: string;

  @ApiPropertyOptional({ example: 'Gerimis pukul 15.30 WIB, dump truck sempat antre.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(sanitizeTextTransform)
  issues?: string;

  @ApiPropertyOptional({ type: [EnhanceDailyReportItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EnhanceDailyReportItemDto)
  workItems?: EnhanceDailyReportItemDto[];
}
