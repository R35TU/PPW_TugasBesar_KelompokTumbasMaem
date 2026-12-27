import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GeminiClientService } from '../ai/gemini-client.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ContractStatus } from './contract-status.enum';
import { CreateContractDto } from './dto/create-contract.dto';
import { QueryContractsDto } from './dto/query-contracts.dto';
import { UpdateContractDto } from './dto/update-contract.dto';

const CONTRACT_SELECT = {
  id: true,
  name: true,
  activityType: true,
  spkNumber: true,
  spmkNumber: true,
  startDate: true,
  endDate: true,
  contractValue: true,
  fundingSource: true,
  description: true,
  status: true,
  dinasId: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  dinas: {
    select: {
      id: true,
      fullName: true,
      username: true,
      email: true,
      companyOrAgency: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      fullName: true,
      username: true,
    },
  },
} satisfies Prisma.ContractSelect;

type ContractRecord = Prisma.ContractGetPayload<{ select: typeof CONTRACT_SELECT }>;

@Injectable()
export class ContractsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly geminiClientService: GeminiClientService,
  ) {}

  private assertDinasOwnership(contract: { dinasId: string | null }, currentUser: JwtUserPayload) {
    if (currentUser.role === Role.DINAS && contract.dinasId !== currentUser.id) {
      throw new ForbiddenException('Akses ditolak: kontrak ini bukan milik instansi Anda.');
    }
  }

  private assertCanMutate(currentUser: JwtUserPayload) {
    if (currentUser.role !== Role.KONSULTAN) {
      throw new ForbiddenException('Akses ditolak: hanya KONSULTAN yang dapat mengubah kontrak.');
    }
  }

  private validateDates(startDate: Date, endDate: Date) {
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new BadRequestException('Tanggal kontrak tidak valid.');
    }
    if (endDate.getTime() < startDate.getTime()) {
      throw new BadRequestException('Tanggal selesai tidak boleh lebih awal daripada tanggal mulai.');
    }
  }

  private validateContractValue(contractValue: number) {
    if (typeof contractValue !== 'number' || Number.isNaN(contractValue) || contractValue <= 0) {
      throw new BadRequestException('Nilai kontrak harus lebih besar dari 0.');
    }
  }

  private async assertDinasUser(dinasId: string) {
    const dinas = await this.prisma.user.findUnique({
      where: { id: dinasId },
      select: { id: true, role: true, fullName: true },
    });
    if (!dinas) {
      throw new BadRequestException('Akun Dinas yang dipilih tidak ditemukan.');
    }
    if (dinas.role !== Role.DINAS) {
      throw new BadRequestException('dinasId harus menunjuk akun dengan role DINAS.');
    }
    return dinas;
  }

  private async ensureSpkUnique(spkNumber: string, excludeId?: string) {
    const taken = await this.prisma.contract.findFirst({
      where: {
        spkNumber,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException(`Nomor SPK "${spkNumber}" sudah digunakan.`);
    }
  }

  private toDateInput(value: string) {
    return new Date(value);
  }

  async findAll(query: QueryContractsDto, currentUser: JwtUserPayload) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const where: Prisma.ContractWhereInput = {};

    if (currentUser.role === Role.DINAS) {
      where.dinasId = currentUser.id;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.search) {
      where.OR = [
        { name: { contains: query.search } },
        { spkNumber: { contains: query.search } },
        { spmkNumber: { contains: query.search } },
        { activityType: { contains: query.search } },
        { fundingSource: { contains: query.search } },
      ];
    }

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.contract.findMany({
        where,
        select: CONTRACT_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.contract.count({ where }),
    ]);

    return {
      success: true,
      data: items,
      meta: {
        currentPage: page,
        perPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async findOne(id: string, currentUser: JwtUserPayload) {
    const contract = await this.prisma.contract.findUnique({
      where: { id },
      select: CONTRACT_SELECT,
    });
    if (!contract) {
      throw new NotFoundException('Kontrak tidak ditemukan.');
    }
    this.assertDinasOwnership(contract, currentUser);
    return { success: true, data: contract };
  }

  async findDinasOptions() {
    const options = await this.prisma.user.findMany({
      where: { role: Role.DINAS, isActive: true },
      select: {
        id: true,
        fullName: true,
        username: true,
        email: true,
        companyOrAgency: true,
      },
      orderBy: { fullName: 'asc' },
    });
    return { success: true, data: options };
  }

  async create(dto: CreateContractDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const startDate = this.toDateInput(dto.startDate);
    const endDate = this.toDateInput(dto.endDate);
    this.validateDates(startDate, endDate);
    this.validateContractValue(dto.contractValue);

    const dinas = await this.assertDinasUser(dto.dinasId);
    await this.ensureSpkUnique(dto.spkNumber);

    const created = await this.prisma.contract.create({
      data: {
        name: dto.name,
        activityType: dto.activityType,
        spkNumber: dto.spkNumber,
        spmkNumber: dto.spmkNumber,
        startDate,
        endDate,
        contractValue: dto.contractValue,
        fundingSource: dto.fundingSource,
        description: dto.description ?? null,
        status: dto.status ?? ContractStatus.ACTIVE,
        dinasId: dinas.id,
        createdById: actor.id,
      },
      select: CONTRACT_SELECT,
    });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE',
      entityType: 'CONTRACT',
      entityId: created.id,
      title: `Pembuatan Kontrak: ${created.name}`,
      description: `Konsultan membuat kontrak ${created.name} (SPK ${created.spkNumber}).`,
      changes: [
        { parameter: 'name', oldValue: '-', newValue: created.name },
        { parameter: 'spkNumber', oldValue: '-', newValue: created.spkNumber },
        { parameter: 'dinasId', oldValue: '-', newValue: dinas.fullName },
      ],
    });

    return {
      success: true,
      message: 'Kontrak pengawasan berhasil dibuat.',
      data: created,
    };
  }

  async update(id: string, dto: UpdateContractDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.contract.findUnique({
      where: { id },
      select: CONTRACT_SELECT,
    });
    if (!existing) {
      throw new NotFoundException('Kontrak tidak ditemukan.');
    }

    const nextStartDate = dto.startDate ? this.toDateInput(dto.startDate) : existing.startDate;
    const nextEndDate = dto.endDate ? this.toDateInput(dto.endDate) : existing.endDate;
    this.validateDates(nextStartDate, nextEndDate);
    if (dto.contractValue !== undefined) {
      this.validateContractValue(dto.contractValue);
    }

    let nextDinasId = existing.dinasId;
    if (dto.dinasId !== undefined && dto.dinasId !== existing.dinasId) {
      const dinas = await this.assertDinasUser(dto.dinasId);
      nextDinasId = dinas.id;
    }

    if (dto.spkNumber !== undefined && dto.spkNumber !== existing.spkNumber) {
      await this.ensureSpkUnique(dto.spkNumber, existing.id);
    }

    const updated = await this.prisma.contract.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.activityType !== undefined ? { activityType: dto.activityType } : {}),
        ...(dto.spkNumber !== undefined ? { spkNumber: dto.spkNumber } : {}),
        ...(dto.spmkNumber !== undefined ? { spmkNumber: dto.spmkNumber } : {}),
        ...(dto.startDate !== undefined ? { startDate: nextStartDate } : {}),
        ...(dto.endDate !== undefined ? { endDate: nextEndDate } : {}),
        ...(dto.contractValue !== undefined ? { contractValue: dto.contractValue } : {}),
        ...(dto.fundingSource !== undefined ? { fundingSource: dto.fundingSource } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.dinasId !== undefined ? { dinasId: nextDinasId } : {}),
      },
      select: CONTRACT_SELECT,
    });

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    const trackChange = (parameter: string, oldValue: string, newValue: string) => {
      if (oldValue !== newValue) changes.push({ parameter, oldValue, newValue });
    };

    if (dto.name !== undefined) trackChange('name', existing.name, updated.name);
    if (dto.activityType !== undefined)
      trackChange('activityType', existing.activityType, updated.activityType);
    if (dto.spkNumber !== undefined) trackChange('spkNumber', existing.spkNumber, updated.spkNumber);
    if (dto.spmkNumber !== undefined)
      trackChange('spmkNumber', existing.spmkNumber, updated.spmkNumber);
    if (dto.startDate !== undefined)
      trackChange(
        'startDate',
        existing.startDate.toISOString().slice(0, 10),
        updated.startDate.toISOString().slice(0, 10),
      );
    if (dto.endDate !== undefined)
      trackChange(
        'endDate',
        existing.endDate.toISOString().slice(0, 10),
        updated.endDate.toISOString().slice(0, 10),
      );
    if (dto.contractValue !== undefined)
      trackChange(
        'contractValue',
        existing.contractValue.toString(),
        updated.contractValue.toString(),
      );
    if (dto.fundingSource !== undefined)
      trackChange('fundingSource', existing.fundingSource, updated.fundingSource);
    if (dto.status !== undefined) trackChange('status', existing.status, updated.status);
    if (dto.dinasId !== undefined)
      trackChange('dinasId', existing.dinasId ?? '-', updated.dinasId ?? '-');

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE',
      entityType: 'CONTRACT',
      entityId: updated.id,
      title: `Pembaruan Kontrak: ${updated.name}`,
      description: `Konsultan memperbarui data kontrak ${updated.name}.`,
      changes,
    });

    return {
      success: true,
      message: 'Kontrak pengawasan berhasil diperbarui.',
      data: updated,
    };
  }

  async remove(id: string, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.contract.findUnique({
      where: { id },
      select: { id: true, name: true, spkNumber: true },
    });
    if (!existing) {
      throw new NotFoundException('Kontrak tidak ditemukan.');
    }

    await this.prisma.contract.delete({ where: { id } });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE',
      entityType: 'CONTRACT',
      entityId: existing.id,
      title: `Penghapusan Kontrak: ${existing.name}`,
      description: `Konsultan menghapus kontrak ${existing.name} (SPK ${existing.spkNumber}).`,
      changes: [
        { parameter: 'name', oldValue: existing.name, newValue: '-' },
        { parameter: 'spkNumber', oldValue: existing.spkNumber, newValue: '-' },
      ],
    });
  }

  async brief(id: string, currentUser: JwtUserPayload) {
    const contract = await this.prisma.contract.findUnique({
      where: { id },
      select: CONTRACT_SELECT,
    });
    if (!contract) {
      throw new NotFoundException('Kontrak tidak ditemukan.');
    }
    this.assertDinasOwnership(contract, currentUser);

    const result = await this.geminiClientService.reviewContractBrief({
      name: contract.name,
      activityType: contract.activityType,
      spkNumber: contract.spkNumber,
      spmkNumber: contract.spmkNumber,
      startDate: contract.startDate,
      endDate: contract.endDate,
      contractValue: contract.contractValue.toString(),
      fundingSource: contract.fundingSource,
      description: contract.description,
      status: contract.status,
      dinasName: contract.dinas?.companyOrAgency || contract.dinas?.fullName || null,
    });

    return {
      success: true,
      data: {
        ...result,
        contractId: contract.id,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}

export type { ContractRecord };
