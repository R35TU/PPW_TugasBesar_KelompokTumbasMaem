import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  Building2,
  FileText,
  Save,
  ArrowLeft,
  Info,
} from 'lucide-react';
import { contractService } from '../../services/contract.service';
import {
  ContractStatus,
  CreateContractPayload,
  DinasOption,
} from '../../types/contract.types';
import { useToastStore } from '../../store/toastStore';
import { SuccessStateModal } from '../../components/ui/SuccessStateModal';
import {
  formatRupiah,
  parseRupiahToNumber,
  validateDateRange,
  validateDocumentNumber,
  validateRequired,
} from '../../utils/validation';

const JENIS_KEGIATAN_OPTIONS = [
  'Pengawasan Teknis',
  'Perencanaan Teknis',
  'Manajemen Konstruksi',
  'Pengawasan Berkala',
];

const getErrorMessage = (err: any, fallback: string) => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg || fallback;
};

export const FormKontrak: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEditMode = Boolean(id);
  const toastError = useToastStore((s) => s.showError);
  const toastSuccess = useToastStore((s) => s.showSuccess);

  const [name, setName] = useState('');
  const [activityType, setActivityType] = useState(JENIS_KEGIATAN_OPTIONS[0]);
  const [spkNumber, setSpkNumber] = useState('');
  const [spmkNumber, setSpmkNumber] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contractValueDisplay, setContractValueDisplay] = useState('');
  const [fundingSource, setFundingSource] = useState('');
  const [dinasId, setDinasId] = useState('');
  const [status, setStatus] = useState<ContractStatus>('ACTIVE');
  const [description, setDescription] = useState('');
  const [dinasOptions, setDinasOptions] = useState<DinasOption[]>([]);

  const [isLoading, setIsLoading] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [savedContractId, setSavedContractId] = useState<string | null>(null);
  const [successDetails, setSuccessDetails] = useState<Array<{ label: string; value: string }>>([]);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        setIsFetching(true);

        const optionsRes = await contractService.dinasOptions();
        let options = optionsRes.data || [];

        if (isEditMode && id) {
          const res = await contractService.getById(id);
          const data = res.data;
          if (data) {
            setName(data.name);
            setActivityType(data.activityType);
            setSpkNumber(data.spkNumber);
            setSpmkNumber(data.spmkNumber);
            setStartDate(String(data.startDate).slice(0, 10));
            setEndDate(String(data.endDate).slice(0, 10));
            setContractValueDisplay(formatRupiah(data.contractValue));
            setFundingSource(data.fundingSource);
            setStatus(data.status);
            setDescription(data.description || '');
            setDinasId(data.dinasId || '');

            if (data.dinas && !options.some((o) => o.id === data.dinas?.id)) {
              options = [
                ...options,
                {
                  id: data.dinas.id,
                  fullName: data.dinas.fullName,
                  username: data.dinas.username,
                  email: data.dinas.email || '',
                  companyOrAgency: data.dinas.companyOrAgency,
                },
              ];
            }
          }
        }

        setDinasOptions(options);
      } catch (err: any) {
        toastError(getErrorMessage(err, 'Gagal memuat data formulir kontrak.'));
        if (isEditMode && err?.response?.status === 403) {
          navigate('/kontrak', { replace: true });
        }
      } finally {
        setIsFetching(false);
      }
    };

    loadInitial();
  }, [id, isEditMode, navigate, toastError]);

  const handleContractValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setContractValueDisplay(formatRupiah(e.target.value));
    if (errors.contractValue) {
      setErrors((prev) => ({ ...prev, contractValue: '' }));
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    const errName = validateRequired(name, 'Nama Paket Kontrak');
    if (errName) newErrors.name = errName;
    else if (name.trim().length < 3) {
      newErrors.name = 'Nama kontrak minimal 3 karakter.';
    }

    const errType = validateRequired(activityType, 'Jenis Kegiatan');
    if (errType) newErrors.activityType = errType;

    const errSpk = validateDocumentNumber(spkNumber, 'Nomor SPK');
    if (errSpk) newErrors.spkNumber = errSpk;

    const errSpmk = validateDocumentNumber(spmkNumber, 'Nomor SPMK');
    if (errSpmk) newErrors.spmkNumber = errSpmk;

    const errStart = validateRequired(startDate, 'Tanggal Mulai');
    if (errStart) newErrors.startDate = errStart;

    const errEnd = validateRequired(endDate, 'Tanggal Selesai');
    if (errEnd) newErrors.endDate = errEnd;

    if (!errStart && !errEnd) {
      const errRange = validateDateRange(startDate, endDate);
      if (errRange) newErrors.endDate = errRange;
    }

    const numericNilai = parseRupiahToNumber(contractValueDisplay);
    if (!contractValueDisplay || numericNilai <= 0) {
      newErrors.contractValue = 'Nilai kontrak harus lebih besar dari Rp 0.';
    }

    const errFunding = validateRequired(fundingSource, 'Sumber Dana');
    if (errFunding) newErrors.fundingSource = errFunding;

    const errDinas = validateRequired(dinasId, 'Akun Dinas');
    if (errDinas) newErrors.dinasId = 'Akun Dinas wajib dipilih.';

    if (description.trim().length > 2000) {
      newErrors.description = 'Deskripsi maksimal 2000 karakter.';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      toastError('Mohon periksa kolom formulir yang belum sesuai ketentuan.', 'Validasi Form Gagal');
      return;
    }

    try {
      setIsLoading(true);

      const payload: CreateContractPayload = {
        name: name.trim(),
        activityType: activityType.trim(),
        spkNumber: spkNumber.trim(),
        spmkNumber: spmkNumber.trim(),
        startDate,
        endDate,
        contractValue: parseRupiahToNumber(contractValueDisplay),
        fundingSource: fundingSource.trim(),
        description: description.trim() || undefined,
        status,
        dinasId,
      };

      if (isEditMode && id) {
        const res = await contractService.update(id, payload);
        setSavedContractId(res.data.id);
        toastSuccess(res.message || 'Kontrak pengawasan berhasil diperbarui.', 'Berhasil Diperbarui');
        setSuccessDetails([
          { label: 'Nama Paket', value: res.data.name },
          { label: 'Nomor SPK', value: res.data.spkNumber },
          { label: 'Nilai Kontrak', value: formatRupiah(res.data.contractValue) },
          { label: 'Metode Pengiriman', value: 'HTTP PATCH (Update)' },
        ]);
      } else {
        const res = await contractService.create(payload);
        setSavedContractId(res.data.id);
        toastSuccess(res.message || 'Kontrak pengawasan berhasil dibuat.', 'Kontrak Tersimpan');
        setSuccessDetails([
          { label: 'Nama Paket', value: res.data.name },
          { label: 'Nomor SPK', value: res.data.spkNumber },
          { label: 'Nilai Kontrak', value: formatRupiah(res.data.contractValue) },
          { label: 'Metode Pengiriman', value: 'HTTP POST (Create)' },
        ]);
      }

      setShowSuccessModal(true);
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Gagal menyimpan data kontrak. Silakan coba kembali.'), 'Terjadi Kesalahan');
    } finally {
      setIsLoading(false);
    }
  };

  if (isFetching && !showSuccessModal) {
    return (
      <div className="py-20 text-center">
        <div className="w-10 h-10 border-4 border-corporate-navy border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-corporate-slate">Memuat data kontrak...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/kontrak"
          className="p-2 rounded-xl text-corporate-slate hover:text-corporate-navy hover:bg-white border border-corporate-border transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-corporate-navy tracking-tight">
            {isEditMode ? 'Edit Kontrak Pengawasan' : 'Tambah Kontrak Pengawasan'}
          </h1>
          <p className="text-xs text-corporate-slate mt-0.5">
            Modul formulir manajemen kontrak konsultan pengawas CV. Tata Saka Consultant
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <FileText className="w-4 h-4" />
            <span>1. Data Pokok Kontrak Pengawasan</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
              Nama Paket Kontrak Pengawasan <span className="text-status-danger">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder="Contoh: PEMELIHARAAN BERKALA JL. MT HARYONO"
              className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                errors.name
                  ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                  : 'border-corporate-border focus:border-corporate-navy'
              }`}
            />
            {errors.name && (
              <span className="text-[11px] font-medium text-status-danger mt-1 block">
                {errors.name}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Jenis Kegiatan / Layanan <span className="text-status-danger">*</span>
              </label>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm text-slate-800 focus:outline-none focus:border-corporate-navy focus:bg-white cursor-pointer"
              >
                {JENIS_KEGIATAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Sumber Pendanaan <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={fundingSource}
                onChange={(e) => {
                  setFundingSource(e.target.value);
                  if (errors.fundingSource) setErrors((prev) => ({ ...prev, fundingSource: '' }));
                }}
                placeholder="Contoh: APBD Kab. Purbalingga TA 2026"
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.fundingSource
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.fundingSource && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.fundingSource}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Nilai Kontrak Pengawasan (IDR) <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={contractValueDisplay}
                onChange={handleContractValueChange}
                placeholder="Rp 2.450.000.000"
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm font-bold text-slate-800 focus:outline-none focus:bg-white ${
                  errors.contractValue
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.contractValue && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.contractValue}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Status Kontrak <span className="text-status-danger">*</span>
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ContractStatus)}
                className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm text-slate-800 focus:outline-none focus:border-corporate-navy focus:bg-white cursor-pointer"
              >
                <option value="ACTIVE">Aktif</option>
                <option value="COMPLETED">Selesai</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
              Deskripsi Singkat Lingkup Kegiatan
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
              }}
              placeholder="Uraikan lingkup pekerjaan pengawasan, ruas yang ditangani, dsb."
              className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white resize-none ${
                errors.description
                  ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                  : 'border-corporate-border focus:border-corporate-navy'
              }`}
            />
            {errors.description && (
              <span className="text-[11px] font-medium text-status-danger mt-1 block">
                {errors.description}
              </span>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <FileText className="w-4 h-4" />
            <span>2. Legalitas Surat & Jangka Waktu Pelaksanaan (SPK & SPMK)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Nomor Surat Perintah Kerja (SPK) <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={spkNumber}
                onChange={(e) => {
                  setSpkNumber(e.target.value);
                  if (errors.spkNumber) setErrors((prev) => ({ ...prev, spkNumber: '' }));
                }}
                placeholder="000.3.3/1128/KONST/BM/X/2026"
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.spkNumber
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.spkNumber && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.spkNumber}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Nomor Surat Perintah Mulai Kerja (SPMK) <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={spmkNumber}
                onChange={(e) => {
                  setSpmkNumber(e.target.value);
                  if (errors.spmkNumber) setErrors((prev) => ({ ...prev, spmkNumber: '' }));
                }}
                placeholder="000.3.3/1128/KONST/BM/X/2026"
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.spmkNumber
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.spmkNumber && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.spmkNumber}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Tanggal Mulai Kontrak <span className="text-status-danger">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (errors.startDate) setErrors((prev) => ({ ...prev, startDate: '' }));
                }}
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.startDate
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.startDate && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.startDate}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Tanggal Selesai Kontrak <span className="text-status-danger">*</span>
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  if (errors.endDate) setErrors((prev) => ({ ...prev, endDate: '' }));
                }}
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.endDate
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.endDate && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.endDate}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <Building2 className="w-4 h-4" />
            <span>3. Instansi / Dinas Pemilik Kontrak</span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
              Akun Dinas Pemilik <span className="text-status-danger">*</span>
            </label>
            <select
              value={dinasId}
              onChange={(e) => {
                setDinasId(e.target.value);
                if (errors.dinasId) setErrors((prev) => ({ ...prev, dinasId: '' }));
              }}
              className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                errors.dinasId
                  ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                  : 'border-corporate-border focus:border-corporate-navy'
              }`}
            >
              <option value="">-- Pilih Akun Dinas --</option>
              {dinasOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.fullName}
                  {opt.companyOrAgency ? ` — ${opt.companyOrAgency}` : ''}
                </option>
              ))}
            </select>
            {errors.dinasId && (
              <span className="text-[11px] font-medium text-status-danger mt-1 block">
                {errors.dinasId}
              </span>
            )}
            {dinasOptions.length === 0 && (
              <div className="mt-2 flex items-start gap-2 text-[11px] text-corporate-slate">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Belum ada akun ber-role DINAS yang aktif. Minta ADMIN membuat akun DINAS terlebih dahulu.
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to="/kontrak"
            className="px-5 py-2.5 rounded-xl border border-corporate-border bg-white text-corporate-slate hover:bg-corporate-slateLighter text-sm font-semibold transition-colors"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2.5 rounded-xl bg-corporate-navy text-white text-sm font-bold hover:bg-corporate-slateDark transition-all flex items-center gap-2 shadow-sm disabled:opacity-60"
          >
            {isLoading ? (
              <span>Menyimpan...</span>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>{isEditMode ? 'Simpan Perubahan' : 'Buat Kontrak Baru'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      <SuccessStateModal
        isOpen={showSuccessModal}
        title={isEditMode ? 'Kontrak Berhasil Diperbarui!' : 'Kontrak Baru Berhasil Dibuat!'}
        description={
          isEditMode
            ? 'Perubahan data kontrak pengawasan telah tersimpan pada basis data.'
            : 'Data kontrak baru telah berhasil disimpan dan ditambahkan ke daftar kontrak.'
        }
        details={successDetails}
        primaryActionLabel="Lihat Daftar Kontrak"
        onPrimaryAction={() => {
          setShowSuccessModal(false);
          navigate('/kontrak');
        }}
        secondaryActionLabel="Lihat Detail Kontrak"
        onSecondaryAction={() => {
          setShowSuccessModal(false);
          if (savedContractId) {
            navigate(`/kontrak/${savedContractId}`);
          } else {
            navigate('/kontrak');
          }
        }}
      />
    </div>
  );
};

export default FormKontrak;
