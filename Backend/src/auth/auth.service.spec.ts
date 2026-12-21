import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let prisma: { user: { findFirst: jest.Mock; findUnique: jest.Mock; update: jest.Mock } };
  let jwtService: { signAsync: jest.Mock };
  let auditLogsService: { record: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('signed-jwt-token') };
    auditLogsService = { record: jest.fn().mockResolvedValue({}) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwtService },
        { provide: UsersService, useValue: { create: jest.fn() } },
        { provide: AuditLogsService, useValue: auditLogsService },
      ],
    }).compile();

    authService = moduleRef.get(AuthService);
  });

  it('should verify bcrypt password, issue JWT, record audit log, and hide passwordHash', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      username: 'konsultan',
      email: 'konsultan@tatasaka.id',
      passwordHash,
      fullName: 'CV. Tata Saka',
      phone: null,
      companyOrAgency: 'CV. Tata Saka Consultant',
      role: 'KONSULTAN',
      isActive: true,
      avatarUrl: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const result = await authService.login({
      username: 'konsultan',
      password: 'password123',
    });

    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'user-1', role: 'KONSULTAN' }),
    );
    expect(result.data.token).toBe('signed-jwt-token');
    expect((result.data.user as any).passwordHash).toBeUndefined();
    expect(auditLogsService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'LOGIN', actorId: 'user-1' }),
    );
  });

  it('should throw UnauthorizedException when password does not match bcrypt hash', async () => {
    const passwordHash = await bcrypt.hash('password123', 10);
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      username: 'konsultan',
      email: 'konsultan@tatasaka.id',
      passwordHash,
      fullName: 'CV. Tata Saka',
      role: 'KONSULTAN',
      isActive: true,
    });

    await expect(
      authService.login({ username: 'konsultan', password: 'wrongpassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
