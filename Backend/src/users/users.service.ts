import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { toSafeUser } from '../common/utils/sanitize.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const where: Prisma.UserWhereInput = {};

    if (query.role) where.role = query.role;
    if (typeof query.isActive === 'boolean') where.isActive = query.isActive;
    if (query.search) {
      where.OR = [
        { fullName: { contains: query.search } },
        { username: { contains: query.search } },
        { email: { contains: query.search } },
        { companyOrAgency: { contains: query.search } },
      ];
    }

    const [users, totalItems] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      success: true,
      data: users.map(toSafeUser),
      meta: {
        currentPage: page,
        perPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Pengguna tidak ditemukan.');
    return { success: true, data: toSafeUser(user) };
  }

  async create(
    dto: CreateUserDto,
    actor?: JwtUserPayload,
    action: 'CREATE' | 'REGISTER' = 'CREATE',
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username: dto.username }, { email: dto.email }] },
    });
    if (existing) {
      const field = existing.username === dto.username ? 'Username' : 'Email';
      throw new ConflictException(`${field} sudah digunakan.`);
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
        companyOrAgency: dto.companyOrAgency,
        role: dto.role,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditLogsService.record({
      actorId: actor?.id ?? null,
      actorName: actor?.fullName ?? 'System',
      actorRole: actor?.role ?? 'ADMIN',
      action,
      entityType: 'USER',
      entityId: created.id,
      title: `${action === 'REGISTER' ? 'Registrasi' : 'Pembuatan'} Akun: ${created.username}`,
      description: `Admin menambahkan akun ${created.fullName} (${created.role}).`,
      changes: [
        { parameter: 'username', oldValue: '-', newValue: created.username },
        { parameter: 'role', oldValue: '-', newValue: created.role },
      ],
    });

    return {
      success: true,
      message: 'Akun pengguna berhasil dibuat.',
      data: toSafeUser(created),
    };
  }

  async update(id: string, dto: UpdateUserDto, actor: JwtUserPayload) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Pengguna tidak ditemukan.');

    if (dto.username && dto.username !== existing.username) {
      const taken = await this.prisma.user.findUnique({ where: { username: dto.username } });
      if (taken) throw new ConflictException('Username sudah digunakan.');
    }
    if (dto.email && dto.email !== existing.email) {
      const taken = await this.prisma.user.findUnique({ where: { email: dto.email } });
      if (taken) throw new ConflictException('Email sudah digunakan.');
    }
    if (id === actor.id && dto.isActive === false) {
      throw new BadRequestException('Admin tidak dapat menonaktifkan akunnya sendiri.');
    }

    const updateData: Prisma.UserUpdateInput = {
      ...(dto.username !== undefined ? { username: dto.username } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.companyOrAgency !== undefined ? { companyOrAgency: dto.companyOrAgency } : {}),
      ...(dto.role !== undefined ? { role: dto.role } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      ...(dto.password ? { passwordHash: await bcrypt.hash(dto.password, 10) } : {}),
    };

    const updated = await this.prisma.user.update({ where: { id }, data: updateData });

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    if (dto.fullName !== undefined && dto.fullName !== existing.fullName) {
      changes.push({ parameter: 'fullName', oldValue: existing.fullName, newValue: dto.fullName });
    }
    if (dto.role !== undefined && dto.role !== existing.role) {
      changes.push({ parameter: 'role', oldValue: existing.role, newValue: dto.role });
    }
    if (dto.isActive !== undefined && dto.isActive !== existing.isActive) {
      changes.push({
        parameter: 'isActive',
        oldValue: String(existing.isActive),
        newValue: String(dto.isActive),
      });
    }

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: updated.id,
      title: `Pembaruan Akun: ${updated.username}`,
      description: `Admin memperbarui data akun ${updated.fullName}.`,
      changes,
    });

    return {
      success: true,
      message: 'Data pengguna berhasil diperbarui.',
      data: toSafeUser(updated),
    };
  }

  async remove(id: string, actor: JwtUserPayload) {
    if (id === actor.id) {
      throw new BadRequestException('Tidak dapat menghapus akun yang sedang digunakan.');
    }
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Pengguna tidak ditemukan.');

    await this.prisma.user.delete({ where: { id } });
    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE',
      entityType: 'USER',
      entityId: id,
      title: `Penghapusan Akun: ${existing.username}`,
      description: `Admin menghapus akun ${existing.fullName} (${existing.role}).`,
      changes: [
        { parameter: 'username', oldValue: existing.username, newValue: '-' },
        { parameter: 'role', oldValue: existing.role, newValue: '-' },
      ],
    });

    return { success: true, message: 'Akun pengguna berhasil dihapus.', data: { id } };
  }
}
