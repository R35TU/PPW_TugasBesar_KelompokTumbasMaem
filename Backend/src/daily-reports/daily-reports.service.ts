import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GeminiClientService } from '../ai/gemini-client.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ProgressCalculatorService } from '../work-items/progress-calculator.service';
import { DailyReportStatus } from './daily-report-status.enum';
import {
  CreateDailyReportDto,
  DailyReportWorkItemInputDto,
} from './dto/create-daily-report.dto';
import { EnhanceDailyReportDto } from './dto/enhance-daily-report.dto';
import { QueryDailyReportsDto } from './dto/query-daily-reports.dto';
import { UpdateDailyReportDto } from './dto/update-daily-report.dto';
import { sanitizeOptionalPlainText, sanitizePlainText } from './html-sanitize.util';

const DAILY_REPORT_SELECT = {
  id: true,
  activityId: true,
  authorId: true,
  reportDate: true,
  locationSta: true,
  weatherCondition: true,
  workSummary: true,
  issues: true,
  consultantInstruction: true,
  aiEnhancedNotes: true,
  photoUrl: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      fullName: true,
      username: true,
      role: true,
    },
  },
  activity: {
    select: {
      id: true,
      contractId: true,
      name: true,
      location: true,
      contractorName: true,
      startDate: true,
      endDate: true,
      status: true,
      contract: {
        select: {
          id: true,
          name: true,
          spkNumber: true,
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
    },
  },
  items: {
    select: {
      id: true,
      dailyReportId: true,
      workItemId: true,
      actualVolume: true,
      notes: true,
      workItem: {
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
      },
    },
    orderBy: {
      workItem: {
        createdAt: 'asc',
      },
    },
  },
} satisfies Prisma.DailyReportSelect;

type DailyReportWithRelations = Prisma.DailyReportGetPayload<{
  select: typeof DAILY_REPORT_SELECT;
}>;

@Injectable()
export class DailyReportsService {
  private readonly logger = new Logger(DailyReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly progressCalculator: ProgressCalculatorService,
    private readonly geminiClientService: GeminiClientService,
  ) {}

  private assertCanMutate(currentUser: JwtUserPayload) {
    if (currentUser.role !== Role.KONSULTAN) {
      throw new ForbiddenException(
        'Akses ditolak: hanya KONSULTAN yang dapat mengelola laporan harian.',
      );
    }
  }

  private assertDinasOwnership(
    contract: { dinasId: string | null },
    currentUser: JwtUserPayload,
  ) {
    if (currentUser.role === Role.DINAS && contract.dinasId !== currentUser.id) {
      throw new ForbiddenException(
        'Akses ditolak: laporan harian ini berada pada kontrak milik instansi lain.',
      );
    }
  }

  private toUtcDateOnlyKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private parseUtcDate(value: string, fieldName: string): Date {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`${fieldName} tidak valid.`);
    }
    return parsed;
  }

  private validateReportDateInActivityRange(
    reportDate: Date,
    activityStartDate: Date,
    activityEndDate: Date,
  ) {
    const reportKey = this.toUtcDateOnlyKey(reportDate);
    const startKey = this.toUtcDateOnlyKey(activityStartDate);
    const endKey = this.toUtcDateOnlyKey(activityEndDate);

    if (reportKey < startKey || reportKey > endKey) {
      throw new BadRequestException(
        `Tanggal laporan (${reportKey}) harus berada di dalam periode kegiatan (${startKey} s.d. ${endKey}).`,
      );
    }
  }

  private normalizeAndValidateItemsInput(
    items: DailyReportWorkItemInputDto[],
  ): Array<{ workItemId: string; actualVolume: number; notes: string | null }> {
    const seen = new Set<string>();
    const normalized: Array<{
      workItemId: string;
      actualVolume: number;
      notes: string | null;
    }> = [];

    for (const item of items) {
      if (seen.has(item.workItemId)) {
        throw new BadRequestException(
          `Duplikasi workItemId "${item.workItemId}" pada daftar realisasi laporan harian.`,
        );
      }
      seen.add(item.workItemId);

      const volume = Number(item.actualVolume);
      if (Number.isNaN(volume) || !Number.isFinite(volume) || volume < 0) {
        throw new BadRequestException(
          'Volume realisasi (actualVolume) tidak boleh negatif.',
        );
      }

      normalized.push({
        workItemId: item.workItemId,
        actualVolume: volume,
        notes: sanitizeOptionalPlainText(item.notes),
      });
    }

    return normalized;
  }

  private async ensureWorkItemsBelongToActivity(
    activityId: string,
    workItemIds: string[],
    db: Prisma.TransactionClient | PrismaService,
  ) {
    if (workItemIds.length === 0) return;

    const validItems = await db.workItem.findMany({
      where: {
        activityId,
        id: { in: workItemIds },
      },
      select: { id: true },
    });

    const validIdSet = new Set(validItems.map((item) => item.id));
    const invalidIds = workItemIds.filter((id) => !validIdSet.has(id));

    if (invalidIds.length > 0) {
      throw new BadRequestException(
        `Terdapat item pekerjaan yang tidak terdaftar pada kegiatan ini: ${invalidIds.join(', ')}.`,
      );
    }
  }

  private formatReport(report: DailyReportWithRelations) {
    return {
      id: report.id,
      activityId: report.activityId,
      authorId: report.authorId,
      reportDate: report.reportDate,
      locationSta: report.locationSta,
      weatherCondition: report.weatherCondition,
      workSummary: report.workSummary,
      issues: report.issues,
      consultantInstruction: report.consultantInstruction,
      aiEnhancedNotes: report.aiEnhancedNotes,
      photoUrl: report.photoUrl,
      status: report.status,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      author: report.author,
      activity: {
        id: report.activity.id,
        contractId: report.activity.contractId,
        name: report.activity.name,
        location: report.activity.location,
        contractorName: report.activity.contractorName,
        startDate: report.activity.startDate,
        endDate: report.activity.endDate,
        status: report.activity.status,
        contract: report.activity.contract,
      },
      itemsCount: report.items.length,
      items: report.items.map((item) => ({
        id: item.id,
        dailyReportId: item.dailyReportId,
        workItemId: item.workItemId,
        actualVolume: this.progressCalculator.toNumber(item.actualVolume),
        notes: item.notes,
        workItem: {
          id: item.workItem.id,
          divisionName: item.workItem.divisionName,
          paymentCode: item.workItem.paymentCode,
          description: item.workItem.description,
          unit: item.workItem.unit,
          targetVolume: this.progressCalculator.toNumber(item.workItem.targetVolume),
          unitPrice: this.progressCalculator.toNumber(item.workItem.unitPrice),
          weightPercent: this.progressCalculator.toNumber(item.workItem.weightPercent),
        },
      })),
    };
  }

  private async safeRecordAudit(
    payload: Parameters<AuditLogsService['record']>[0],
  ) {
    try {
      await this.auditLogsService.record(payload);
    } catch (error) {
      this.logger.warn(
        `Gagal mencatat AuditLog untuk ${payload.action} ${payload.entityType}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async findByActivity(
    activityId: string,
    query: QueryDailyReportsDto,
    currentUser: JwtUserPayload,
  ) {
    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: {
        id: true,
        name: true,
        startDate: true,
        endDate: true,
        contractId: true,
        contract: {
          select: {
            id: true,
            name: true,
            spkNumber: true,
            dinasId: true,
          },
        },
      },
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }
    this.assertDinasOwnership(activity.contract, currentUser);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.DailyReportWhereInput = { activityId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.from || query.to) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (query.from) {
        const fromDate = this.parseUtcDate(query.from, 'Filter tanggal from');
        dateFilter.gte = new Date(`${this.toUtcDateOnlyKey(fromDate)}T00:00:00.000Z`);
      }
      if (query.to) {
        const toDate = this.parseUtcDate(query.to, 'Filter tanggal to');
        dateFilter.lte = new Date(`${this.toUtcDateOnlyKey(toDate)}T23:59:59.999Z`);
      }
      if (dateFilter.gte && dateFilter.lte && dateFilter.gte > dateFilter.lte) {
        throw new BadRequestException(
          'Filter tanggal "from" tidak boleh lebih besar dari "to".',
        );
      }
      where.reportDate = dateFilter;
    }

    const [reports, totalItems, activityProgress] = await Promise.all([
      this.prisma.dailyReport.findMany({
        where,
        select: DAILY_REPORT_SELECT,
        orderBy: [{ reportDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.dailyReport.count({ where }),
      this.progressCalculator.calculateActivityProgressFromDb(activityId),
    ]);

    return {
      success: true,
      data: reports.map((report) => this.formatReport(report)),
      meta: {
        currentPage: page,
        perPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
        activityId: activity.id,
        activityName: activity.name,
        activityProgressPercent: activityProgress.progressPercent,
      },
    };
  }

  async findOne(id: string, currentUser: JwtUserPayload) {
    const report = await this.prisma.dailyReport.findUnique({
      where: { id },
      select: DAILY_REPORT_SELECT,
    });
    if (!report) {
      throw new NotFoundException('Laporan harian tidak ditemukan.');
    }
    this.assertDinasOwnership(report.activity.contract, currentUser);

    const activityProgress =
      await this.progressCalculator.calculateActivityProgressFromDb(report.activityId);

    return {
      success: true,
      data: {
        ...this.formatReport(report),
        activityProgressPercent: activityProgress.progressPercent,
        activityProgress,
      },
    };
  }

  async create(
    activityId: string,
    dto: CreateDailyReportDto,
    actor: JwtUserPayload,
  ) {
    this.assertCanMutate(actor);

    const activity = await this.prisma.activity.findUnique({
      where: { id: activityId },
      select: {
        id: true,
        name: true,
        startDate: true,
        endDate: true,
        contractId: true,
      },
    });
    if (!activity) {
      throw new NotFoundException('Kegiatan tidak ditemukan.');
    }

    const reportDate = this.parseUtcDate(dto.reportDate, 'reportDate');
    this.validateReportDateInActivityRange(
      reportDate,
      activity.startDate,
      activity.endDate,
    );

    const locationSta = sanitizePlainText(dto.locationSta);
    const weatherCondition = sanitizePlainText(dto.weatherCondition);
    const workSummary = sanitizePlainText(dto.workSummary);
    const issues = sanitizeOptionalPlainText(dto.issues);
    const consultantInstruction = sanitizeOptionalPlainText(
      dto.consultantInstruction,
    );
    const aiEnhancedNotes = sanitizeOptionalPlainText(dto.aiEnhancedNotes);

    if (!locationSta || !weatherCondition || !workSummary) {
      throw new BadRequestException(
        'Lokasi/STA, kondisi cuaca, dan ringkasan pekerjaan wajib berisi teks valid.',
      );
    }

    const normalizedItems = this.normalizeAndValidateItemsInput(dto.items ?? []);

    const created = await this.prisma.$transaction(async (tx) => {
      await this.ensureWorkItemsBelongToActivity(
        activityId,
        normalizedItems.map((item) => item.workItemId),
        tx,
      );

      const inserted = await tx.dailyReport.create({
        data: {
          activityId,
          authorId: actor.id,
          reportDate,
          locationSta,
          weatherCondition,
          workSummary,
          issues,
          consultantInstruction,
          aiEnhancedNotes,
          photoUrl: dto.photoUrl?.trim() || null,
          status: dto.status ?? DailyReportStatus.DRAFT,
        },
      });

      if (normalizedItems.length > 0) {
        await tx.dailyReportWorkItem.createMany({
          data: normalizedItems.map((item) => ({
            dailyReportId: inserted.id,
            workItemId: item.workItemId,
            actualVolume: item.actualVolume,
            notes: item.notes,
          })),
        });
      }

      return tx.dailyReport.findUniqueOrThrow({
        where: { id: inserted.id },
        select: DAILY_REPORT_SELECT,
      });
    });

    const activityProgress =
      await this.progressCalculator.calculateActivityProgressFromDb(activityId);

    await this.safeRecordAudit({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CREATE',
      entityType: 'LAPORAN',
      entityId: created.id,
      title: `Pembuatan Laporan Harian: ${this.toUtcDateOnlyKey(created.reportDate)}`,
      description: `Konsultan mencatat laporan harian pada kegiatan "${activity.name}" dengan ${created.items.length} realisasi item pekerjaan.`,
      changes: [
        {
          parameter: 'reportDate',
          oldValue: '-',
          newValue: this.toUtcDateOnlyKey(created.reportDate),
        },
        { parameter: 'status', oldValue: '-', newValue: created.status },
        {
          parameter: 'itemsCount',
          oldValue: '0',
          newValue: String(created.items.length),
        },
      ],
    });

    return {
      success: true,
      message: 'Laporan harian berhasil disimpan.',
      data: {
        ...this.formatReport(created),
        activityProgressPercent: activityProgress.progressPercent,
        activityProgress,
      },
    };
  }

  async update(id: string, dto: UpdateDailyReportDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.dailyReport.findUnique({
      where: { id },
      select: DAILY_REPORT_SELECT,
    });
    if (!existing) {
      throw new NotFoundException('Laporan harian tidak ditemukan.');
    }

    const nextReportDate = dto.reportDate
      ? this.parseUtcDate(dto.reportDate, 'reportDate')
      : existing.reportDate;

    this.validateReportDateInActivityRange(
      nextReportDate,
      existing.activity.startDate,
      existing.activity.endDate,
    );

    const updateData: Prisma.DailyReportUpdateInput = {};

    if (dto.reportDate !== undefined) updateData.reportDate = nextReportDate;
    if (dto.locationSta !== undefined) {
      const cleaned = sanitizePlainText(dto.locationSta);
      if (!cleaned) throw new BadRequestException('Lokasi/STA tidak boleh kosong.');
      updateData.locationSta = cleaned;
    }
    if (dto.weatherCondition !== undefined) {
      const cleaned = sanitizePlainText(dto.weatherCondition);
      if (!cleaned) {
        throw new BadRequestException('Kondisi cuaca tidak boleh kosong.');
      }
      updateData.weatherCondition = cleaned;
    }
    if (dto.workSummary !== undefined) {
      const cleaned = sanitizePlainText(dto.workSummary);
      if (!cleaned) {
        throw new BadRequestException('Ringkasan pekerjaan tidak boleh kosong.');
      }
      updateData.workSummary = cleaned;
    }
    if (dto.issues !== undefined) {
      updateData.issues = sanitizeOptionalPlainText(dto.issues);
    }
    if (dto.consultantInstruction !== undefined) {
      updateData.consultantInstruction = sanitizeOptionalPlainText(
        dto.consultantInstruction,
      );
    }
    if (dto.aiEnhancedNotes !== undefined) {
      updateData.aiEnhancedNotes = sanitizeOptionalPlainText(dto.aiEnhancedNotes);
    }
    if (dto.photoUrl !== undefined) {
      updateData.photoUrl = dto.photoUrl ? dto.photoUrl.trim() : null;
    }
    if (dto.status !== undefined) {
      updateData.status = dto.status;
    }

    const shouldReplaceItems = dto.items !== undefined;
    const normalizedItems = shouldReplaceItems
      ? this.normalizeAndValidateItemsInput(dto.items ?? [])
      : [];

    const updated = await this.prisma.$transaction(async (tx) => {
      if (shouldReplaceItems) {
        await this.ensureWorkItemsBelongToActivity(
          existing.activityId,
          normalizedItems.map((item) => item.workItemId),
          tx,
        );
      }

      await tx.dailyReport.update({
        where: { id },
        data: updateData,
      });

      if (shouldReplaceItems) {
        await tx.dailyReportWorkItem.deleteMany({
          where: { dailyReportId: id },
        });

        if (normalizedItems.length > 0) {
          await tx.dailyReportWorkItem.createMany({
            data: normalizedItems.map((item) => ({
              dailyReportId: id,
              workItemId: item.workItemId,
              actualVolume: item.actualVolume,
              notes: item.notes,
            })),
          });
        }
      }

      return tx.dailyReport.findUniqueOrThrow({
        where: { id },
        select: DAILY_REPORT_SELECT,
      });
    });

    const activityProgress =
      await this.progressCalculator.calculateActivityProgressFromDb(
        existing.activityId,
      );

    const changes: Array<{ parameter: string; oldValue: string; newValue: string }> =
      [];
    const track = (parameter: string, oldValue: string, newValue: string) => {
      if (oldValue !== newValue) changes.push({ parameter, oldValue, newValue });
    };

    if (dto.reportDate !== undefined) {
      track(
        'reportDate',
        this.toUtcDateOnlyKey(existing.reportDate),
        this.toUtcDateOnlyKey(updated.reportDate),
      );
    }
    if (dto.status !== undefined) track('status', existing.status, updated.status);
    if (dto.locationSta !== undefined) {
      track('locationSta', existing.locationSta, updated.locationSta);
    }
    if (dto.weatherCondition !== undefined) {
      track(
        'weatherCondition',
        existing.weatherCondition,
        updated.weatherCondition,
      );
    }
    if (shouldReplaceItems) {
      track(
        'itemsCount',
        String(existing.items.length),
        String(updated.items.length),
      );
    }

    await this.safeRecordAudit({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'UPDATE',
      entityType: 'LAPORAN',
      entityId: updated.id,
      title: `Pembaruan Laporan Harian: ${this.toUtcDateOnlyKey(updated.reportDate)}`,
      description: `Konsultan memperbarui laporan harian pada kegiatan "${existing.activity.name}".`,
      changes,
    });

    return {
      success: true,
      message: 'Laporan harian berhasil diperbarui.',
      data: {
        ...this.formatReport(updated),
        activityProgressPercent: activityProgress.progressPercent,
        activityProgress,
      },
    };
  }

  async remove(id: string, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const existing = await this.prisma.dailyReport.findUnique({
      where: { id },
      select: {
        id: true,
        activityId: true,
        reportDate: true,
        activity: { select: { name: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException('Laporan harian tidak ditemukan.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.dailyReport.delete({ where: { id } });
    });

    const activityProgress =
      await this.progressCalculator.calculateActivityProgressFromDb(
        existing.activityId,
      );

    await this.safeRecordAudit({
      actorId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'DELETE',
      entityType: 'LAPORAN',
      entityId: existing.id,
      title: `Penghapusan Laporan Harian: ${this.toUtcDateOnlyKey(existing.reportDate)}`,
      description: `Konsultan menghapus laporan harian pada kegiatan "${existing.activity.name}".`,
      changes: [
        {
          parameter: 'reportDate',
          oldValue: this.toUtcDateOnlyKey(existing.reportDate),
          newValue: '-',
        },
      ],
    });

    return {
      success: true,
      message: 'Laporan harian berhasil dihapus.',
      data: {
        id: existing.id,
        activityId: existing.activityId,
        activityProgressPercent: activityProgress.progressPercent,
      },
    };
  }

  async enhanceWithAi(dto: EnhanceDailyReportDto, actor: JwtUserPayload) {
    this.assertCanMutate(actor);

    const activityName = sanitizePlainText(dto.activityName);
    const locationSta = sanitizePlainText(dto.locationSta);
    const weatherCondition = sanitizePlainText(dto.weatherCondition);
    const workSummary = sanitizePlainText(dto.workSummary);
    const issues = sanitizeOptionalPlainText(dto.issues) ?? '';

    if (!activityName || !locationSta || !weatherCondition || !workSummary) {
      throw new BadRequestException(
        'Nama kegiatan, lokasi/STA, cuaca, dan ringkasan pekerjaan mentah wajib diisi.',
      );
    }

    const workItems = (dto.workItems ?? []).map((item) => ({
      description: sanitizePlainText(item.description),
      unit: sanitizePlainText(item.unit),
      actualVolume: Number(item.actualVolume),
      notes: sanitizeOptionalPlainText(item.notes) ?? undefined,
    }));

    let aiResult;
    try {
      aiResult = await this.geminiClientService.enhanceDailyReport({
        activityName,
        reportDate: dto.reportDate,
        locationSta,
        weatherCondition,
        workSummary,
        issues,
        workItems,
      });
    } catch (error) {
      if (error instanceof BadGatewayException) {
        throw error;
      }
      this.logger.warn(
        `AI Enhance gagal: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new BadGatewayException(
        'Layanan Gemini AI sedang tidak tersedia atau melebihi batas waktu. Anda tetap dapat menyimpan laporan harian secara manual.',
      );
    }

    // Validasi defensif & sanitasi output JSON AI
    if (
      !aiResult ||
      typeof aiResult.formalWorkSummary !== 'string' ||
      !Array.isArray(aiResult.identifiedRisks) ||
      typeof aiResult.suggestedInstruction !== 'string' ||
      !Array.isArray(aiResult.completenessNotes)
    ) {
      throw new BadGatewayException(
        'Output dari Gemini AI tidak sesuai struktur JSON yang diharapkan. Anda tetap dapat menyimpan laporan secara manual.',
      );
    }

    const sanitizedResult = {
      formalWorkSummary: sanitizePlainText(aiResult.formalWorkSummary),
      identifiedRisks: aiResult.identifiedRisks
        .filter((item): item is string => typeof item === 'string')
        .map((item) => sanitizePlainText(item))
        .filter((item) => item.length > 0),
      suggestedInstruction: sanitizePlainText(aiResult.suggestedInstruction),
      completenessNotes: aiResult.completenessNotes
        .filter((item): item is string => typeof item === 'string')
        .map((item) => sanitizePlainText(item))
        .filter((item) => item.length > 0),
    };

    if (!sanitizedResult.formalWorkSummary) {
      throw new BadGatewayException(
        'Output Gemini AI kosong atau tidak valid. Anda tetap dapat menyimpan laporan secara manual.',
      );
    }

    return {
      success: true,
      data: {
        ...sanitizedResult,
        disclaimer:
          'Draf ini dihasilkan oleh Google Gemini AI sebagai alat bantu penulisan. Mohon periksa dan sesuaikan kembali sebelum diterapkan ke laporan resmi.',
        generatedAt: new Date().toISOString(),
      },
    };
  }
}
