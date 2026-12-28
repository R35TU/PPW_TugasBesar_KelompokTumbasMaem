import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiClientService } from '../ai/gemini-client.service';
import { Role } from '../common/enums/role.enum';
import { ProgressCalculatorService } from './progress-calculator.service';
import { WorkItemsService } from './work-items.service';

describe('WorkItemsService (Unit)', () => {
  let service: WorkItemsService;
  let prismaMock: any;
  let auditLogsMock: any;
  let geminiMock: any;
  let progressCalculator: ProgressCalculatorService;

  const konsultanUser = {
    id: 'konsultan-1',
    username: 'konsultan',
    email: 'konsultan@test.id',
    role: Role.KONSULTAN,
    fullName: 'Konsultan Pengawas',
  };

  const dinasOwner = {
    id: 'dinas-1',
    username: 'dinas1',
    email: 'dinas1@test.id',
    role: Role.DINAS,
    fullName: 'Dinas PUPR',
  };

  const otherDinas = {
    id: 'dinas-2',
    username: 'dinas2',
    email: 'dinas2@test.id',
    role: Role.DINAS,
    fullName: 'Dinas Lain',
  };

  beforeEach(() => {
    prismaMock = {
      activity: {
        findUnique: jest.fn(),
      },
      workItem: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      dailyReportWorkItem: {
        count: jest.fn(),
        groupBy: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prismaMock)),
    };
    auditLogsMock = {
      record: jest.fn().mockResolvedValue(undefined),
    };
    geminiMock = {
      suggestWorkItems: jest.fn(),
    };
    progressCalculator = new ProgressCalculatorService(prismaMock);

    service = new WorkItemsService(
      prismaMock,
      auditLogsMock,
      geminiMock,
      progressCalculator,
    );
  });

  it('should create a work item and recalculate weights deterministically', async () => {
    prismaMock.activity.findUnique.mockResolvedValue({
      id: 'act-1',
      name: 'Ruas 1',
      contractId: 'contract-1',
    });
    prismaMock.workItem.findFirst.mockResolvedValue(null);
    prismaMock.workItem.create.mockResolvedValue({
      id: 'wi-1',
      activityId: 'act-1',
      divisionName: 'Divisi 6',
      paymentCode: '6.3',
      description: 'Laston AC-WC',
      unit: 'ton',
      targetVolume: 100,
      unitPrice: 1500000,
      weightPercent: 0,
    });
    prismaMock.workItem.findMany.mockResolvedValue([
      { id: 'wi-1', targetVolume: 100, unitPrice: 1500000 },
    ]);
    prismaMock.workItem.update.mockResolvedValue({});
    prismaMock.workItem.findUniqueOrThrow.mockResolvedValue({
      id: 'wi-1',
      activityId: 'act-1',
      divisionName: 'Divisi 6',
      paymentCode: '6.3',
      description: 'Laston AC-WC',
      unit: 'ton',
      targetVolume: 100,
      unitPrice: 1500000,
      weightPercent: 100,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const res = await service.create(
      'act-1',
      {
        divisionName: 'Divisi 6',
        paymentCode: '6.3',
        description: 'Laston AC-WC',
        unit: 'ton',
        targetVolume: 100,
        unitPrice: 1500000,
      },
      konsultanUser,
    );

    expect(res.success).toBe(true);
    expect(res.data.weightPercent).toBe(100);
    expect(prismaMock.workItem.update).toHaveBeenCalledWith({
      where: { id: 'wi-1' },
      data: { weightPercent: 100 },
    });
  });

  it('should reject duplicate paymentCode in the same activity with 409 Conflict', async () => {
    prismaMock.activity.findUnique.mockResolvedValue({
      id: 'act-1',
      name: 'Ruas 1',
      contractId: 'contract-1',
    });
    prismaMock.workItem.findFirst.mockResolvedValue({ id: 'existing-wi' });

    await expect(
      service.create(
        'act-1',
        {
          paymentCode: '6.3',
          description: 'Duplicate item',
          unit: 'ton',
          targetVolume: 10,
          unitPrice: 1000,
        },
        konsultanUser,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('should reject negative targetVolume or unitPrice with 400 BadRequest', async () => {
    prismaMock.activity.findUnique.mockResolvedValue({
      id: 'act-1',
      name: 'Ruas 1',
      contractId: 'contract-1',
    });

    await expect(
      service.create(
        'act-1',
        {
          description: 'Invalid item',
          unit: 'm3',
          targetVolume: -1,
          unitPrice: 1000,
        },
        konsultanUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should block deleting a work item already referenced by daily reports with 409 Conflict', async () => {
    prismaMock.workItem.findUnique.mockResolvedValue({
      id: 'wi-used',
      activityId: 'act-1',
      description: 'Laston AC-WC',
      activity: { id: 'act-1', name: 'Ruas 1' },
    });
    prismaMock.dailyReportWorkItem.count.mockResolvedValue(2);

    await expect(service.remove('wi-used', konsultanUser)).rejects.toThrow(
      ConflictException,
    );
    expect(prismaMock.workItem.delete).not.toHaveBeenCalled();
  });

  it('should allow deleting an unused work item and recalculate remaining weights', async () => {
    prismaMock.workItem.findUnique.mockResolvedValue({
      id: 'wi-free',
      activityId: 'act-1',
      description: 'Item Hapus',
      activity: { id: 'act-1', name: 'Ruas 1' },
    });
    prismaMock.dailyReportWorkItem.count.mockResolvedValue(0);
    prismaMock.workItem.delete.mockResolvedValue({});
    prismaMock.workItem.findMany.mockResolvedValue([]);

    await service.remove('wi-free', konsultanUser);

    expect(prismaMock.workItem.delete).toHaveBeenCalledWith({
      where: { id: 'wi-free' },
    });
  });

  it('should enforce DINAS ownership when reading work items and block DINAS mutations', async () => {
    prismaMock.activity.findUnique.mockResolvedValue({
      id: 'act-1',
      name: 'Ruas 1',
      contractId: 'contract-1',
      contract: { id: 'contract-1', dinasId: 'dinas-1' },
    });

    await expect(service.findByActivity('act-1', otherDinas)).rejects.toThrow(
      ForbiddenException,
    );

    prismaMock.workItem.findMany.mockResolvedValue([]);
    const ownRes = await service.findByActivity('act-1', dinasOwner);
    expect(ownRes.success).toBe(true);

    await expect(
      service.create(
        'act-1',
        { description: 'Test', unit: 'm3', targetVolume: 10, unitPrice: 100 },
        dinasOwner,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should return AI suggested work items as draft without auto-saving to DB', async () => {
    prismaMock.activity.findUnique.mockResolvedValue({
      id: 'act-1',
      name: 'Pemeliharaan Jl. MT Haryono',
      location: 'Kec. Purbalingga',
      contractorName: 'PT. Karya',
      contract: {
        id: 'contract-1',
        name: 'Kontrak Jalan',
        activityType: 'Pengawasan Teknis',
      },
      workItems: [{ description: 'Mobilisasi' }],
    });
    geminiMock.suggestWorkItems.mockResolvedValue({
      suggestions: [
        {
          divisionName: 'Divisi 2 - Drainase',
          description: 'Galian Saluran Drainase',
          unit: 'm3',
        },
        {
          divisionName: 'Divisi 6 - Perkerasan Aspal',
          description: 'Laston AC-WC',
          unit: 'ton',
        },
      ],
    });

    const res = await service.suggestWorkItems(
      'act-1',
      { additionalContext: 'Fokus overlay aspal' },
      konsultanUser,
    );

    expect(res.success).toBe(true);
    expect(res.data.suggestions).toHaveLength(2);
    expect(res.data.disclaimer).toContain('draf');
    expect(prismaMock.workItem.create).not.toHaveBeenCalled();
  });

  it('should validate Gemini AI suggestion JSON strictly and reject invalid output', () => {
    const geminiService = new GeminiClientService({
      get: jest.fn(),
    } as unknown as ConfigService);

    const valid = geminiService.parseAndValidateWorkItemSuggestions(
      JSON.stringify({
        suggestions: [
          { divisionName: 'Divisi 1', description: 'Mobilisasi', unit: 'Ls' },
        ],
      }),
    );
    expect(valid.suggestions).toHaveLength(1);

    expect(() =>
      geminiService.parseAndValidateWorkItemSuggestions('not-valid-json'),
    ).toThrow(BadGatewayException);

    expect(() =>
      geminiService.parseAndValidateWorkItemSuggestions(
        JSON.stringify({ suggestions: [] }),
      ),
    ).toThrow(BadGatewayException);
  });
});
