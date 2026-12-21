import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { GeminiClientService } from '../ai/gemini-client.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from './audit-logs.service';

describe('AuditLogsService & GeminiClientService', () => {
  let auditLogsService: AuditLogsService;
  let geminiClientService: GeminiClientService;
  let prisma: { auditLog: { findMany: jest.Mock; count: jest.Mock; create: jest.Mock } };
  let mockGeminiSummarize: jest.Mock;

  beforeEach(async () => {
    prisma = {
      auditLog: {
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
      },
    };
    mockGeminiSummarize = jest.fn();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuditLogsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: GeminiClientService,
          useValue: { summarizeAuditLogs: mockGeminiSummarize },
        },
      ],
    }).compile();

    auditLogsService = moduleRef.get(AuditLogsService);
    geminiClientService = new GeminiClientService({
      get: (key: string) =>
        key === 'GEMINI_API_KEY' ? 'test-key' : key === 'GEMINI_TIMEOUT_MS' ? '50' : undefined,
    } as unknown as ConfigService);
  });

  it('should cap latest logs to 50 and return valid AI summary JSON', async () => {
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'log-1',
        actorName: 'Admin',
        actorRole: 'ADMIN',
        action: 'LOGIN',
        entityType: 'AUTH',
        title: 'Login Berhasil',
        description: 'Admin login',
        createdAt: new Date(),
      },
    ]);
    mockGeminiSummarize.mockResolvedValue({
      summary: 'Aktivitas normal dengan 1 login admin.',
      notablePatterns: ['Login admin terdeteksi.'],
      recommendations: ['Pertahankan rotasi password berkala.'],
    });

    const result = await auditLogsService.summarizeLatestLogs();

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 50 }),
    );
    expect(result.data.summary).toContain('Aktivitas normal');
    expect(result.data.notablePatterns).toHaveLength(1);
    expect(result.data.recommendations).toHaveLength(1);
  });

  it('should throw BadGatewayException on malformed Gemini JSON output', () => {
    expect(() =>
      geminiClientService.parseAndValidateSummary('{broken-json'),
    ).toThrow(BadGatewayException);

    expect(() =>
      geminiClientService.parseAndValidateSummary(JSON.stringify({ summary: 'only summary' })),
    ).toThrow(BadGatewayException);
  });

  it('should throw GatewayTimeoutException when Gemini request times out', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValueOnce(abortErr);

    await expect(geminiClientService.summarizeAuditLogs([])).rejects.toThrow(
      GatewayTimeoutException,
    );

    fetchSpy.mockRestore();
  });
});
