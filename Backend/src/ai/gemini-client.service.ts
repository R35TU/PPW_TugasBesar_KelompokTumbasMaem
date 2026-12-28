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

export interface WorkItemSuggestionInputForAi {
  activityName: string;
  location: string;
  contractorName: string;
  contractName: string;
  contractActivityType: string;
  existingDescriptions: string[];
  additionalContext?: string;
}

export interface WorkItemSuggestionItem {
  divisionName: string;
  description: string;
  unit: string;
}

export interface WorkItemSuggestionsAiResult {
  suggestions: WorkItemSuggestionItem[];
}

export interface DailyReportWorkItemInputForAi {
  description: string;
  unit: string;
  actualVolume: number;
  notes?: string;
}

export interface DailyReportEnhanceInputForAi {
  activityName: string;
  reportDate: string;
  locationSta: string;
  weatherCondition: string;
  workSummary: string;
  issues?: string;
  workItems: DailyReportWorkItemInputForAi[];
}

export interface DailyReportEnhanceAiResult {
  formalWorkSummary: string;
  identifiedRisks: string[];
  suggestedInstruction: string;
  completenessNotes: string[];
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

  async suggestWorkItems(
    input: WorkItemSuggestionInputForAi,
  ): Promise<WorkItemSuggestionsAiResult> {
    const prompt = [
      'Anda adalah asisten teknis penyusunan RKK Ringkas (daftar item pekerjaan konstruksi) pada sistem SAKA-REP.',
      'Berdasarkan nama kegiatan, lokasi, dan konteks kontrak berikut, sarankan 4 hingga 8 draf item pekerjaan awal yang relevan dalam Bahasa Indonesia.',
      'Jangan menghitung bobot persen, volume target, harga satuan, maupun progres fisik. Pengguna akan memilih dan melengkapi angka secara manual.',
      'Hindari duplikasi dengan item pekerjaan yang sudah ada.',
      'Kembalikan HANYA JSON valid tanpa markdown dengan struktur persis:',
      '{"suggestions": [{"divisionName": string, "description": string, "unit": string}]}',
      'Contoh satuan umum: Ls, m1, m2, m3, kg, ton, unit, titik.',
      'Data kegiatan:',
      JSON.stringify({
        namaKegiatan: input.activityName,
        lokasi: input.location,
        kontraktor: input.contractorName,
        namaKontrak: input.contractName,
        jenisKegiatanKontrak: input.contractActivityType,
        itemSudahAda: input.existingDescriptions.slice(0, 30),
        catatanTambahan: input.additionalContext || '',
      }),
    ].join('\n');

    const rawText = await this.requestJsonText(prompt);
    return this.parseAndValidateWorkItemSuggestions(rawText);
  }

  async enhanceDailyReport(
    input: DailyReportEnhanceInputForAi,
  ): Promise<DailyReportEnhanceAiResult> {
    const compactItems = (input.workItems || []).slice(0, 50).map((item) => ({
      uraian: item.description,
      satuan: item.unit,
      volumeRealisasi: item.actualVolume,
      catatan: item.notes || '',
    }));

    const prompt = [
      'Anda adalah asisten teknis penyusunan laporan harian pengawasan konstruksi SAKA-REP (Use Case Utama AI #1).',
      'Rapikan ringkasan pekerjaan mentah menjadi bahasa laporan teknis yang formal dalam Bahasa Indonesia.',
      'Identifikasi potensi risiko teknis/lapangan, sarankan instruksi pengawas yang konstruktif, dan catat kekurangan kelengkapan laporan.',
      'Jangan mengarang angka volume baru, mengubah volume realisasi, maupun menghitung bobot atau progres fisik.',
      'Kembalikan HANYA JSON valid tanpa markdown dan tanpa tag HTML dengan struktur persis:',
      '{"formalWorkSummary": string, "identifiedRisks": string[], "suggestedInstruction": string, "completenessNotes": string[]}',
      'Data laporan harian:',
      JSON.stringify({
        namaKegiatan: input.activityName,
        tanggal: input.reportDate,
        lokasiSta: input.locationSta,
        cuaca: input.weatherCondition,
        ringkasanMentah: input.workSummary,
        kendala: input.issues || '',
        realisasiItemPekerjaan: compactItems,
      }),
    ].join('\n');

    try {
      const rawText = await this.requestJsonText(prompt);
      return this.parseAndValidateDailyReportEnhance(rawText);
    } catch (error) {
      if (error instanceof GatewayTimeoutException) {
        throw new BadGatewayException(
          'Permintaan analisis ke layanan Gemini AI melebihi batas waktu. Anda tetap dapat menyimpan laporan secara manual.',
        );
      }
      if (error instanceof ServiceUnavailableException) {
        throw new BadGatewayException(
          'Layanan Gemini AI belum terkonfigurasi. Anda tetap dapat menyimpan laporan secara manual.',
        );
      }
      if (error instanceof BadGatewayException) {
        throw error;
      }
      this.logger.error('Gagal memproses AI enhance laporan harian', error);
      throw new BadGatewayException(
        'Layanan Gemini AI sedang tidak dapat diakses. Anda tetap dapat menyimpan laporan secara manual.',
      );
    }
  }

