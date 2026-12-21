import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { toSafeUser } from '../common/utils/sanitize.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly usersService: UsersService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string) {
    const identifier = dto.username.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: identifier }, { email: identifier }],
      },
    });

    if (!user) {
      throw new UnauthorizedException('Username atau password salah.');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Akun Anda sedang dinonaktifkan oleh Admin.');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Username atau password salah.');
    }

    const payload = {
      sub: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    };

    const token = await this.jwtService.signAsync(payload);

    await this.auditLogsService.record({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'LOGIN',
      entityType: 'AUTH',
      entityId: user.id,
      title: 'Login Berhasil',
      description: `${user.fullName} (${user.role}) masuk ke sistem SAKA-REP.`,
      ipAddress,
    });

    return {
      success: true,
      message: 'Login berhasil.',
      data: {
        token,
        accessToken: token,
        user: toSafeUser(user),
      },
    };
  }

  async register(dto: CreateUserDto, actor: JwtUserPayload) {
    return this.usersService.create(dto, actor, 'REGISTER');
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Profil pengguna tidak ditemukan.');
    }
    return {
      success: true,
      data: toSafeUser(user),
    };
  }

  async updateMe(userId: string, dto: UpdateProfileDto) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException('Profil pengguna tidak ditemukan.');
    }

    if (dto.email && dto.email !== existing.email) {
      const taken = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (taken) {
        throw new ConflictException(`Email "${dto.email}" sudah digunakan.`);
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.companyOrAgency !== undefined
          ? { companyOrAgency: dto.companyOrAgency }
          : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
      },
    });

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    if (dto.fullName !== undefined && dto.fullName !== existing.fullName) {
      changes.push({ parameter: 'fullName', oldValue: existing.fullName, newValue: dto.fullName });
    }
    if (dto.email !== undefined && dto.email !== existing.email) {
      changes.push({ parameter: 'email', oldValue: existing.email, newValue: dto.email });
    }

    await this.auditLogsService.record({
      actorId: updated.id,
      actorName: updated.fullName,
      actorRole: updated.role,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: updated.id,
      title: 'Pembaruan Profil Sendiri',
      description: `${updated.fullName} memperbarui informasi profilnya.`,
      changes,
    });

    return {
      success: true,
      message: 'Profil berhasil diperbarui.',
      data: toSafeUser(updated),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('Pengguna tidak ditemukan.');
    }

    const isCurrentValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new BadRequestException('Password saat ini tidak sesuai.');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Password baru tidak boleh sama dengan password saat ini.',
      );
    }

    const newHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    await this.auditLogsService.record({
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'CHANGE_PASSWORD',
      entityType: 'AUTH',
      entityId: user.id,
      title: 'Perubahan Password',
      description: `${user.fullName} memperbarui password akunnya.`,
    });

    return {
      success: true,
      message: 'Password berhasil diubah.',
    };
  }
}
