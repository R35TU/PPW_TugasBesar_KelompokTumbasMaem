import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DailyReportStatus } from '../daily-report-status.enum';
import { sanitizeTextTransform } from '../html-sanitize.util';
import { DailyReportWorkItemInputDto } from './create-daily-report.dto';

export class UpdateDailyReportDto {
  @ApiPropertyOptional({ example: '2026-11-12' })
  @IsOptional()
  @IsDateString(
    {},
    { message: 'reportDate harus berupa tanggal ISO yang valid (contoh: 2026-11-12).' },
  )
  reportDate?: string;

  @ApiPropertyOptional({ example: 'STA 0+200 - 0+550' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(sanitizeTextTransform)
  locationSta?: string;

  @ApiPropertyOptional({ example: 'Berawan' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(sanitizeTextTransform)
  weatherCondition?: string;

  @ApiPropertyOptional({
    example: 'Pembaruan ringkasan penghamparan AC-WC sepanjang 350 m.',
  })
  @IsOptional()
  @IsString()
  @MinLength(5, { message: 'Ringkasan pekerjaan minimal 5 karakter.' })
  @MaxLength(4000)
  @Transform(sanitizeTextTransform)
  workSummary?: string;

  @ApiPropertyOptional({ example: 'Tidak ada kendala tambahan.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(sanitizeTextTransform)
  issues?: string;

  @ApiPropertyOptional({
    example: 'Lanjutkan uji kepadatan lapangan sesuai jadwal.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(sanitizeTextTransform)
  consultantInstruction?: string;

  @ApiPropertyOptional({ example: 'Catatan draf AI yang sudah disesuaikan.' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  @Transform(sanitizeTextTransform)
  aiEnhancedNotes?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/foto-lapangan/sta-200-rev.jpg',
    description: 'Kirim string kosong untuk menghapus photoUrl',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'photoUrl harus berupa URL http/https yang valid.' },
  )
  @MaxLength(1000)
  photoUrl?: string | null;

  @ApiPropertyOptional({ enum: DailyReportStatus })
  @IsOptional()
  @IsEnum(DailyReportStatus)
  status?: DailyReportStatus;

  @ApiPropertyOptional({
    type: [DailyReportWorkItemInputDto],
    description:
      'Jika dikirim, menggantikan seluruh baris realisasi item laporan secara atomik',
  })
  @IsOptional()
  @IsArray({ message: 'items harus berupa array realisasi item pekerjaan.' })
  @ValidateNested({ each: true })
  @Type(() => DailyReportWorkItemInputDto)
  items?: DailyReportWorkItemInputDto[];
}
