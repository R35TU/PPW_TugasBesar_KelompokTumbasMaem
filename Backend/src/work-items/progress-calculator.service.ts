import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface WeightInputItem {
  id: string;
  targetVolume: Prisma.Decimal | number | string;
  unitPrice: Prisma.Decimal | number | string;
}

export interface ComputedWorkItemWeight {
  id: string;
  targetVolume: number;
  unitPrice: number;
  itemValue: number;
  weightPercent: number;
}

export interface WeightCalculationResult {
  totalValue: number;
  totalWeightPercent: number;
  items: ComputedWorkItemWeight[];
}

export interface ProgressWorkItemInput {
  id: string;
  divisionName?: string | null;
  paymentCode?: string | null;
  description?: string;
  unit?: string;
  targetVolume: Prisma.Decimal | number | string;
  unitPrice: Prisma.Decimal | number | string;
  weightPercent: Prisma.Decimal | number | string;
}

export interface WorkItemProgressDetail {
  id: string;
  divisionName: string | null;
  paymentCode: string | null;
  description: string;
  unit: string;
  targetVolume: number;
  unitPrice: number;
  itemValue: number;
  weightPercent: number;
  realizedVolume: number;
  remainingVolume: number;
  rawCompletionPercent: number;
  effectiveCompletionPercent: number;
  progressContribution: number;
  isOverTarget: boolean;
  overTargetVolume: number;
}

export interface ActivityProgressResult {
  progressPercent: number;
  totalValue: number;
  totalWeightPercent: number;
  totalWorkItems: number;
  items: WorkItemProgressDetail[];
}

export interface ActivityProgressFromDbResult extends ActivityProgressResult {
  activityId: string;
}

export interface ContractProgressFromDbResult {
  contractId: string;
  progressPercent: number;
  activityCount: number;
  activities: Record<string, ActivityProgressFromDbResult>;
}

/**
 * Single Source of Truth untuk perhitungan bobot RKK (WorkItem) dan progres fisik
 * kegiatan maupun kontrak.
 *
 * Aturan bisnis deterministik:
 * 1. Nilai item = targetVolume * unitPrice; bobot item = (nilaiItem / totalNilai) * 100.
 *    Jika totalNilai == 0, seluruh bobot bernilai 0 (tanpa pembagian nol).
 * 2. Realisasi volume disimpan dan dilaporkan apa adanya (tidak diubah diam-diam).
 * 3. Jika targetVolume == 0, kontribusi progres = 0 (tanpa pembagian nol), namun
 *    flag isOverTarget menandai bila terdapat realisasi > 0.
 * 4. Jika realisasi melebihi targetVolume, rawCompletionPercent tetap menampilkan rasio
 *    aktual (mis. 125%), sedangkan kontribusi progres fisik per item dibatasi (cap) pada
 *    100% dari bobot item agar kelebihan satu item tidak menutupi ketertinggalan item lain
 *    dan total progres kegiatan tetap dalam rentang 0.00% - 100.00%.
 */
@Injectable()
export class ProgressCalculatorService {
  constructor(private readonly prisma: PrismaService) {}

  toNumber(value: Prisma.Decimal | number | string | null | undefined): number {
    if (value === null || value === undefined) return 0;
    const num = typeof value === 'number' ? value : Number(value.toString());
    return Number.isFinite(num) ? num : 0;
  }

  roundTo(value: number, decimals: number): number {
    if (!Number.isFinite(value)) return 0;
    const factor = Math.pow(10, decimals);
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return Math.min(Math.max(value, min), max);
  }

  calculateWorkItemWeights(items: WeightInputItem[]): WeightCalculationResult {
    const normalized = items.map((item) => {
      const targetVolume = this.toNumber(item.targetVolume);
      const unitPrice = this.toNumber(item.unitPrice);

      if (targetVolume < 0) {
        throw new BadRequestException('Target volume item pekerjaan tidak boleh negatif.');
      }
      if (unitPrice < 0) {
        throw new BadRequestException('Harga satuan item pekerjaan tidak boleh negatif.');
      }

      const itemValue = this.roundTo(targetVolume * unitPrice, 2);
      return { id: item.id, targetVolume, unitPrice, itemValue };
    });

    const totalValue = this.roundTo(
      normalized.reduce((acc, item) => acc + item.itemValue, 0),
      2,
    );

    const computed: ComputedWorkItemWeight[] = normalized.map((item) => {
      const weightPercent =
        totalValue > 0 ? this.roundTo((item.itemValue / totalValue) * 100, 4) : 0;
      return {
        ...item,
        weightPercent,
      };
    });

    const totalWeightPercent = this.roundTo(
      computed.reduce((acc, item) => acc + item.weightPercent, 0),
      2,
    );

    return {
      totalValue,
      totalWeightPercent,
      items: computed,
    };
  }

