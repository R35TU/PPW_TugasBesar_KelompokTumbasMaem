import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../common/enums/role.enum';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let usersService: UsersService;
  let prisma: {
    user: { findFirst: jest.Mock; create: jest.Mock; findMany: jest.Mock; count: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditLogsService: { record: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    auditLogsService = { record: jest.fn().mockResolvedValue({}) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditLogsService, useValue: auditLogsService },
      ],
    }).compile();

    usersService = moduleRef.get(UsersService);
  });

  it('should throw ConflictException (409) when username or email already exists', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'existing-id',
      username: 'konsultan',
      email: 'konsultan@tatasaka.id',
    });

    await expect(
      usersService.create({
        username: 'konsultan',
        email: 'baru@tatasaka.id',
        password: 'Password123',
        fullName: 'User Baru',
        role: Role.KONSULTAN,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should create user with hashed password, record audit log, and omit passwordHash', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.user.create.mockImplementation(async ({ data }) => ({
      id: 'new-user-id',
      ...data,
      phone: null,
      companyOrAgency: null,
      avatarUrl: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));

    const result = await usersService.create(
      {
        username: 'dinas_baru',
        email: 'dinas.baru@dpupr.go.id',
        password: 'Password123',
        fullName: 'Dinas Baru',
        role: Role.DINAS,
      },
      {
        id: 'admin-1',
        username: 'admin',
        email: 'admin@tatasaka.id',
        role: 'ADMIN',
        fullName: 'Admin',
      },
    );

    expect(result.data.username).toBe('dinas_baru');
    expect((result.data as any).passwordHash).toBeUndefined();
    expect(prisma.user.create.mock.calls[0][0].data.passwordHash).not.toBe('Password123');
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE', entityType: 'USER' }),
    );
  });
});
