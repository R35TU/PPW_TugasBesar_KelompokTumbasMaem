import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  DollarSign,
  HardHat,
  MapPin,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { activityService } from '../../services/activity.service';
import { contractService } from '../../services/contract.service';
import { ActivityStatus } from '../../types/activity.types';
import { ContractItem } from '../../types/contract.types';
import { useToastStore } from '../../store/toastStore';
import { SuccessStateModal } from '../../components/ui/SuccessStateModal';
import { formatRupiah, validateRequired } from '../../utils/validation';

const toDateInput = (value?: string) => {
  if (!value) return '';
  return String(value).slice(0, 10);
};

const getErrorMessage = (err: any, fallback: string) => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg || fallback;
};

export const FormKegiatan: React.FC = () => {
  const navigate = useNavigate();
  const { contractId, activityId } = useParams<{
    contractId: string;
    activityId?: string;
  }>();
  const isEditMode = Boolean(activityId);
  const toastError = useToastStore((s) => s.showError);
  const toastSuccess = useToastStore((s) => s.showSuccess);

  const [contract, setContract] = useState<ContractItem | null>(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [contractorName, setContractorName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [contractValue, setContractValue] = useState('');
  const [status, setStatus] = useState<ActivityStatus>('ACTIVE');

  const [isFetching, setIsFetching] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [savedActivityId, setSavedActivityId] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successDetails, setSuccessDetails] = useState<
    Array<{ label: string; value: string }>
  >([]);

  useEffect(() => {
    const loadInitialData = async () => {
      if (!contractId) {
        setFetchError('ID Kontrak tidak valid.');
        setIsFetching(false);
        return;
      }

      try {
        setIsFetching(true);
        setFetchError(null);

        const contractRes = await contractService.getById(contractId);
        const parentContract = contractRes.data;
        setContract(parentContract);

        if (isEditMode && activityId) {
          const actRes = await activityService.getById(activityId);
          const act = actRes.data;
          setName(act.name);
          setLocation(act.location);
          setContractorName(act.contractorName);
          setStartDate(toDateInput(act.startDate));
          setEndDate(toDateInput(act.endDate));
          setContractValue(String(act.contractValue ?? 0));
          setStatus(act.status);
        } else {
          setStartDate(toDateInput(parentContract.startDate));
          setEndDate(toDateInput(parentContract.endDate));
        }
      } catch (err: any) {
        setFetchError(getErrorMessage(err, 'Gagal memuat informasi kontrak/kegiatan.'));
      } finally {
        setIsFetching(false);
      }
    };

    loadInitialData();
  }, [contractId, activityId, isEditMode]);

  const validateForm = (): boolean => {
    const nextErrors: Record<string, string> = {};

    const errName = validateRequired(name, 'Nama Kegiatan / Ruas');
    if (errName) nextErrors.name = errName;
    else if (name.trim().length < 3) nextErrors.name = 'Nama kegiatan minimal 3 karakter.';

    const errLocation = validateRequired(location, 'Lokasi Kegiatan');
    if (errLocation) nextErrors.location = errLocation;

    const errContractor = validateRequired(contractorName, 'Nama Kontraktor Pelaksana');
    if (errContractor) nextErrors.contractorName = errContractor;

    if (!startDate) nextErrors.startDate = 'Tanggal mulai wajib diisi.';
    if (!endDate) nextErrors.endDate = 'Tanggal selesai wajib diisi.';

    if (startDate && endDate && endDate < startDate) {
      nextErrors.endDate = 'Tanggal selesai tidak boleh lebih awal daripada tanggal mulai.';
    }

    if (contract && startDate && endDate) {
      const cStart = toDateInput(contract.startDate);
      const cEnd = toDateInput(contract.endDate);
      if (startDate < cStart || startDate > cEnd) {
        nextErrors.startDate = `Tanggal mulai harus dalam periode kontrak (${cStart} s.d. ${cEnd}).`;
      }
      if (endDate < cStart || endDate > cEnd) {
        nextErrors.endDate = `Tanggal selesai harus dalam periode kontrak (${cStart} s.d. ${cEnd}).`;
      }
    }

    if (contractValue.trim() !== '') {
      const parsed = Number(contractValue);
      if (Number.isNaN(parsed) || parsed < 0) {
        nextErrors.contractValue = 'Nilai kegiatan tidak boleh negatif.';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractId) return;

    if (!validateForm()) {
      toastError('Periksa kembali field yang ditandai merah.', 'Validasi Form');
      return;
    }

    const parsedValue = contractValue.trim() === '' ? 0 : Number(contractValue);

    try {
      setIsLoading(true);

      const payload = {
        name: name.trim(),
        location: location.trim(),
        contractorName: contractorName.trim(),
        startDate,
        endDate,
        contractValue: parsedValue,
        status,
      };

      if (isEditMode && activityId) {
        const res = await activityService.update(activityId, payload);
        setSavedActivityId(res.data.id);
        toastSuccess(res.message || 'Kegiatan berhasil diperbarui.');
        setSuccessDetails([
          { label: 'Nama Kegiatan', value: res.data.name },
          { label: 'Kontraktor', value: res.data.contractorName },
          { label: 'Periode', value: `${startDate} s.d. ${endDate}` },
          { label: 'Nilai Kegiatan', value: formatRupiah(res.data.contractValue) },
        ]);
      } else {
        const res = await activityService.create(contractId, payload);
        setSavedActivityId(res.data.id);
        toastSuccess(res.message || 'Kegiatan baru berhasil ditambahkan.');
        setSuccessDetails([
          { label: 'Nama Kegiatan', value: res.data.name },
          { label: 'Lokasi', value: res.data.location },
          { label: 'Kontraktor', value: res.data.contractorName },
          { label: 'Periode', value: `${startDate} s.d. ${endDate}` },
        ]);
      }

      setShowSuccessModal(true);
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Gagal menyimpan data kegiatan.'));
    } finally {
      setIsLoading(false);
    }
  };

  if (isFetching) {
    return (
      <div className="py-20 text-center">
        <div className="w-10 h-10 border-4 border-corporate-navy border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-corporate-slate">Memuat data kegiatan...</p>
      </div>
    );
  }

  if (fetchError || !contract) {
    return (
      <div className="bg-white rounded-2xl border border-corporate-border p-8 text-center max-w-lg mx-auto my-12 space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-status-danger flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-corporate-navy">Form Tidak Dapat Dimuat</h2>
        <p className="text-xs text-corporate-slate">{fetchError || 'Kontrak tidak ditemukan.'}</p>
        <Link
          to="/kontrak"
          className="inline-flex items-center gap-2 px-4 py-2 bg-corporate-navy text-white text-xs font-bold rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Kontrak</span>
        </Link>
      </div>
    );
  }

  const contractStart = toDateInput(contract.startDate);
  const contractEnd = toDateInput(contract.endDate);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to={isEditMode && activityId ? `/kegiatan/${activityId}` : `/kontrak/${contract.id}`}
          className="p-2 rounded-xl text-corporate-slate hover:text-corporate-navy hover:bg-white border border-corporate-border transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-corporate-navy tracking-tight">
            {isEditMode ? 'Edit Kegiatan / Ruas Pengawasan' : 'Tambah Kegiatan / Ruas Baru'}
          </h1>
          <p className="text-xs text-corporate-slate mt-0.5">
            Kontrak Induk:{' '}
            <strong className="text-corporate-navy">{contract.name}</strong> ({contract.spkNumber})
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <MapPin className="w-4 h-4" />
            <span>1. Data Pokok Kegiatan / Ruas Jalan</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Nama Kegiatan / Ruas Jalan <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="Contoh: RUAS 1: JL. MT HARYONO STA 0+000 - 1+200"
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

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Lokasi / Wilayah <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  if (errors.location) setErrors((prev) => ({ ...prev, location: '' }));
                }}
                placeholder="Contoh: Kec. Purbalingga, Kab. Purbalingga"
                className={`w-full px-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                  errors.location
                    ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                    : 'border-corporate-border focus:border-corporate-navy'
                }`}
              />
              {errors.location && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.location}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Kontraktor Pelaksana <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <HardHat className="w-4 h-4 text-corporate-slate absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={contractorName}
                  onChange={(e) => {
                    setContractorName(e.target.value);
                    if (errors.contractorName) {
                      setErrors((prev) => ({ ...prev, contractorName: '' }));
                    }
                  }}
                  placeholder="Contoh: PT. BUMI REJEKI ABADI"
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                    errors.contractorName
                      ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                      : 'border-corporate-border focus:border-corporate-navy'
                  }`}
                />
              </div>
              {errors.contractorName && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.contractorName}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-corporate-border">
            <div className="flex items-center gap-2.5 text-corporate-navy font-bold text-sm">
              <Calendar className="w-4 h-4" />
              <span>2. Periode Pelaksanaan, Nilai & Status</span>
            </div>
            <span className="text-[11px] font-semibold text-corporate-slate">
              Periode Kontrak: {contractStart} s.d. {contractEnd}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Tanggal Mulai <span className="text-status-danger">*</span>
              </label>
              <input
                type="date"
                min={contractStart}
                max={contractEnd}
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
                Tanggal Selesai <span className="text-status-danger">*</span>
              </label>
              <input
                type="date"
                min={startDate || contractStart}
                max={contractEnd}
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

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Nilai Pagu Kegiatan (Rp)
              </label>
              <div className="relative">
                <DollarSign className="w-4 h-4 text-corporate-slate absolute left-3.5 top-3" />
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={contractValue}
                  onChange={(e) => {
                    setContractValue(e.target.value);
                    if (errors.contractValue) {
                      setErrors((prev) => ({ ...prev, contractValue: '' }));
                    }
                  }}
                  placeholder="Contoh: 1200000000"
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-[#F8FAFC] border rounded-xl text-sm text-slate-800 focus:outline-none focus:bg-white ${
                    errors.contractValue
                      ? 'border-status-danger ring-1 ring-status-danger bg-red-50/20'
                      : 'border-corporate-border focus:border-corporate-navy'
                  }`}
                />
              </div>
              {errors.contractValue && (
                <span className="text-[11px] font-medium text-status-danger mt-1 block">
                  {errors.contractValue}
                </span>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-corporate-navy mb-1.5">
                Status Kegiatan
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ActivityStatus)}
                className="w-full px-3.5 py-2.5 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm text-slate-800 focus:outline-none focus:border-corporate-navy focus:bg-white"
              >
                <option value="ACTIVE">Aktif (ACTIVE)</option>
                <option value="COMPLETED">Selesai (COMPLETED)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to={isEditMode && activityId ? `/kegiatan/${activityId}` : `/kontrak/${contract.id}`}
            className="px-5 py-2.5 rounded-xl border border-corporate-border bg-white text-corporate-slate hover:bg-corporate-slateLighter text-sm font-semibold transition-colors"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={isLoading}
            className="px-6 py-2.5 rounded-xl bg-corporate-navy text-white text-sm font-bold hover:bg-corporate-slateDark transition-all flex items-center gap-2 shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>
              {isLoading
                ? 'Menyimpan...'
                : isEditMode
                  ? 'Simpan Perubahan'
                  : 'Tambah Kegiatan'}
            </span>
          </button>
        </div>
      </form>

      <SuccessStateModal
        isOpen={showSuccessModal}
        title={isEditMode ? 'Kegiatan Berhasil Diperbarui!' : 'Kegiatan Berhasil Ditambahkan!'}
        description={
          isEditMode
            ? 'Data kegiatan telah diperbarui di database. Anda dapat melanjutkan pengelolaan RKK Ringkas.'
            : 'Kegiatan baru berhasil tersimpan. Lanjutkan untuk menyusun daftar item pekerjaan (RKK Ringkas).'
        }
        details={successDetails}
        primaryActionLabel="Buka Detail & Kelola RKK"
        onPrimaryAction={() => {
          setShowSuccessModal(false);
          if (savedActivityId) {
            navigate(`/kegiatan/${savedActivityId}`);
          } else {
            navigate(`/kontrak/${contract.id}`);
          }
        }}
        secondaryActionLabel="Kembali ke Detail Kontrak"
        onSecondaryAction={() => {
          setShowSuccessModal(false);
          navigate(`/kontrak/${contract.id}`);
        }}
      />
    </div>
  );
};

export default FormKegiatan;
