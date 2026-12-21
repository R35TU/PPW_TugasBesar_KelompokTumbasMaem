import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString } from 'class-validator';
import { lowerTrimTransform } from '../../common/utils/sanitize.util';

export class LoginDto {
  @ApiProperty({ example: 'konsultan', description: 'Username atau email pengguna' })
  @IsString()
  @IsNotEmpty({ message: 'Username atau email wajib diisi.' })
  @Transform(lowerTrimTransform)
  username: string;

  @ApiProperty({ example: 'password123' })
  @IsString()
  @IsNotEmpty({ message: 'Password wajib diisi.' })
  password: string;
}
