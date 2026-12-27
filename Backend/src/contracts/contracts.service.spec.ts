import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GatewayTimeoutException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { GeminiClientService } from '../ai/gemini-client.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { JwtUserPayload } from '../common/decorators/current-user.decorator';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { ContractsService } from './contracts.service';

const konsultanUser: JwtUserPayload = {
  id: 'konsultan-1',
  username: 'konsultan',
  email: 'konsultan@tatasaka.id',
  role: Role.KONSULTAN,
  fullName: 'CV. Tata Saka Consultant',
};

const dinasUser: JwtUserPayload = {
  id: 'dinas-1',
  username: 'dinas',
  email: 'dinas@dpupr.go.id',
  role: Role.DINAS,
  fullName: 'Dinas PUPR Kabupaten',
};

const baseContract = {
  id: 'contract-1',
  name: 'PEMELIHARAAN BERKALA JL. MT HARYONO',
  activityType: 'Pengawasan Teknis',
  spkNumber: '000.3.3/1128/KONST/BM/X/2026',
  spmkNumber: '000.3.3/1128/KONST/BM/X/2026',
  startDate: new Date('2026-10-20'),
  endDate: new Date('2027-01-18'),
  contractValue: { toString: () => '2450000000' },
  fundingSource: 'APBD Kab. Purbalingga',
  description: 'Pengawasan teknis.',
  status: 'ACTIVE',
  dinasId: 'dinas-1',
  createdById: 'konsultan-1',
  createdAt: new Date('2026-10-20'),
  updatedAt: new Date('2026-10-20'),
  dinas: {
    id: 'dinas-1',
    fullName: 'Dinas PUPR Kabupaten',
    username: 'dinas',
    email: 'dinas@dpupr.go.id',
    companyOrAgency: 'DPUPR Kab. Purbalingga',
  },
  createdBy: { id: 'konsultan-1', fullName: 'CV. Tata Saka Consultant', username: 'konsultan' },
};

const validCreateDto = {
  name: 'PEMELIHARAAN BERKALA JL. MT HARYONO',
  activityType: 'Pengawasan Teknis',
  spkNumber: '000.3.3/1128/KONST/BM/X/2026',
  spmkNumber: '000.3.3/1128/KONST/BM/X/2026',
  startDate: '2026-10-20',
  endDate: '2027-01-18',
  contractValue: 2450000000,
  fundingSource: 'APBD Kab. Purbalingga',
  description: 'Pengawasan teknis.',
  dinasId: 'dinas-1',
};

