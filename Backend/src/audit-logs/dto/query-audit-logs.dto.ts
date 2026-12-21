import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { trimTransform } from '../../common/utils/sanitize.util';

export class QueryAuditLogsDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ example: 'LOGIN' })
  @IsOptional()
  @IsString()
  @Transform(trimTransform)
  action?: string;

  @ApiPropertyOptional({ example: 'USER' })
  @IsOptional()
  @IsString()
  @Transform(trimTransform)
  entityType?: string;

  @ApiPropertyOptional({ example: 'konsultan' })
  @IsOptional()
  @IsString()
  @Transform(trimTransform)
  search?: string;
}
