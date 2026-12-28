import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { DailyReportStatus } from '../daily-report-status.enum';

export class QueryDailyReportsDto {
  @ApiPropertyOptional({
    example: '2026-10-20',
    description: 'Filter tanggal laporan mulai dari (inklusif, ISO YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Filter from harus berupa tanggal ISO yang valid.' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'Filter tanggal laporan sampai dengan (inklusif, ISO YYYY-MM-DD)',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Filter to harus berupa tanggal ISO yang valid.' })
  to?: string;

  @ApiPropertyOptional({ enum: DailyReportStatus })
  @IsOptional()
  @IsEnum(DailyReportStatus)
  status?: DailyReportStatus;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100, { message: 'limit maksimal adalah 100.' })
  limit?: number = 20;
}
