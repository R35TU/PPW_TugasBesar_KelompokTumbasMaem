import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AuditLogInputForAi {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  title: string;
  description: string;
  createdAt: Date;
}

export interface AuditLogAiSummaryResult {
  summary: string;
  notablePatterns: string[];
  recommendations: string[];
}

@Injectable()
export class GeminiClientService {
  private readonly logger = new Logger(GeminiClientService.name);

  constructor(private readonly configService: ConfigService) {}

  async summarizeAuditLogs(
    logs: AuditLogInputForAi[],
  ): Promise<AuditLogAiSummaryResult> {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'GEMINI_API_KEY belum dikonfigurasi pada server.',
      );
    }

    const model =
      this.configService.get<string>('GEMINI_MODEL')?.trim() ||
      'gemini-2.5-flash';
    const timeoutMs = Number(
      this.configService.get<string>('GEMINI_TIMEOUT_MS') || 10000,
    );

    const compactLogs = logs.slice(0, 50).map((log) => ({
      waktu: log.createdAt.toISOString(),
      aktor: log.actorName,
      peran: log.actorRole,
      aksi: log.action,
      entitas: log.entityType,
      judul: log.title,
      deskripsi: log.description,
    }));

    const prompt = [
      'Anda adalah asisten keamanan dan audit trail sistem manajemen proyek konstruksi SAKA-REP.',
      'Ringkas daftar aktivitas AuditLog berikut (maksimal 50 log terbaru) dalam Bahasa Indonesia.',
      'Kembalikan HANYA JSON valid tanpa markdown dengan struktur persis:',
      '{"summary": string, "notablePatterns": string[], "recommendations": string[]}',
      `Data log (${compactLogs.length} baris):`,
      JSON.stringify(compactLogs),
    ].join('\n');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        }),
      });

      if (!response.ok) {
        this.logger.warn(`Gemini API returned status ${response.status}`);
        throw new BadGatewayException(
          `Layanan Gemini AI mengembalikan status ${response.status}.`,
        );
      }

      const payload = (await response.json()) as Record<string, any>;
      const rawText =
        payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';

      return this.parseAndValidateSummary(rawText);
    } catch (error: any) {
      if (error?.name === 'AbortError') {
        throw new GatewayTimeoutException(
          'Permintaan ringkasan ke Google Gemini melebihi batas waktu.',
        );
      }
      if (
        error instanceof BadGatewayException ||
        error instanceof GatewayTimeoutException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      this.logger.error('Gagal memanggil Gemini API', error);
      throw new BadGatewayException(
        'Gagal terhubung ke layanan Google Gemini.',
      );
    } finally {
      clearTimeout(timer);
    }
  }

  parseAndValidateSummary(rawText: string): AuditLogAiSummaryResult {
    if (!rawText || typeof rawText !== 'string') {
      throw new BadGatewayException('Output AI kosong atau tidak valid.');
    }

    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new BadGatewayException('Output AI bukan JSON yang valid.');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new BadGatewayException('Struktur JSON output AI tidak valid.');
    }

    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.summary !== 'string' ||
      !obj.summary.trim() ||
      !Array.isArray(obj.notablePatterns) ||
      !Array.isArray(obj.recommendations)
    ) {
      throw new BadGatewayException(
        'Output AI harus memuat summary, notablePatterns[], dan recommendations[].',
      );
    }

    const notablePatterns = obj.notablePatterns
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());

    const recommendations = obj.recommendations
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());

    return {
      summary: obj.summary.trim(),
      notablePatterns,
      recommendations,
    };
  }
}
