import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '../common/enums/role.enum';
import { ActivitiesService } from './activities.service';

describe('ActivitiesService (Unit)', () => {
  let service: ActivitiesService;
  let prismaMock: any;
  let auditLogsMock: any;
  let progressCalculatorMock: any;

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

  const sampleContract = {
    id: 'contract-1',
    name: 'Kontrak Jalan MT Haryono',
    startDate: new Date('2026-10-01'),
    endDate: new Date('2026-12-31'),
    dinasId: 'dinas-1',
  };

  beforeEach(() => {
    prismaMock = {
      contract: {
        findUnique: jest.fn(),
      },
      activity: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    auditLogsMock = {
      record: jest.fn().mockResolvedValue(undefined),
    };
    progressCalculatorMock = {
      toNumber: (v: any) => Number(v ?? 0),
      calculateContractProgressFromDb: jest.fn().mockResolvedValue({
        contractId: 'contract-1',
        progressPercent: 35,
        activityCount: 1,
        activities: {
          'act-1': {
            activityId: 'act-1',
            progressPercent: 35,
            totalValue: 1000000,
            totalWeightPercent: 100,
            totalWorkItems: 2,
            items: [],
          },
        },
      }),
      calculateActivityProgressFromDb: jest.fn().mockResolvedValue({
        activityId: 'act-1',
        progressPercent: 35,
        totalValue: 1000000,
        totalWeightPercent: 100,
        totalWorkItems: 2,
        items: [],
      }),
    };

    service = new ActivitiesService(
      prismaMock,
      auditLogsMock,
      progressCalculatorMock,
    );
  });

  it('should create an activity within contract period and log audit', async () => {
    prismaMock.contract.findUnique.mockResolvedValue(sampleContract);
    prismaMock.activity.create.mockResolvedValue({
      id: 'act-1',
      contractId: 'contract-1',
      name: 'Ruas 1',
      location: 'Kec. Purbalingga',
      contractorName: 'PT. Karya',
      startDate: new Date('2026-10-10'),
      endDate: new Date('2026-12-20'),
      contractValue: 500000000,
      status: 'ACTIVE',
      contract: sampleContract,
      _count: { workItems: 0, dailyReports: 0 },
    });

    const res = await service.create(
      'contract-1',
      {
        name: 'Ruas 1',
        location: 'Kec. Purbalingga',
        contractorName: 'PT. Karya',
        startDate: '2026-10-10',
        endDate: '2026-12-20',
        contractValue: 500000000,
      },
      konsultanUser,
    );

    expect(res.success).toBe(true);
    expect(res.data.name).toBe('Ruas 1');
    expect(auditLogsMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE', entityType: 'ACTIVITY' }),
    );
  });

  it('should reject endDate earlier than startDate', async () => {
    prismaMock.contract.findUnique.mockResolvedValue(sampleContract);

    await expect(
      service.create(
        'contract-1',
        {
          name: 'Ruas 1',
          location: 'Lokasi',
          contractorName: 'PT. Karya',
          startDate: '2026-11-10',
          endDate: '2026-11-01',
        },
        konsultanUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject activity dates outside parent contract period', async () => {
    prismaMock.contract.findUnique.mockResolvedValue(sampleContract);

    await expect(
      service.create(
        'contract-1',
        {
          name: 'Ruas 1',
          location: 'Lokasi',
          contractorName: 'PT. Karya',
          startDate: '2026-09-15',
          endDate: '2026-12-01',
        },
        konsultanUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should reject DINAS trying to create or delete activity with 403', async () => {
    await expect(
      service.create(
        'contract-1',
        {
          name: 'Ruas 1',
          location: 'Lokasi',
          contractorName: 'PT. Karya',
          startDate: '2026-10-10',
          endDate: '2026-12-01',
        },
        dinasOwner,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(service.remove('act-1', dinasOwner)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should enforce DINAS ownership when reading activities of a contract', async () => {
    prismaMock.contract.findUnique.mockResolvedValue(sampleContract);

    await expect(
      service.findByContract('contract-1', {}, otherDinas),
    ).rejects.toThrow(ForbiddenException);

    prismaMock.activity.findMany.mockResolvedValue([]);
    prismaMock.activity.count.mockResolvedValue(0);

    const ownRes = await service.findByContract('contract-1', {}, dinasOwner);
    expect(ownRes.success).toBe(true);
    expect(ownRes.meta.contractProgressPercent).toBe(35);
  });

  it('should return 404 when contract or activity does not exist', async () => {
    prismaMock.contract.findUnique.mockResolvedValue(null);
    await expect(
      service.findByContract('missing-id', {}, konsultanUser),
    ).rejects.toThrow(NotFoundException);

    prismaMock.activity.findUnique.mockResolvedValue(null);
    await expect(service.findOne('missing-act', konsultanUser)).rejects.toThrow(
      NotFoundException,
    );
  });
});
