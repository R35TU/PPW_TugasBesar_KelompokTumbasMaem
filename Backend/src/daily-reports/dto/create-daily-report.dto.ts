import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DailyReportStatus } from '../daily-report-status.enum';
import { sanitizeTextTransform } from '../html-sanitize.util';

export class DailyReportWorkItemInputDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'ID item pekerjaan (WorkItem) yang harus berasal dari kegiatan ini',
  })
  @IsUUID('4', { message: 'workItemId harus berupa UUID v4 yang valid.' })
  workItemId: string;

  @ApiProperty({
    example: 25.5,
    minimum: 0,
    description: 'Volume realisasi harian (tidak boleh negatif)',
  })
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 4 },
    { message: 'actualVolume harus berupa angka yang valid.' },
  )
  @Min(0, { message: 'actualVolume tidak boleh negatif.' })
  actualVolume: number;

  @ApiPropertyOptional({
    example: 'Pekerjaan selesai di sisi kiri bahu jalan.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(sanitizeTextTransform)
  notes?: string;
}

export class CreateDailyReportDto {
  @ApiProperty({
    example: '2026-11-12',
    description: 'Tanggal laporan (format ISO YYYY-MM-DD), wajib di dalam periode kegiatan',
  })
  @IsDateString(
    {},
    { message: 'reportDate harus berupa tanggal ISO yang valid (contoh: 2026-11-12).' },
  )
  reportDate: string;

  @ApiProperty({
    example: 'STA 0+200 - 0+500',
    description: 'Lokasi atau segmen STA pekerjaan',
  })
  @IsString()
  @IsNotEmpty({ message: 'Lokasi/STA wajib diisi.' })
  @MaxLength(200)
  @Transform(sanitizeTextTransform)
  locationSta: string;

  @ApiProperty({
    example: 'Cerah',
    description: 'Kondisi cuaca saat pelaksanaan pekerjaan',
  })
  @IsString()
  @IsNotEmpty({ message: 'Kondisi cuaca wajib diisi.' })
  @MaxLength(100)
  @Transform(sanitizeTextTransform)
  weatherCondition: string;

  @ApiProperty({
    example: 'Penghamparan dan pemadatan Laston Lapis Aus (AC-WC) sepanjang 300 m.',
    description: 'Ringkasan pekerjaan harian (disanitasi dari tag HTML/XSS)',
  })
  @IsString()
  @IsNotEmpty({ message: 'Ringkasan pekerjaan wajib diisi.' })
  @MinLength(5, { message: 'Ringkasan pekerjaan minimal 5 karakter.' })
  @MaxLength(4000)
  @Transform(sanitizeTextTransform)
  workSummary: string;

  @ApiPropertyOptional({
    example: 'Hujan ringan mulai pukul 15.30 WIB sehingga penghamparan dihentikan sementara.',
    description: 'Kendala atau kejadian khusus lapangan (disanitasi dari HTML/XSS)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(sanitizeTextTransform)
  issues?: string;

  @ApiPropertyOptional({
    example: 'Pastikan suhu hampar AC-WC minimal 135 C dan lindungi tepi hamparan dari genangan.',
    description: 'Instruksi konsultan pengawas (disanitasi dari HTML/XSS)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(sanitizeTextTransform)
  consultantInstruction?: string;

  @ApiPropertyOptional({
    example: 'Catatan hasil analisis AI yang diterapkan pengguna.',
    description: 'Catatan tambahan hasil AI yang disetujui konsultan (opsional)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  @Transform(sanitizeTextTransform)
  aiEnhancedNotes?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/foto-lapangan/sta-200.jpg',
    description: 'URL foto dokumentasi lapangan (opsional, http/https)',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  })
  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'photoUrl harus berupa URL http/https yang valid.' },
  )
  @MaxLength(1000)
  photoUrl?: string;

  @ApiPropertyOptional({
    enum: DailyReportStatus,
    default: DailyReportStatus.DRAFT,
  })
  @IsOptional()
  @IsEnum(DailyReportStatus)
  status?: DailyReportStatus;

  @ApiProperty({
    type: [DailyReportWorkItemInputDto],
    description: 'Daftar realisasi volume per WorkItem kegiatan',
  })
  @IsArray({ message: 'items harus berupa array realisasi item pekerjaan.' })
  @ValidateNested({ each: true })
  @Type(() => DailyReportWorkItemInputDto)
  items: DailyReportWorkItemInputDto[];
}
