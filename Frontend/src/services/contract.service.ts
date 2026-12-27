import apiClient from './api.client';
import { ApiResponse } from '../types/api.types';
import {
  ContractAiBrief,
  ContractItem,
  CreateContractPayload,
  DinasOption,
  QueryContractsParams,
  UpdateContractPayload,
} from '../types/contract.types';
import { ContractData, Kegiatan } from '../data/sampleContractData';

const LEGACY_KEGIATAN_KEY = 'tata_saka_legacy_kegiatans_data';

export interface CreateKegiatanPayload {
  namaKegiatan: string;
  lokasi: string;
  sumberDana: string;
  kontraktor: string;
  penggunaAnggaran: string;
  stafTeknis1: string;
  stafTeknis2: string;
  siteEngineerKegiatan: string;
}

const mapToLegacyContract = (contract: ContractItem): ContractData => {
  const start = new Date(contract.startDate);
  const end = new Date(contract.endDate);
  const hariKalender = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
  );
  const nilai = Number(contract.contractValue) || 0;

  return {
    id: contract.id,
    jenisKegiatan: contract.activityType,
    namaKontrak: contract.name,
    nomorSpk: contract.spkNumber,
    tglMulaiSpk: String(contract.startDate).slice(0, 10),
    nomorSpmk: contract.spmkNumber,
    tglMulaiSpmk: String(contract.startDate).slice(0, 10),
    tglSelesaiSpmk: String(contract.endDate).slice(0, 10),
    hariKalender,
    nilaiKontrak: new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(nilai),
    instansiDinas: contract.dinas
      ? [contract.dinas.companyOrAgency || contract.dinas.fullName]
      : [],
    sumberDana: contract.fundingSource,
    deskripsi: contract.description || '',
    progressFisik: 0,
    status: contract.status === 'ACTIVE' ? 'Aktif' : 'Selesai',
    strukturOrganisasi: { siteEngineer: '', inspektors: [], administrasi: '' },
    folders: [],
    kegiatans: [],
  };
};

export const contractService = {
  list: (params?: QueryContractsParams): Promise<ApiResponse<ContractItem[]>> => {
    const cleanParams: Record<string, string | number> = {};
    if (params?.page) cleanParams.page = params.page;
    if (params?.limit) cleanParams.limit = params.limit;
    if (params?.search) cleanParams.search = params.search;
    if (params?.status) cleanParams.status = params.status;
    return apiClient.get('/contracts', { params: cleanParams });
  },

  getById: (id: string): Promise<ApiResponse<ContractItem>> =>
    apiClient.get(`/contracts/${id}`),

  create: (payload: CreateContractPayload): Promise<ApiResponse<ContractItem>> =>
    apiClient.post('/contracts', payload),

  update: (id: string, payload: UpdateContractPayload): Promise<ApiResponse<ContractItem>> =>
    apiClient.patch(`/contracts/${id}`, payload),

  remove: (id: string): Promise<void> => apiClient.delete(`/contracts/${id}`),

  dinasOptions: (): Promise<ApiResponse<DinasOption[]>> =>
    apiClient.get('/contracts/dinas-options'),

  aiBrief: (id: string): Promise<ApiResponse<ContractAiBrief>> =>
    apiClient.post(`/ai/contracts/${id}/brief`),

  // Kompatibilitas halaman modul lain (Task 3/4) yang masih memakai bentuk data lama.
  getContracts: async (): Promise<ContractData[]> => {
    try {
      const res = await apiClient.get<any, ApiResponse<ContractItem[]>>('/contracts', {
        params: { limit: 100 },
      });
      return (res.data || []).map(mapToLegacyContract);
    } catch {
      return [];
    }
  },

  getContractById: async (id: string): Promise<ContractData | null> => {
    try {
      const res = await apiClient.get<any, ApiResponse<ContractItem>>(`/contracts/${id}`);
      return res.data ? mapToLegacyContract(res.data) : null;
    } catch {
      return null;
    }
  },

  // Legacy UTS: modul Kegiatan adalah tanggung jawab Task 3.
  createKegiatan: async (
    contractId: string,
    payload: CreateKegiatanPayload
  ): Promise<ApiResponse<Kegiatan>> => {
    const store = contractService.readLegacyKegiatanStore();
    const newKegiatan: Kegiatan = {
      ...payload,
      laporans: [],
      laporanMingguan: [],
      folders: [],
    };
    store[contractId] = [...(store[contractId] || []), newKegiatan];
    localStorage.setItem(LEGACY_KEGIATAN_KEY, JSON.stringify(store));
    return {
      success: true,
      message: 'Kegiatan ruas berhasil ditambahkan.',
      data: newKegiatan,
    };
  },

  updateKegiatan: async (
    contractId: string,
    kegiatanIndex: number,
    payload: Partial<CreateKegiatanPayload>
  ): Promise<ApiResponse<Kegiatan>> => {
    const store = contractService.readLegacyKegiatanStore();
    const list = store[contractId] || [];
    if (!list[kegiatanIndex]) {
      throw new Error('Data kegiatan tidak ditemukan.');
    }
    list[kegiatanIndex] = { ...list[kegiatanIndex], ...payload };
    store[contractId] = list;
    localStorage.setItem(LEGACY_KEGIATAN_KEY, JSON.stringify(store));
    return {
      success: true,
      message: 'Kegiatan ruas berhasil diperbarui.',
      data: list[kegiatanIndex],
    };
  },

  readLegacyKegiatanStore: (): Record<string, Kegiatan[]> => {
    try {
      const raw = localStorage.getItem(LEGACY_KEGIATAN_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },
};

export type { ContractItem };
export default contractService;
