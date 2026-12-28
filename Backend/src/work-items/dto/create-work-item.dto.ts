import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { trimTransform } from '../../common/utils/sanitize.util';

export class CreateWorkItemDto {
  @ApiPropertyOptional({ example: 'Divisi 6 - Perkerasan Aspal' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trimTransform)
  divisionName?: string;

  @ApiPropertyOptional({ example: '6.3.(5a)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  @Transform(trimTransform)
  paymentCode?: string;

  @ApiProperty({ example: 'Laston Lapis Aus (AC-WC)' })
  @IsString()
  @IsNotEmpty({ message: 'Uraian pekerjaan wajib diisi.' })
  @MinLength(2, { message: 'Uraian pekerjaan minimal 2 karakter.' })
  @MaxLength(250)
  @Transform(trimTransform)
  description: string;

  @ApiProperty({ example: 'ton' })
  @IsString()
  @IsNotEmpty({ message: 'Satuan wajib diisi.' })
  @MaxLength(30)
  @Transform(trimTransform)
  unit: string;

  @ApiProperty({ example: 600, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Target volume harus berupa angka.' })
  @Min(0, { message: 'Target volume tidak boleh negatif.' })
  targetVolume: number;

  @ApiProperty({ example: 1600000, minimum: 0 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Harga satuan harus berupa angka.' })
  @Min(0, { message: 'Harga satuan tidak boleh negatif.' })
  unitPrice: number;
}
