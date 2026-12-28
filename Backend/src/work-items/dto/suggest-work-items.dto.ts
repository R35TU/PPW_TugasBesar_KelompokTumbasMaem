import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { trimTransform } from '../../common/utils/sanitize.util';

export class SuggestWorkItemsDto {
  @ApiPropertyOptional({
    example: 'Fokus pada perbaikan drainase dan overlay aspal AC-WC sepanjang 1.2 km',
    description: 'Catatan tambahan opsional untuk membantu Gemini menyarankan item RKK',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(trimTransform)
  additionalContext?: string;
}
