import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GeminiClientService } from '../ai/gemini-client.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWorkItemDto } from './dto/create-work-item.dto';
import { SuggestWorkItemsDto } from './dto/suggest-work-items.dto';
import { UpdateWorkItemDto } from './dto/update-work-item.dto';
import { ProgressCalculatorService } from './progress-calculator.service';

@Injectable()
export class WorkItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly geminiClientService: GeminiClientService,
    private readonly progressCalculator: ProgressCalculatorService,
  ) {}

  private assertCanMutate(currentUser: JwtUserPayload) {
    if (currentUser.role !== Role.KONSULTAN) {
      throw new ForbiddenException(
        'Akses ditolak: hanya KONSULTAN yang dapat mengubah item pekerjaan (RKK).',
      );
    }
  }

  private assertDinasOwnership(
    contract: { dinasId: string | null },
    currentUser: JwtUserPayload,
  ) {
    if (currentUser.role === Role.DINAS && contract.dinasId !== currentUser.id) {
      throw new ForbiddenException(
        'Akses ditolak: item pekerjaan ini berada pada kontrak instansi lain.',
      );
    }
  }

  private normalizeOptionalText(value?: string): string | null {
    if (value === undefined || value === null) return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  private validateNumericFields(targetVolume: number, unitPrice: number) {
    if (typeof targetVolume !== 'number' || Number.isNaN(targetVolume) || targetVolume < 0) {
      throw new BadRequestException('Target volume tidak boleh negatif.');
    }
    if (typeof unitPrice !== 'number' || Number.isNaN(unitPrice) || unitPrice < 0) {
      throw new BadRequestException('Harga satuan tidak boleh negatif.');
    }
  }

  private async ensurePaymentCodeUnique(
    activityId: string,
    paymentCode: string | null,
    excludeId?: string,
  ) {
    if (!paymentCode) return;
    const existing = await this.prisma.workItem.findFirst({
      where: {
        activityId,
        paymentCode,
        ...(excludeId ? { NOT: { id: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(
        `Kode mata pembayaran "${paymentCode}" sudah digunakan pada kegiatan ini.`,
      );
    }
  }

  async findByActivity(activityId: string, currentUser: JwtUserPayload) {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: {
        id: true,
        name: true,
        contractId: true,
        contract: { select: { id: true, dinasId: true } },
      },
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }
    this.assertDinasOwnership(activity.contract, currentUser);

    const progress = await this.progressCalculator.calculateActivityProgressFromDb(activityId);

    return {
      success: true,
      data: progress.items,
      meta: {
        activityId: activity.id,
        totalWorkItems: progress.totalWorkItems,
        totalValue: progress.totalValue,
        totalWeightPercent: progress.totalWeightPercent,
        progressPercent: progress.progressPercent,
      },
    };
  }

  async create(activityId: string, dto: CreateWorkItemDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: { id: true, name: true, contractId: true },
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }

    this.validateNumericFields(dto.targetVolume, dto.unitPrice);

    const divisionName = this.normalizeOptionalText(dto.divisionName);
    const paymentCode = this.normalizeOptionalText(dto.paymentCode);
    await this.ensurePaymentCodeUnique(activityId, paymentCode);

    const { created, weights } = await this.prisma.$transaction(async (tx) => {
      const inserted = await tx.workItem.create({
        data: {
          activityId,
          divisionName,
          paymentCode,
          description: dto.description,
          unit: dto.unit,
          targetVolume: dto.targetVolume,
          unitPrice: dto.unitPrice,
          weightPercent: 0,
        },
      });

      const recalc = await this.progressCalculator.recalculateAndPersistWeights(
        activityId,
        tx,
      );

      const refreshed = await tx.workItem.findUniqueOrThrow({
        where: { id: inserted.id },
      });

      return { created: refreshed, weights: recalc };
    });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE',
      entityType: 'WORK_ITEM',
      entityId: created.id,
      title: `Penambahan Item RKK: ${created.description}`,
      description: `Konsultan menambahkan item pekerjaan "${created.description}" pada kegiatan ${activity.name}.`,
      changes: [
        { parameter: 'description', oldValue: '-', newValue: created.description },
        { parameter: 'targetVolume', oldValue: '-', newValue: `${created.targetVolume} ${created.unit}` },
        { parameter: 'weightPercent', oldValue: '-', newValue: `${created.weightPercent}%` },
      ],
    });

    return {
      success: true,
      message: 'Item pekerjaan (RKK) berhasil ditambahkan.',
      data: {
        id: created.id,
        activityId: created.activityId,
        divisionName: created.divisionName,
        paymentCode: created.paymentCode,
        description: created.description,
        unit: created.unit,
        targetVolume: this.progressCalculator.toNumber(created.targetVolume),
        unitPrice: this.progressCalculator.toNumber(created.unitPrice),
        itemValue: this.progressCalculator.roundTo(
          this.progressCalculator.toNumber(created.targetVolume) *
            this.progressCalculator.toNumber(created.unitPrice),
          2,
        ),
        weightPercent: this.progressCalculator.toNumber(created.weightPercent),
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
      },
      meta: {
        totalValue: weights.totalValue,
        totalWeightPercent: weights.totalWeightPercent,
      },
    };
  }

  async update(id: string, dto: UpdateWorkItemDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.workItem.findUnique({
      where: { id },
      include: { activity: { select: { id: true, name: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Item pekerjaan tidak ditemukan.');
    }

    const nextTargetVolume =
      dto.targetVolume !== undefined
        ? dto.targetVolume
        : this.progressCalculator.toNumber(existing.targetVolume);
    const nextUnitPrice =
      dto.unitPrice !== undefined
        ? dto.unitPrice
        : this.progressCalculator.toNumber(existing.unitPrice);

    this.validateNumericFields(nextTargetVolume, nextUnitPrice);

    const nextDivisionName =
      dto.divisionName !== undefined
        ? this.normalizeOptionalText(dto.divisionName)
        : existing.divisionName;
    const nextPaymentCode =
      dto.paymentCode !== undefined
        ? this.normalizeOptionalText(dto.paymentCode)
        : existing.paymentCode;

    if (nextPaymentCode && nextPaymentCode !== existing.paymentCode) {
      await this.ensurePaymentCodeUnique(existing.activityId, nextPaymentCode, existing.id);
    }

    const { updated, weights } = await this.prisma.$transaction(async (tx) => {
      await tx.workItem.update({
        where: { id },
        data: {
          ...(dto.divisionName !== undefined ? { divisionName: nextDivisionName } : {}),
          ...(dto.paymentCode !== undefined ? { paymentCode: nextPaymentCode } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.targetVolume !== undefined ? { targetVolume: dto.targetVolume } : {}),
          ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
        },
      });

      const recalc = await this.progressCalculator.recalculateAndPersistWeights(
        existing.activityId,
        tx,
      );

      const refreshed = await tx.workItem.findUniqueOrThrow({ where: { id } });
      return { updated: refreshed, weights: recalc };
    });

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    const track = (parameter: string, oldValue: string, newValue: string) => {
      if (oldValue !== newValue) changes.push({ parameter, oldValue, newValue });
    };

    if (dto.description !== undefined) track('description', existing.description, updated.description);
    if (dto.unit !== undefined) track('unit', existing.unit, updated.unit);
    if (dto.targetVolume !== undefined) {
      track('targetVolume', existing.targetVolume.toString(), updated.targetVolume.toString());
    }
    if (dto.unitPrice !== undefined) {
      track('unitPrice', existing.unitPrice.toString(), updated.unitPrice.toString());
    }
    track('weightPercent', existing.weightPercent.toString(), updated.weightPercent.toString());

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE',
      entityType: 'WORK_ITEM',
      entityId: updated.id,
      title: `Pembaruan Item RKK: ${updated.description}`,
      description: `Konsultan memperbarui item pekerjaan "${updated.description}" pada kegiatan ${existing.activity.name}.`,
      changes,
    });

    return {
      success: true,
      message: 'Item pekerjaan (RKK) berhasil diperbarui.',
      data: {
        id: updated.id,
        activityId: updated.activityId,
        divisionName: updated.divisionName,
        paymentCode: updated.paymentCode,
        description: updated.description,
        unit: updated.unit,
        targetVolume: this.progressCalculator.toNumber(updated.targetVolume),
        unitPrice: this.progressCalculator.toNumber(updated.unitPrice),
        itemValue: this.progressCalculator.roundTo(
          this.progressCalculator.toNumber(updated.targetVolume) *
            this.progressCalculator.toNumber(updated.unitPrice),
          2,
        ),
        weightPercent: this.progressCalculator.toNumber(updated.weightPercent),
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      },
      meta: {
        totalValue: weights.totalValue,
        totalWeightPercent: weights.totalWeightPercent,
      },
    };
  }

  async remove(id: string, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.workItem.findUnique({
      where: { id },
      include: { activity: { select: { id: true, name: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Item pekerjaan tidak ditemukan.');
    }

    const usageCount = await this.prisma.dailyReportWorkItem.count({
      where: { workItemId: id },
    });
    if (usageCount > 0) {
      throw new ConflictException(
        `Item pekerjaan "${existing.description}" tidak dapat dihapus karena sudah direferensikan oleh ${usageCount} baris laporan harian.`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.workItem.delete({ where: { id } });
      await this.progressCalculator.recalculateAndPersistWeights(existing.activityId, tx);
    });

    await this.auditLogsService.record({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE',
      entityType: 'WORK_ITEM',
      entityId: existing.id,
      title: `Penghapusan Item RKK: ${existing.description}`,
      description: `Konsultan menghapus item pekerjaan "${existing.description}" dari kegiatan ${existing.activity.name}.`,
      changes: [
        { parameter: 'description', oldValue: existing.description, newValue: '-' },
      ],
    });
  }

  async suggestWorkItems(
    activityId: string,
    dto: SuggestWorkItemsDto,
    actor: JwtUserPayload,
  ) {
    this.assertCanMutate(actor);

    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: {
        id: true,
        name: true,
        location: true,
        contractorName: true,
        contract: {
          select: {
            id: true,
            name: true,
            activityType: true,
          },
        },
        workItems: {
          select: { description: true },
        },
      },
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }

    const result = await this.geminiClientService.suggestWorkItems({
      activityName: activity.name,
      location: activity.location,
      contractorName: activity.contractorName,
      contractName: activity.contract.name,
      contractActivityType: activity.contract.activityType,
      existingDescriptions: activity.workItems.map((item) => item.description),
      additionalContext: dto?.additionalContext,
    });

    return {
      success: true,
      data: {
        activityId: activity.id,
        suggestions: result.suggestions,
        disclaimer:
          'Saran item pekerjaan dihasilkan oleh Google Gemini AI sebagai draf awal. Pilih item secara manual dan lengkapi target volume serta harga satuan; bobot persen tetap dihitung oleh backend.',
        generatedAt: new Date().toISOString(),
      },
    };
  }
}