  private async requestJsonText(prompt: string): Promise<string> {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY')?.trim();
    if (
      !apiKey ||
      apiKey.toLowerCase().startsWith('replace-with-') ||
      apiKey === 'api-key-google-ai-studio'
    ) {
      throw new ServiceUnavailableException(
        'GEMINI_API_KEY belum diisi dengan API Key asli pada file Backend/.env.',
      );
    }

    const model =
      this.configService.get<string>('GEMINI_MODEL')?.trim() ||
      'gemini-3.5-flash-lite';
    const timeoutMs = Number(
      this.configService.get<string>('GEMINI_TIMEOUT_MS') || 20000,
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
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
        let providerMessage = '';
        try {
          const errBody = (await response.json()) as Record<string, any>;
          providerMessage = errBody?.error?.message || '';
        } catch {
          providerMessage = '';
        }
        this.logger.warn(
          `Gemini API returned status ${response.status}${providerMessage ? `: ${providerMessage}` : ''}`,
        );
        throw new BadGatewayException(
          `Layanan Gemini AI mengembalikan status ${response.status}${providerMessage ? ` (${providerMessage})` : ''}.`,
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

  parseAndValidateWorkItemSuggestions(
    rawText: string,
  ): WorkItemSuggestionsAiResult {
    const obj = this.parseJsonObject(rawText);

    if (!Array.isArray(obj.suggestions)) {
      throw new BadGatewayException(
        'Output AI harus memuat array suggestions[].',
      );
    }

    const suggestions: WorkItemSuggestionItem[] = [];
    for (const item of obj.suggestions) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const record = item as Record<string, unknown>;
      const divisionName =
        typeof record.divisionName === 'string' && record.divisionName.trim()
          ? record.divisionName.trim().slice(0, 100)
          : 'Umum';
      const description =
        typeof record.description === 'string' ? record.description.trim().slice(0, 200) : '';
      const unit =
        typeof record.unit === 'string' ? record.unit.trim().slice(0, 30) : '';

      if (!description || !unit) continue;
      suggestions.push({ divisionName, description, unit });
      if (suggestions.length >= 12) break;
    }

    if (suggestions.length === 0) {
      throw new BadGatewayException(
        'Output AI tidak memuat saran item pekerjaan yang valid.',
      );
    }

    return { suggestions };
  }

  private stripHtmlFromAiText(value: string): string {
    return value
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/javascript\s*:/gi, '')
      .trim();
  }

  parseAndValidateDailyReportEnhance(
    rawText: string,
  ): DailyReportEnhanceAiResult {
    const obj = this.parseJsonObject(rawText);

    if (
      typeof obj.formalWorkSummary !== 'string' ||
      !obj.formalWorkSummary.trim() ||
      !Array.isArray(obj.identifiedRisks) ||
      typeof obj.suggestedInstruction !== 'string' ||
      !Array.isArray(obj.completenessNotes)
    ) {
      throw new BadGatewayException(
        'Output AI tidak sesuai skema JSON yang diharapkan (formalWorkSummary, identifiedRisks[], suggestedInstruction, completenessNotes[]).',
      );
    }

    const formalWorkSummary = this.stripHtmlFromAiText(obj.formalWorkSummary);
    if (!formalWorkSummary) {
      throw new BadGatewayException(
        'Output AI menghasilkan formalWorkSummary kosong setelah sanitasi.',
      );
    }

    return {
      formalWorkSummary,
      identifiedRisks: this.cleanStringArray(obj.identifiedRisks)
        .map((item) => this.stripHtmlFromAiText(item))
        .filter((item) => item.length > 0),
      suggestedInstruction: this.stripHtmlFromAiText(obj.suggestedInstruction),
      completenessNotes: this.cleanStringArray(obj.completenessNotes)
        .map((item) => this.stripHtmlFromAiText(item))
        .filter((item) => item.length > 0),
    };
  }
}
