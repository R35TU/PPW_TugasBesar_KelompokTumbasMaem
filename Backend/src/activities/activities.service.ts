import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ProgressCalculatorService } from '../work-items/progress-calculator.service';
import { ActivityStatus } from './activity-status.enum';
import { CreateActivityDto } from './dto/create-activity.dto';
import { QueryActivitiesDto } from './dto/query-activities.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';

const ACTIVITY_SELECT = {
  id: true,
  contractId: true,
  name: true,
  location: true,
  contractorName: true,
  startDate: true,
  endDate: true,
  contractValue: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  contract: {
    select: {
      id: true,
      name: true,
      spkNumber: true,
      activityType: true,
      startDate: true,
      endDate: true,
      status: true,
      dinasId: true,
      dinas: {
        select: {
          id: true,
          fullName: true,
          companyOrAgency: true,
        },
      },
    },
  },
  _count: {
    select: {
      workItems: true,
      dailyReports: true,
    },
  },
} satisfies Prisma.ActivitySelect;

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly progressCalculator: ProgressCalculatorService,
  ) {}

  private assertCanMutate(currentUser: JwtUserPayload) {
    if (currentUser.role !== Role.KONSULTAN) {
      throw new ForbiddenException(
        'Akses ditolak: hanya KONSULTAN yang dapat mengubah kegiatan.',
      );
    }
  }

  private assertDinasOwnership(
    contract: { dinasId: string | null },
    currentUser: JwtUserPayload,
  ) {
    if (currentUser.role === Role.DINAS && contract.dinasId !== currentUser.id) {
      throw new ForbiddenException(
        'Akses ditolak: kegiatan ini berada pada kontrak milik instansi lain.',
      );
    }
  }

  private toUtcDateOnlyKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private validateDatesAgainstContract(
    startDate: Date,
    endDate: Date,
    contractStartDate: Date,
    contractEndDate: Date,
  ) {
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestException('Tanggal kegiatan tidak valid.');
    }

    const startKey = this.toUtcDateOnlyKey(startDate);
    const endKey = this.toUtcDateOnlyKey(endDate);
    const contractStartKey = this.toUtcDateOnlyKey(contractStartDate);
    const contractEndKey = this.toUtcDateOnlyKey(contractEndDate);

    if (endKey < startKey) {
      throw new BadRequestException(
        'Tanggal selesai kegiatan tidak boleh lebih awal daripada tanggal mulai.',
      );
    }

    if (startKey < contractStartKey || endKey > contractEndKey) {
      throw new BadRequestException(
        `Periode kegiatan (${startKey} s.d. ${endKey}) harus berada di dalam periode kontrak (${contractStartKey} s.d. ${contractEndKey}).`,
      );
    }
  }

  private validateContractValue(value: number) {
    if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
      throw new BadRequestException('Nilai kegiatan tidak boleh negatif.');
    }
  }

  async findByContract(
    contractId: string,
    query: QueryActivitiesDto,
    currentUser: JwtUserPayload,
  ) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: { id: true, name: true, dinasId: true },
    });
    if (!contract) {
      throw new NotFoundException('Kontrak tidak ditemukan.');
    }
    this.assertDinasOwnership(contract, currentUser);

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ActivityWhereInput = { contractId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.search) {
      where.OR = [
        { name: { contains: query.search } },
        { location: { contains: query.search } },
        { contractorName: { contains: query.search } },
      ];
    }

    const [items, totalItems, contractProgress] = await Promise.all([
      this.prisma.activity.findMany({
        where,
        select: ACTIVITY_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.activity.count({ where }),
      this.progressCalculator.calculateContractProgressFromDb(contractId),
    ]);

    const enriched = items.map((item) => {
      const progress = contractProgress.activities[item.id];
      return {
        ...item,
        contractValue: this.progressCalculator.toNumber(item.contractValue),
        workItemsCount: item._count.workItems,
        dailyReportsCount: item._count.dailyReports,
        progressPercent: progress?.progressPercent ?? 0,
        totalRkkValue: progress?.totalValue ?? 0,
        totalWeightPercent: progress?.totalWeightPercent ?? 0,
      };
    });

    return {
      success: true,
      data: enriched,
      meta: {
        currentPage: page,
        perPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
        contractId: contract.id,
        contractProgressPercent: contractProgress.progressPercent,
      },
    };
  }

  async findOne(id: string, currentUser: JwtUserPayload) {
    const activity = await this.prisma.activity.findUnique({
      where: { id },
      select: ACTIVITY_SELECT,
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }
    this.assertDinasOwnership(activity.contract, currentUser);

    const progress = await this.progressCalculator.calculateActivityProgressFromDb(id);

    return {
      success: true,
      data: {
        ...activity,
        contractValue: this.progressCalculator.toNumber(activity.contractValue),
        workItemsCount: activity._count.workItems,
        dailyReportsCount: activity._count.dailyReports,
        progressPercent: progress.progressPercent,
        totalRkkValue: progress.totalValue,
        totalWeightPercent: progress.totalWeightPercent,
        workItems: progress.items,
      },
    };
  }

  async create(
    contractId: string,
    dto: CreateActivityDto,
    actor: JwtUserPayload,
  ) {
    this.assertCanMutate(actor);

    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: { id: true, name: true, startDate: true, endDate: true },
    });
    if (!contract) {
      throw new NotFoundException('Kontrak induk tidak ditemukan.');
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    this.validateDatesAgainstContract(
      startDate,
      endDate,
      contract.startDate,
      contract.endDate,
    );

    const contractValue = dto.contractValue ?? 0;
    this.validateContractValue(contractValue);

    const created = await this.prisma.activity.create({
      data: {
        contractId: contract.id,
        name: dto.name,
        location: dto.location,
        contractorName: dto.contractorName,
        startDate,
        endDate,
        contractValue,
        status: dto.status ?? ActivityStatus.ACTIVE,
      },
      select: ACTIVITY_SELECT,
    });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE',
      entityType: 'ACTIVITY',
      entityId: created.id,
      title: `Pembuatan Kegiatan: ${created.name}`,
      description: `Konsultan menambahkan kegiatan "${created.name}" pada kontrak ${contract.name}.`,
      changes: [
        { parameter: 'name', oldValue: '-', newValue: created.name },
        { parameter: 'location', oldValue: '-', newValue: created.location },
        { parameter: 'contractorName', oldValue: '-', newValue: created.contractorName },
      ],
    });

    return {
      success: true,
      message: 'Kegiatan berhasil ditambahkan.',
      data: {
        ...created,
        contractValue: this.progressCalculator.toNumber(created.contractValue),
        workItemsCount: created._count.workItems,
        dailyReportsCount: created._count.dailyReports,
        progressPercent: 0,
        totalRkkValue: 0,
        totalWeightPercent: 0,
      },
    };
  }

  async update(id: string, dto: UpdateActivityDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.activity.findUnique({
      where: { id },
      select: ACTIVITY_SELECT,
    });
    if (!existing) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }

    const nextStartDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const nextEndDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    this.validateDatesAgainstContract(
      nextStartDate,
      nextEndDate,
      existing.contract.startDate,
      existing.contract.endDate,
    );

    if (dto.contractValue !== undefined) {
      this.validateContractValue(dto.contractValue);
    }

    const updated = await this.prisma.activity.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.location !== undefined ? { location: dto.location } : {}),
        ...(dto.contractorName !== undefined ? { contractorName: dto.contractorName } : {}),
        ...(dto.startDate !== undefined ? { startDate: nextStartDate } : {}),
        ...(dto.endDate !== undefined ? { endDate: nextEndDate } : {}),
        ...(dto.contractValue !== undefined ? { contractValue: dto.contractValue } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      select: ACTIVITY_SELECT,
    });

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    const track = (parameter: string, oldValue: string, newValue: string) => {
      if (oldValue !== newValue) changes.push({ parameter, oldValue, newValue });
    };

    if (dto.name !== undefined) track('name', existing.name, updated.name);
    if (dto.location !== undefined) track('location', existing.location, updated.location);
    if (dto.contractorName !== undefined) {
      track('contractorName', existing.contractorName, updated.contractorName);
    }
    if (dto.startDate !== undefined) {
      track(
        'startDate',
        this.toUtcDateOnlyKey(existing.startDate),
        this.toUtcDateOnlyKey(updated.startDate),
      );
    }
    if (dto.endDate !== undefined) {
      track(
        'endDate',
        this.toUtcDateOnlyKey(existing.endDate),
        this.toUtcDateOnlyKey(updated.endDate),
      );
    }
    if (dto.contractValue !== undefined) {
      track(
        'contractValue',
        existing.contractValue.toString(),
        updated.contractValue.toString(),
      );
    }
    if (dto.status !== undefined) track('status', existing.status, updated.status);

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE',
      entityType: 'ACTIVITY',
      entityId: updated.id,
      title: `Pembaruan Kegiatan: ${updated.name}`,
      description: `Konsultan memperbarui data kegiatan "${updated.name}".`,
      changes,
    });

    const progress = await this.progressCalculator.calculateActivityProgressFromDb(id);

    return {
      success: true,
      message: 'Kegiatan berhasil diperbarui.',
      data: {
        ...updated,
        contractValue: this.progressCalculator.toNumber(updated.contractValue),
        workItemsCount: updated._count.workItems,
        dailyReportsCount: updated._count.dailyReports,
        progressPercent: progress.progressPercent,
        totalRkkValue: progress.totalValue,
        totalWeightPercent: progress.totalWeightPercent,
      },
    };
  }

  async remove(id: string, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.activity.findUnique({
      where: { id },
      select: { id: true, name: true, contractId: true },
    });
    if (!existing) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }

    await this.prisma.activity.delete({ where: { id } });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE',
      entityType: 'ACTIVITY',
      entityId: existing.id,
      title: `Penghapusan Kegiatan: ${existing.name}`,
      description: `Konsultan menghapus kegiatan "${existing.name}".`,
      changes: [{ parameter: 'name', oldValue: existing.name, newValue: '-' }],
    });
  }
}
