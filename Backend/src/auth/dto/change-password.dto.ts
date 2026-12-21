import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'password123' })
  @IsString()
  @IsNotEmpty({ message: 'Password saat ini wajib diisi.' })
  currentPassword: string;

  @ApiProperty({ example: 'PasswordBaru123' })
  @IsString()
  @MinLength(8, { message: 'Password baru minimal 8 karakter.' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password baru harus mengandung minimal 1 huruf dan 1 angka.',
  })
  newPassword: string;
}