  calculateActivityProgress(
    items: ProgressWorkItemInput[],
    realizationsByWorkItemId: Record<string, number | Prisma.Decimal | string> = {},
  ): ActivityProgressResult {
    if (items.length === 0) {
      return {
        progressPercent: 0,
        totalValue: 0,
        totalWeightPercent: 0,
        totalWorkItems: 0,
        items: [],
      };
    }

    let totalValue = 0;
    let totalWeight = 0;
    let rawTotalProgress = 0;

    const details: WorkItemProgressDetail[] = items.map((item) => {
      const targetVolume = Math.max(0, this.toNumber(item.targetVolume));
      const unitPrice = Math.max(0, this.toNumber(item.unitPrice));
      const weightPercent = Math.max(0, this.toNumber(item.weightPercent));
      const realizedVolume = this.roundTo(
        Math.max(0, this.toNumber(realizationsByWorkItemId[item.id] ?? 0)),
        4,
      );
      const itemValue = this.roundTo(targetVolume * unitPrice, 2);

      totalValue += itemValue;
      totalWeight += weightPercent;

      let rawCompletionPercent = 0;
      let effectiveCompletionPercent = 0;
      let progressContribution = 0;
      let remainingVolume = 0;
      let isOverTarget = false;
      let overTargetVolume = 0;

      if (targetVolume > 0) {
        const rawRatio = realizedVolume / targetVolume;
        const effectiveRatio = Math.min(rawRatio, 1);

        rawCompletionPercent = this.roundTo(rawRatio * 100, 2);
        effectiveCompletionPercent = this.roundTo(effectiveRatio * 100, 2);
        progressContribution = this.roundTo(effectiveRatio * weightPercent, 4);
        remainingVolume = this.roundTo(Math.max(0, targetVolume - realizedVolume), 4);
        isOverTarget = realizedVolume > targetVolume;
        overTargetVolume = isOverTarget
          ? this.roundTo(realizedVolume - targetVolume, 4)
          : 0;
      } else {
        // Target volume nol: tangani tanpa pembagian nol, pertahankan realisasi apa adanya
        isOverTarget = realizedVolume > 0;
        overTargetVolume = realizedVolume > 0 ? realizedVolume : 0;
      }

      rawTotalProgress += progressContribution;

      return {
        id: item.id,
        divisionName: item.divisionName ?? null,
        paymentCode: item.paymentCode ?? null,
        description: item.description ?? '',
        unit: item.unit ?? '',
        targetVolume,
        unitPrice,
        itemValue,
        weightPercent,
        realizedVolume,
        remainingVolume,
        rawCompletionPercent,
        effectiveCompletionPercent,
        progressContribution,
        isOverTarget,
        overTargetVolume,
      };
    });

    return {
      progressPercent: this.clamp(this.roundTo(rawTotalProgress, 2), 0, 100),
      totalValue: this.roundTo(totalValue, 2),
      totalWeightPercent: this.roundTo(totalWeight, 2),
      totalWorkItems: details.length,
      items: details,
    };
  }

  calculateContractProgress(activityProgressPercents: number[]): number {
    if (activityProgressPercents.length === 0) return 0;
    const sum = activityProgressPercents.reduce(
      (acc, val) => acc + this.clamp(this.toNumber(val), 0, 100),
      0,
    );
    return this.clamp(this.roundTo(sum / activityProgressPercents.length, 2), 0, 100);
  }

