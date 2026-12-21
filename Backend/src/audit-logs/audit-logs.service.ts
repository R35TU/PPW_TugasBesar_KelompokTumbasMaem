import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GeminiClientService } from '../ai/gemini-client.service';
import { Role } from '../common/enums/role.enum';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

export interface RecordAuditLogInput {
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  title: string;
  description: string;
  changes?: Array<{ parameter: string; oldValue: string; newValue: string }>;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

@Injectable()
export class AuditLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geminiClientService: GeminiClientService,
  ) {}

  async record(input: RecordAuditLogInput) {
    return this.prisma.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorName: input.actorName,
        actorRole: input.actorRole,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId ?? null,
        title: input.title,
        description: input.description,
        changesJson: input.changes ? JSON.stringify(input.changes) : null,
        metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
        ipAddress: input.ipAddress ?? null,
      },
    });
  }

  private buildScopeWhere(
    query: QueryAuditLogsDto,
    currentUser: JwtUserPayload,
  ): Prisma.AuditLogWhereInput {
    const where: Prisma.AuditLogWhereInput = {};

    if (currentUser.role === Role.DINAS) {
      where.OR = [
        { actorId: currentUser.id },
        { actorRole: Role.DINAS },
      ];
    }

    if (query.action) {
      where.action = query.action.toUpperCase();
    }

    if (query.entityType) {
      where.entityType = query.entityType.toUpperCase();
    }

    if (query.search) {
      const q = query.search;
      const searchFilter: Prisma.AuditLogWhereInput[] = [
        { actorName: { contains: q } },
        { title: { contains: q } },
        { description: { contains: q } },
        { entityType: { contains: q } },
      ];

      if (where.OR) {
        where.AND = [{ OR: where.OR }, { OR: searchFilter }];
        delete where.OR;
      } else {
        where.OR = searchFilter;
      }
    }

    return where;
  }

  private formatLog(log: any) {
    let changes: Array<{ parameter: string; oldValue: string; newValue: string }> = [];
    let metadata: Record<string, unknown> = {};

    try {
      if (log.changesJson) changes = JSON.parse(log.changesJson);
    } catch {
      changes = [];
    }

    try {
      if (log.metadataJson) metadata = JSON.parse(log.metadataJson);
    } catch {
      metadata = {};
    }

    return {
      id: log.id,
      actorId: log.actorId,
      actorName: log.actorName,
      actorRole: log.actorRole,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      title: log.title,
      description: log.description,
      changes,
      metadata,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt,
    };
  }

  async findAll(query: QueryAuditLogsDto, currentUser: JwtUserPayload) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where = this.buildScopeWhere(query, currentUser);

    const [items, totalItems] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      success: true,
      data: items.map((item) => this.formatLog(item)),
      meta: {
        currentPage: page,
        perPage: limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async summarizeLatestLogs() {
    const latestLogs = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const result = await this.geminiClientService.summarizeAuditLogs(
      latestLogs.map((log) => ({
        id: log.id,
        actorName: log.actorName,
        actorRole: log.actorRole,
        action: log.action,
        entityType: log.entityType,
        title: log.title,
        description: log.description,
        createdAt: log.createdAt,
      })),
    );

    return {
      success: true,
      data: {
        ...result,
        totalLogsAnalyzed: latestLogs.length,
        generatedAt: new Date().toISOString(),
      },
    };
  }
}