describe('ContractsService (Task 2)', () => {
  let contractsService: ContractsService;
  let prisma: {
    contract: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    user: { findUnique: jest.Mock; findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditLogsService: { record: jest.Mock };
  let geminiClientService: { reviewContractBrief: jest.Mock };

  beforeEach(async () => {
    prisma = {
      contract: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      user: { findUnique: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue({}) };
    geminiClientService = { reviewContractBrief: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ContractsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditLogsService, useValue: auditLogsService },
        { provide: GeminiClientService, useValue: geminiClientService },
      ],
    }).compile();

    contractsService = moduleRef.get(ContractsService);
  });

  describe('create', () => {
    it('should create a contract, record audit log, and return safe data', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'dinas-1',
        role: Role.DINAS,
        fullName: 'Dinas PUPR Kabupaten',
      });
      prisma.contract.findFirst.mockResolvedValue(null);
      prisma.contract.create.mockResolvedValue(baseContract);

      const result = await contractsService.create(validCreateDto, konsultanUser);

      expect(prisma.contract.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            spkNumber: validCreateDto.spkNumber,
            dinasId: 'dinas-1',
            createdById: 'konsultan-1',
            status: 'ACTIVE',
          }),
        }),
      );
      expect(result.data.id).toBe('contract-1');
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'CONTRACT' }),
      );
    });

    it('should reject endDate earlier than startDate (400)', async () => {
      await expect(
        contractsService.create(
          { ...validCreateDto, endDate: '2026-10-01' },
          konsultanUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject contractValue <= 0 (400)', async () => {
      await expect(
        contractsService.create({ ...validCreateDto, contractValue: 0 }, konsultanUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject dinasId that is not a DINAS account (400)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'konsultan-1',
        role: Role.KONSULTAN,
        fullName: 'Konsultan',
      });

      await expect(contractsService.create(validCreateDto, konsultanUser)).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.contract.create).not.toHaveBeenCalled();
    });

    it('should reject duplicate spkNumber with 409 Conflict', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'dinas-1',
        role: Role.DINAS,
        fullName: 'Dinas PUPR Kabupaten',
      });
      prisma.contract.findFirst.mockResolvedValue({ id: 'other-contract' });

      await expect(contractsService.create(validCreateDto, konsultanUser)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.contract.create).not.toHaveBeenCalled();
    });

    it('should reject DINAS actor with 403 Forbidden', async () => {
      await expect(contractsService.create(validCreateDto, dinasUser)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('findAll', () => {
    it('should scope contracts to dinasId for DINAS role and return pagination meta', async () => {
      prisma.contract.findMany.mockResolvedValue([baseContract]);
      prisma.contract.count.mockResolvedValue(1);

      const result = await contractsService.findAll({ page: 1, limit: 10 }, dinasUser);

      expect(prisma.contract.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { dinasId: 'dinas-1' } }),
      );
      expect(result.data).toHaveLength(1);
      expect(result.meta).toEqual({
        currentPage: 1,
        perPage: 10,
        totalItems: 1,
        totalPages: 1,
      });
    });

    it('should apply search and status filters for KONSULTAN', async () => {
      prisma.contract.findMany.mockResolvedValue([]);
      prisma.contract.count.mockResolvedValue(0);

      await contractsService.findAll(
        { page: 2, limit: 5, search: 'MT HARYONO', status: 'ACTIVE' as any },
        konsultanUser,
      );

      const whereArg = prisma.contract.findMany.mock.calls[0][0].where;
      expect(whereArg.status).toBe('ACTIVE');
      expect(whereArg.OR).toEqual(
        expect.arrayContaining([{ name: { contains: 'MT HARYONO' } }]),
      );
      expect(prisma.contract.findMany.mock.calls[0][0]).toEqual(
        expect.objectContaining({ skip: 5, take: 5 }),
      );
    });
  });

  describe('findOne', () => {
    it('should allow DINAS to read own contract', async () => {
      prisma.contract.findUnique.mockResolvedValue(baseContract);
      const result = await contractsService.findOne('contract-1', dinasUser);
      expect(result.data.id).toBe('contract-1');
    });

    it('should reject DINAS reading another Dinas contract with 403', async () => {
      prisma.contract.findUnique.mockResolvedValue({
        ...baseContract,
        dinasId: 'dinas-lain',
      });
      await expect(contractsService.findOne('contract-1', dinasUser)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should return 404 when contract does not exist', async () => {
      prisma.contract.findUnique.mockResolvedValue(null);
      await expect(contractsService.findOne('missing', konsultanUser)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update & remove', () => {
    it('should update a contract and record audit log', async () => {
      prisma.contract.findUnique.mockResolvedValue(baseContract);
      prisma.contract.findFirst.mockResolvedValue(null);
      prisma.contract.update.mockResolvedValue({
        ...baseContract,
        name: 'NAMA BARU',
        status: 'COMPLETED',
      });

      const result = await contractsService.update(
        'contract-1',
        { name: 'NAMA BARU', status: 'COMPLETED' as any },
        konsultanUser,
      );

      expect(result.data.name).toBe('NAMA BARU');
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'CONTRACT',
          changes: expect.arrayContaining([
            expect.objectContaining({ parameter: 'name', newValue: 'NAMA BARU' }),
          ]),
        }),
      );
    });

    it('should reject duplicate spkNumber on update with 409', async () => {
      prisma.contract.findUnique.mockResolvedValue(baseContract);
      prisma.contract.findFirst.mockResolvedValue({ id: 'other-contract' });

      await expect(
        contractsService.update(
          'contract-1',
          { spkNumber: 'SPK-LAIN-001' },
          konsultanUser,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject DINAS update and delete with 403', async () => {
      await expect(
        contractsService.update('contract-1', { name: 'X' }, dinasUser),
      ).rejects.toThrow(ForbiddenException);
      await expect(contractsService.remove('contract-1', dinasUser)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.contract.delete).not.toHaveBeenCalled();
    });

    it('should delete contract and record DELETE audit log', async () => {
      prisma.contract.findUnique.mockResolvedValue({
        id: 'contract-1',
        name: baseContract.name,
        spkNumber: baseContract.spkNumber,
      });
      prisma.contract.delete.mockResolvedValue({});

      await contractsService.remove('contract-1', konsultanUser);

      expect(prisma.contract.delete).toHaveBeenCalledWith({ where: { id: 'contract-1' } });
      expect(auditLogsService.record).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'CONTRACT' }),
      );
    });
  });

  describe('dinas options', () => {
    it('should return active DINAS accounts only', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'dinas-1', fullName: 'Dinas PUPR Kabupaten' },
      ]);
      const result = await contractsService.findDinasOptions();
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { role: Role.DINAS, isActive: true } }),
      );
      expect(result.data).toHaveLength(1);
    });
  });

  describe('AI Contract Brief', () => {
    it('should call Gemini with contract metadata and return review result', async () => {
      prisma.contract.findUnique.mockResolvedValue(baseContract);
      geminiClientService.reviewContractBrief.mockResolvedValue({
        executiveBrief: 'Kontrak memiliki metadata lengkap.',
        missingOrWeakFields: ['Deskripsi masih singkat.'],
        reviewNotes: ['Pastikan nomor SPMK sesuai dokumen resmi.'],
      });

      const result = await contractsService.brief('contract-1', konsultanUser);

      expect(geminiClientService.reviewContractBrief).toHaveBeenCalledWith(
        expect.objectContaining({
          spkNumber: baseContract.spkNumber,
          contractValue: '2450000000',
        }),
      );
      expect(result.data.executiveBrief).toContain('metadata lengkap');
      expect(result.data.missingOrWeakFields).toHaveLength(1);
      expect(result.data.contractId).toBe('contract-1');
    });

    it('should reject DINAS requesting AI brief for another Dinas contract', async () => {
      prisma.contract.findUnique.mockResolvedValue({
        ...baseContract,
        dinasId: 'dinas-lain',
      });
      await expect(contractsService.brief('contract-1', dinasUser)).rejects.toThrow(
        ForbiddenException,
      );
      expect(geminiClientService.reviewContractBrief).not.toHaveBeenCalled();
    });
  });
});