  async recalculateAndPersistWeights(
    activityId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<WeightCalculationResult> {
    const db = tx ?? this.prisma;
    const workItems = await db.workItem.findMany({
      where: { activityId },
      select: { id: true, targetVolume: true, unitPrice: true },
      orderBy: { createdAt: 'asc' },
    });

    const computed = this.calculateWorkItemWeights(workItems);

    await Promise.all(
      computed.items.map((item) =>
        db.workItem.update({
          where: { id: item.id },
          data: { weightPercent: item.weightPercent },
        }),
      ),
    );

    return computed;
  }

  async calculateActivityProgressFromDb(
    activityId: string,
    dateRange?: { from?: Date; to?: Date },
  ): Promise<ActivityProgressFromDbResult> {
    const workItems = await this.prisma.workItem.findMany({
      where: { activityId },
      select: {
        id: true,
        divisionName: true,
        paymentCode: true,
        description: true,
        unit: true,
        targetVolume: true,
        unitPrice: true,
        weightPercent: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    if (workItems.length === 0) {
      return {
        activityId,
        progressPercent: 0,
        totalValue: 0,
        totalWeightPercent: 0,
        totalWorkItems: 0,
        items: [],
      };
    }

    const reportDateFilter: Prisma.DateTimeFilter = {};
    if (dateRange?.from) reportDateFilter.gte = dateRange.from;
    if (dateRange?.to) reportDateFilter.lte = dateRange.to;

    const aggregated = await this.prisma.dailyReportWorkItem.groupBy({
      by: ['workItemId'],
      where: {
        workItemId: { in: workItems.map((item) => item.id) },
        ...(dateRange?.from || dateRange?.to
          ? { dailyReport: { reportDate: reportDateFilter } }
          : {}),
      },
      _sum: {
        actualVolume: true,
      },
    });

    const realizationMap: Record<string, number> = {};
    for (const row of aggregated) {
      realizationMap[row.workItemId] = this.toNumber(row._sum.actualVolume);
    }

    const result = this.calculateActivityProgress(workItems, realizationMap);
    return {
      activityId,
      ...result,
    };
  }

  async calculateActivitiesProgressMap(
    activityIds: string[],
  ): Promise<Map<string, ActivityProgressFromDbResult>> {
    const map = new Map<string, ActivityProgressFromDbResult>();
    if (activityIds.length === 0) return map;

    const workItems = await this.prisma.workItem.findMany({
      where: { activityId: { in: activityIds } },
      select: {
        id: true,
        activityId: true,
        divisionName: true,
        paymentCode: true,
        description: true,
        unit: true,
        targetVolume: true,
        unitPrice: true,
        weightPercent: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const workItemIds = workItems.map((w) => w.id);
    const realizationMap: Record<string, number> = {};

    if (workItemIds.length > 0) {
      const aggregated = await this.prisma.dailyReportWorkItem.groupBy({
        by: ['workItemId'],
        where: { workItemId: { in: workItemIds } },
        _sum: { actualVolume: true },
      });

      for (const row of aggregated) {
        realizationMap[row.workItemId] = this.toNumber(row._sum.actualVolume);
      }
    }

    const itemsByActivity = new Map<string, typeof workItems>();
    for (const id of activityIds) {
      itemsByActivity.set(id, []);
    }
    for (const item of workItems) {
      const bucket = itemsByActivity.get(item.activityId);
      if (bucket) bucket.push(item);
    }

    for (const id of activityIds) {
      const items = itemsByActivity.get(id) ?? [];
      const progress = this.calculateActivityProgress(items, realizationMap);
      map.set(id, { activityId: id, ...progress });
    }

    return map;
  }

  async calculateContractProgressFromDb(
    contractId: string,
  ): Promise<ContractProgressFromDbResult> {
    const activities = await this.prisma.activity.findMany({
      where: { contractId },
      select: { id: true },
    });

    const activityIds = activities.map((a) => a.id);
    const progressMap = await this.calculateActivitiesProgressMap(activityIds);

    const activitiesRecord: Record<string, ActivityProgressFromDbResult> = {};
    const percents: number[] = [];

    for (const id of activityIds) {
      const entry = progressMap.get(id) ?? {
        activityId: id,
        progressPercent: 0,
        totalValue: 0,
        totalWeightPercent: 0,
        totalWorkItems: 0,
        items: [],
      };
      activitiesRecord[id] = entry;
      percents.push(entry.progressPercent);
    }

    return {
      contractId,
      progressPercent: this.calculateContractProgress(percents),
      activityCount: activityIds.length,
      activities: activitiesRecord,
    };
  }
}
