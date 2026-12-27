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

export interface ContractInputForAi {
  name: string;
  activityType: string;
  spkNumber: string;
  spmkNumber: string;
  startDate: Date;
  endDate: Date;
  contractValue: string;
  fundingSource: string;
  description: string | null;
  status: string;
  dinasName: string | null;
}

export interface ContractAiBriefResult {
  executiveBrief: string;
  missingOrWeakFields: string[];
  reviewNotes: string[];
}

@Injectable()
export class GeminiClientService {
  private readonly logger = new Logger(GeminiClientService.name);

  constructor(private readonly configService: ConfigService) {}

  async summarizeAuditLogs(
    logs: AuditLogInputForAi[],
  ): Promise<AuditLogAiSummaryResult> {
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

    const rawText = await this.requestJsonText(prompt);
    return this.parseAndValidateSummary(rawText);
  }

  async reviewContractBrief(
    contract: ContractInputForAi,
  ): Promise<ContractAiBriefResult> {
    const prompt = [
      'Anda adalah asisten administrasi kontrak pengawasan konstruksi SAKA-REP.',
      'Tinjau kelengkapan metadata kontrak berikut dan berikan ringkasan singkat dalam Bahasa Indonesia.',
      'Jangan mengubah, memvalidasi ulang, atau menghitung ulang nilai kontrak, nomor SPK, pemilik dinas, maupun tanggal.',
      'Kembalikan HANYA JSON valid tanpa markdown dengan struktur persis:',
      '{"executiveBrief": string, "missingOrWeakFields": string[], "reviewNotes": string[]}',
      'Data kontrak:',
      JSON.stringify({
        nama: contract.name,
        jenisKegiatan: contract.activityType,
        nomorSpk: contract.spkNumber,
        nomorSpmk: contract.spmkNumber,
        tanggalMulai: contract.startDate.toISOString().slice(0, 10),
        tanggalSelesai: contract.endDate.toISOString().slice(0, 10),
        nilaiKontrak: contract.contractValue,
        sumberDana: contract.fundingSource,
        deskripsi: contract.description || '',
        status: contract.status,
        pemilikDinas: contract.dinasName || '',
      }),
    ].join('\n');

    const rawText = await this.requestJsonText(prompt);
    return this.parseAndValidateContractBrief(rawText);
  }

  private async requestJsonText(prompt: string): Promise<string> {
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
      return payload?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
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

  private parseJsonObject(rawText: string): Record<string, unknown> {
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

    return parsed as Record<string, unknown>;
  }

  private cleanStringArray(items: unknown[]): string[] {
    return items
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }

  parseAndValidateSummary(rawText: string): AuditLogAiSummaryResult {
    const obj = this.parseJsonObject(rawText);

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

    return {
      summary: obj.summary.trim(),
      notablePatterns: this.cleanStringArray(obj.notablePatterns),
      recommendations: this.cleanStringArray(obj.recommendations),
    };
  }

  parseAndValidateContractBrief(rawText: string): ContractAiBriefResult {
    const obj = this.parseJsonObject(rawText);

    if (
      typeof obj.executiveBrief !== 'string' ||
      !obj.executiveBrief.trim() ||
      !Array.isArray(obj.missingOrWeakFields) ||
      !Array.isArray(obj.reviewNotes)
    ) {
      throw new BadGatewayException(
        'Output AI harus memuat executiveBrief, missingOrWeakFields[], dan reviewNotes[].',
      );
    }

    return {
      executiveBrief: obj.executiveBrief.trim(),
      missingOrWeakFields: this.cleanStringArray(obj.missingOrWeakFields),
      reviewNotes: this.cleanStringArray(obj.reviewNotes),
    };
  }
}