describe('GeminiClientService - Contract Brief parsing', () => {
  const createService = () =>
    new GeminiClientService({
      get: (key: string) =>
        key === 'GEMINI_API_KEY'
          ? 'test-key'
          : key === 'GEMINI_TIMEOUT_MS'
          ? '50'
          : undefined,
    } as unknown as ConfigService);

  it('should parse and validate a valid contract brief JSON', () => {
    const service = createService();
    const result = service.parseAndValidateContractBrief(
      JSON.stringify({
        executiveBrief: 'Ringkasan kontrak.',
        missingOrWeakFields: ['Deskripsi kosong', '  '],
        reviewNotes: ['Catatan review'],
      }),
    );

    expect(result.executiveBrief).toBe('Ringkasan kontrak.');
    expect(result.missingOrWeakFields).toEqual(['Deskripsi kosong']);
    expect(result.reviewNotes).toEqual(['Catatan review']);
  });

  it('should throw BadGatewayException on malformed JSON or missing fields', () => {
    const service = createService();

    expect(() => service.parseAndValidateContractBrief('{broken-json')).toThrow(
      BadGatewayException,
    );
    expect(() =>
      service.parseAndValidateContractBrief(JSON.stringify({ executiveBrief: 'only brief' })),
    ).toThrow(BadGatewayException);
  });

  it('should throw GatewayTimeoutException when Gemini times out', async () => {
    const service = createService();
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValueOnce(abortErr);

    await expect(
      service.reviewContractBrief({
        name: 'Kontrak',
        activityType: 'Pengawasan Teknis',
        spkNumber: 'SPK-1',
        spmkNumber: 'SPMK-1',
        startDate: new Date('2026-10-20'),
        endDate: new Date('2027-01-18'),
        contractValue: '1000000',
        fundingSource: 'APBD',
        description: null,
        status: 'ACTIVE',
        dinasName: 'Dinas PUPR',
      }),
    ).rejects.toThrow(GatewayTimeoutException);

    fetchSpy.mockRestore();
  });
});
