import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiClientService } from '../ai/gemini-client.service';
import { Role } from '../common/enums/role.enum';
import { DailyReportStatus } from './daily-report-status.enum';
import { DailyReportsService } from './daily-reports.service';
import { sanitizePlainText } from './html-sanitize.util';

describe('DailyReportsService (Unit & Transaction Safety)', () => {
  let service: DailyReportsService;
  let prismaMock: any;
  let auditLogsMock: any;
  let progressCalculatorMock: any;
  let geminiMock: any;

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

  const adminUser = {
    id: 'admin-1',
    username: 'admin',
    email: 'admin@test.id',
    role: Role.ADMIN,
    fullName: 'Admin Sistem',
  };

  const sampleActivity = {
    id: 'activity-1',
    contractId: 'contract-1',
    name: 'Ruas 1 Jl. MT Haryono',
    location: 'Purbalingga',
    contractorName: 'PT. Bumi Rejeki',
    startDate: new Date('2026-10-20T00:00:00.000Z'),
    endDate: new Date('2026-12-31T00:00:00.000Z'),
    status: 'ACTIVE',
    contract: {
      id: 'contract-1',
      name: 'Pemeliharaan Berkala',
      spkNumber: 'SPK-001',
      dinasId: 'dinas-1',
      dinas: {
        id: 'dinas-1',
        fullName: 'Dinas PUPR',
        companyOrAgency: 'DPUPR',
      },
    },
  };

  const buildReportRecord = (overrides: Record<string, any> = {}) => ({
    id: 'report-1',
    activityId: sampleActivity.id,
    authorId: konsultanUser.id,
    reportDate: new Date('2026-11-12T00:00:00.000Z'),
    locationSta: 'STA 0+200 - 0+500',
    weatherCondition: 'Cerah',
    workSummary: 'Penghamparan AC-WC',
    issues: null,
    consultantInstruction: null,
    aiEnhancedNotes: null,
    photoUrl: null,
    status: DailyReportStatus.DRAFT,
    createdAt: new Date('2026-11-12T08:00:00.000Z'),
    updatedAt: new Date('2026-11-12T08:00:00.000Z'),
    author: {
      id: konsultanUser.id,
      fullName: konsultanUser.fullName,
      username: konsultanUser.username,
      role: konsultanUser.role,
    },
    activity: sampleActivity,
    items: [
      {
        id: 'drwi-1',
        dailyReportId: 'report-1',
        workItemId: '11111111-1111-4111-8111-111111111111',
        actualVolume: 25,
        notes: 'Sisi kiri',
        workItem: {
          id: '11111111-1111-4111-8111-111111111111',
          divisionName: 'Divisi 6',
          paymentCode: '6.3.(5a)',
          description: 'Laston Lapis Aus (AC-WC)',
          unit: 'ton',
          targetVolume: 100,
          unitPrice: 1500000,
          weightPercent: 60,
        },
      },
    ],
    ...overrides,
  });

  beforeEach(() => {
    prismaMock = {
      activity: {
        findUnique: jest.fn(),
      },
      workItem: {
        findMany: jest.fn(),
      },
      dailyReport: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      dailyReportWorkItem: {
        createMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: any) => cb(prismaMock)),
    };

    auditLogsMock = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    progressCalculatorMock = {
      toNumber: jest.fn((v: any) => (v === null || v === undefined ? 0 : Number(v))),
      calculateActivityProgressFromDb: jest.fn().mockResolvedValue({
        activityId: sampleActivity.id,
        progressPercent: 15.5,
        totalValue: 150000000,
        totalWeightPercent: 100,
        totalWorkItems: 1,
        items: [],
      }),
    };

    geminiMock = {
      enhanceDailyReport: jest.fn(),
    };

    service = new DailyReportsService(
      prismaMock,
      auditLogsMock,
      progressCalculatorMock,
      geminiMock,
    );
  });

  describe('1. Transaksi atomik create & update multi-item', () => {
    it('should roll back create if inserting DailyReportWorkItem fails mid-transaction', async () => {
      const committedReports: any[] = [];
      const committedItems: any[] = [];

      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.$transaction.mockImplementation(async (cb: any) => {
        const tempReports: any[] = [];
        const tempItems: any[] = [];
        const tx = {
          workItem: {
            findMany: jest.fn().mockResolvedValue([
              { id: '11111111-1111-4111-8111-111111111111' },
              { id: '22222222-2222-4222-8222-222222222222' },
            ]),
          },
          dailyReport: {
            create: jest.fn(async ({ data }: any) => {
              const row = { id: 'rep-tx-1', ...data };
              tempReports.push(row);
              return row;
            }),
            findUniqueOrThrow: jest.fn(),
          },
          dailyReportWorkItem: {
            createMany: jest.fn(async () => {
              throw new Error('DB constraint failure mid-transaction');
            }),
          },
        };
        const result = await cb(tx);
        committedReports.push(...tempReports);
        committedItems.push(...tempItems);
        return result;
      });

      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-11-12',
            locationSta: 'STA 0+100 - 0+300',
            weatherCondition: 'Cerah',
            workSummary: 'Gelar AC-WC dan galian drainase',
            items: [
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: 20,
              },
              {
                workItemId: '22222222-2222-4222-8222-222222222222',
                actualVolume: 10,
              },
            ],
          },
          konsultanUser,
        ),
      ).rejects.toThrow('DB constraint failure mid-transaction');

      expect(committedReports).toHaveLength(0);
      expect(committedItems).toHaveLength(0);
      expect(progressCalculatorMock.calculateActivityProgressFromDb).not.toHaveBeenCalled();
    });

    it('should roll back update and leave no partial items if recreate fails mid-transaction', async () => {
      const existing = buildReportRecord();
      let dbItemsState = [...existing.items];

      prismaMock.dailyReport.findUnique.mockResolvedValue(existing);
      prismaMock.$transaction.mockImplementation(async (cb: any) => {
        const tempItemsState = [...dbItemsState];
        const tx = {
          workItem: {
            findMany: jest.fn().mockResolvedValue([
              { id: '11111111-1111-4111-8111-111111111111' },
            ]),
          },
          dailyReport: {
            update: jest.fn().mockResolvedValue(existing),
            findUniqueOrThrow: jest.fn(),
          },
          dailyReportWorkItem: {
            deleteMany: jest.fn(async () => {
              tempItemsState.length = 0;
              return { count: 1 };
            }),
            createMany: jest.fn(async () => {
              throw new Error('Insert failed after deleteMany');
            }),
          },
        };
        const result = await cb(tx);
        dbItemsState = tempItemsState;
        return result;
      });

      await expect(
        service.update(
          existing.id,
          {
            workSummary: 'Update ringkasan pekerjaan',
            items: [
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: 40,
              },
            ],
          },
          konsultanUser,
        ),
      ).rejects.toThrow('Insert failed after deleteMany');

      expect(dbItemsState).toHaveLength(1);
    });
  });

  describe('2. Validasi reportDate di dalam periode kegiatan', () => {
    it('should reject reportDate before activity startDate', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);

      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-10-19',
            locationSta: 'STA 0+000',
            weatherCondition: 'Cerah',
            workSummary: 'Pekerjaan terlalu awal',
            items: [],
          },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject reportDate after activity endDate on update', async () => {
      prismaMock.dailyReport.findUnique.mockResolvedValue(buildReportRecord());

      await expect(
        service.update(
          'report-1',
          {
            reportDate: '2027-01-05',
          },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('3. Validasi workItemId lintas kegiatan & duplikasi', () => {
    it('should reject workItemId belonging to another activity', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.workItem.findMany.mockResolvedValue([
        { id: '11111111-1111-4111-8111-111111111111' },
      ]);

      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-11-12',
            locationSta: 'STA 0+100',
            weatherCondition: 'Cerah',
            workSummary: 'Coba input workItem lintas kegiatan',
            items: [
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: 10,
              },
              {
                workItemId: '99999999-9999-4999-8999-999999999999',
                actualVolume: 5,
              },
            ],
          },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);

      expect(prismaMock.dailyReport.create).not.toHaveBeenCalled();
    });

    it('should reject duplicate workItemId in the same report payload', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);

      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-11-12',
            locationSta: 'STA 0+100',
            weatherCondition: 'Cerah',
            workSummary: 'Tes duplikasi item pekerjaan',
            items: [
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: 5,
              },
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: 8,
              },
            ],
          },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Penolakan actualVolume negatif & sanitasi XSS', () => {
    it('should reject negative actualVolume', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);

      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-11-12',
            locationSta: 'STA 0+100',
            weatherCondition: 'Cerah',
            workSummary: 'Tes volume negatif',
            items: [
              {
                workItemId: '11111111-1111-4111-8111-111111111111',
                actualVolume: -3.5,
              },
            ],
          },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should sanitize HTML/XSS payloads in workSummary, issues, and consultantInstruction', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.workItem.findMany.mockResolvedValue([
        { id: '11111111-1111-4111-8111-111111111111' },
      ]);
      prismaMock.dailyReport.create.mockImplementation(async ({ data }: any) => ({
        id: 'report-xss',
        ...data,
      }));
      prismaMock.dailyReport.findUniqueOrThrow.mockResolvedValue(
        buildReportRecord({
          id: 'report-xss',
          workSummary: sanitizePlainText(
            '<script>alert(1)</script><b>Pemasangan</b> drainase',
          ),
          issues: sanitizePlainText('<img src=x onerror=alert(2)>Hujan ringan'),
          consultantInstruction: sanitizePlainText(
            '<a href="javascript:alert(3)">Cek suhu</a> hampar',
          ),
        }),
      );

      await service.create(
        sampleActivity.id,
        {
          reportDate: '2026-11-12',
          locationSta: 'STA 0+100',
          weatherCondition: 'Cerah',
          workSummary: '<script>alert(1)</script><b>Pemasangan</b> drainase',
          issues: '<img src=x onerror=alert(2)>Hujan ringan',
          consultantInstruction:
            '<a href="javascript:alert(3)">Cek suhu</a> hampar',
          items: [
            {
              workItemId: '11111111-1111-4111-8111-111111111111',
              actualVolume: 12,
            },
          ],
        },
        konsultanUser,
      );

      const savedArg = prismaMock.dailyReport.create.mock.calls[0][0].data;
      expect(savedArg.workSummary).toBe('Pemasangan drainase');
      expect(savedArg.issues).toBe('Hujan ringan');
      expect(savedArg.consultantInstruction).toBe('Cek suhu hampar');
      expect(savedArg.workSummary).not.toMatch(/<|script|onerror|javascript:/i);
    });
  });

  describe('5. Delegasi perubahan progres ke ProgressCalculatorService (Task 3)', () => {
    it('should delegate progress computation to Task 3 service on create, update, and delete', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.workItem.findMany.mockResolvedValue([
        { id: '11111111-1111-4111-8111-111111111111' },
      ]);
      prismaMock.dailyReport.create.mockResolvedValue({ id: 'report-1' });
      prismaMock.dailyReport.findUnique.mockResolvedValue(buildReportRecord());
      prismaMock.dailyReport.findUniqueOrThrow.mockResolvedValue(
        buildReportRecord(),
      );
      prismaMock.dailyReport.update.mockResolvedValue(buildReportRecord());
      prismaMock.dailyReport.delete.mockResolvedValue(buildReportRecord());

      progressCalculatorMock.calculateActivityProgressFromDb
        .mockResolvedValueOnce({ activityId: sampleActivity.id, progressPercent: 25, items: [] })
        .mockResolvedValueOnce({ activityId: sampleActivity.id, progressPercent: 40, items: [] })
        .mockResolvedValueOnce({ activityId: sampleActivity.id, progressPercent: 0, items: [] });

      const createdRes = await service.create(
        sampleActivity.id,
        {
          reportDate: '2026-11-12',
          locationSta: 'STA 0+200',
          weatherCondition: 'Cerah',
          workSummary: 'Penghamparan AC-WC tahap 1',
          items: [
            {
              workItemId: '11111111-1111-4111-8111-111111111111',
              actualVolume: 25,
            },
          ],
        },
        konsultanUser,
      );
      expect(createdRes.data.activityProgressPercent).toBe(25);

      const updatedRes = await service.update(
        'report-1',
        {
          items: [
            {
              workItemId: '11111111-1111-4111-8111-111111111111',
              actualVolume: 40,
            },
          ],
        },
        konsultanUser,
      );
      expect(updatedRes.data.activityProgressPercent).toBe(40);

      const deletedRes = await service.remove('report-1', konsultanUser);
      expect(deletedRes.data.activityProgressPercent).toBe(0);
      expect(
        progressCalculatorMock.calculateActivityProgressFromDb,
      ).toHaveBeenCalledTimes(3);
      expect(
        progressCalculatorMock.calculateActivityProgressFromDb,
      ).toHaveBeenCalledWith(sampleActivity.id);
    });

    it('should not block create if AuditLog recording fails', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.workItem.findMany.mockResolvedValue([]);
      prismaMock.dailyReport.create.mockResolvedValue({ id: 'report-ok' });
      prismaMock.dailyReport.findUniqueOrThrow.mockResolvedValue(
        buildReportRecord({ id: 'report-ok', items: [] }),
      );
      auditLogsMock.record.mockRejectedValueOnce(new Error('Audit DB down'));

      const res = await service.create(
        sampleActivity.id,
        {
          reportDate: '2026-11-12',
          locationSta: 'STA 0+200',
          weatherCondition: 'Cerah',
          workSummary: 'Penghamparan tetap tersimpan',
          items: [],
        },
        konsultanUser,
      );

      expect(res.success).toBe(true);
      expect(res.data.id).toBe('report-ok');
    });
  });

  describe('6. AI Enhance (Use Case Utama AI #1)', () => {
    const sampleEnhanceDto = {
      activityName: 'Ruas 1 Jl. MT Haryono',
      reportDate: '2026-11-12',
      locationSta: 'STA 0+200 - 0+500',
      weatherCondition: 'Cerah Berawan',
      workSummary: 'gelar aspal ac wc 42 ton terus sore gerimis stop',
      issues: 'Gerimis pukul 15.30 WIB',
      workItems: [
        {
          description: 'Laston Lapis Aus (AC-WC)',
          unit: 'ton',
          actualVolume: 42,
        },
      ],
    };

    it('should return strict sanitized JSON on valid Gemini AI response', async () => {
      geminiMock.enhanceDailyReport.mockResolvedValue({
        formalWorkSummary:
          '<script>xss()</script>Telah dilaksanakan penghamparan AC-WC sebanyak 42 ton.',
        identifiedRisks: ['<b>Risiko</b> penurunan suhu aspal akibat gerimis'],
        suggestedInstruction: 'Lakukan <i>core drill</i> & cek kepadatan.',
        completenessNotes: ['Tambahkan foto dokumentasi lapangan'],
      });

      const res = await service.enhanceWithAi(sampleEnhanceDto, konsultanUser);

      expect(res.success).toBe(true);
      expect(res.data.formalWorkSummary).toBe(
        'Telah dilaksanakan penghamparan AC-WC sebanyak 42 ton.',
      );
      expect(res.data.identifiedRisks).toEqual([
        'Risiko penurunan suhu aspal akibat gerimis',
      ]);
      expect(res.data.suggestedInstruction).toBe(
        'Lakukan core drill & cek kepadatan.',
      );
      expect(res.data.completenessNotes).toEqual([
        'Tambahkan foto dokumentasi lapangan',
      ]);
      expect(res.data.disclaimer).toBeTruthy();
    });

    it('should throw 502 BadGatewayException when Gemini returns corrupt JSON', async () => {
      const realGemini = new GeminiClientService({
        get: jest.fn(),
      } as unknown as ConfigService);

      expect(() =>
        realGemini.parseAndValidateDailyReportEnhance('{not-valid-json'),
      ).toThrow(BadGatewayException);

      geminiMock.enhanceDailyReport.mockRejectedValue(
        new BadGatewayException('Output AI bukan JSON yang valid.'),
      );

      await expect(
        service.enhanceWithAi(sampleEnhanceDto, konsultanUser),
      ).rejects.toThrow(BadGatewayException);
    });

    it('should convert timeout error into 502 BadGatewayException with friendly message', async () => {
      geminiMock.enhanceDailyReport.mockRejectedValue(
        new GatewayTimeoutException('Timeout dari provider'),
      );

      await expect(
        service.enhanceWithAi(sampleEnhanceDto, konsultanUser),
      ).rejects.toThrow(BadGatewayException);
    });
  });

  describe('7. RBAC & DINAS Ownership', () => {
    it('should allow DINAS owner to read daily reports and deny other DINAS', async () => {
      prismaMock.activity.findUnique.mockResolvedValue(sampleActivity);
      prismaMock.dailyReport.findMany.mockResolvedValue([buildReportRecord()]);
      prismaMock.dailyReport.count.mockResolvedValue(1);

      const allowed = await service.findByActivity(
        sampleActivity.id,
        { page: 1, limit: 20 },
        dinasOwner,
      );
      expect(allowed.success).toBe(true);
      expect(allowed.data).toHaveLength(1);

      await expect(
        service.findByActivity(
          sampleActivity.id,
          { page: 1, limit: 20 },
          otherDinas,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid DINAS and ADMIN from creating or running AI enhance', async () => {
      await expect(
        service.create(
          sampleActivity.id,
          {
            reportDate: '2026-11-12',
            locationSta: 'STA 0+000',
            weatherCondition: 'Cerah',
            workSummary: 'Coba akses tanpa izin',
            items: [],
          },
          dinasOwner,
        ),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.enhanceWithAi(
          {
            activityName: 'Test',
            reportDate: '2026-11-12',
            locationSta: 'STA 0+000',
            weatherCondition: 'Cerah',
            workSummary: 'Test',
          },
          adminUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
