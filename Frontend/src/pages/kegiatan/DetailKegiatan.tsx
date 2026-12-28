import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Edit2,
  Edit3,
  HardHat,
  Info,
  Layers,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { activityService } from '../../services/activity.service';
import {
  ActivityDetail,
  AiSuggestWorkItemsResponse,
  WorkItemProgress,
  WorkItemSuggestion,
} from '../../types/activity.types';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';
import { formatRupiah } from '../../utils/validation';

interface DraftSuggestionRow extends WorkItemSuggestion {
  selected: boolean;
  targetVolume: string;
  unitPrice: string;
}

const formatTanggal = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

const getErrorMessage = (err: any, fallback: string) => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg || fallback;
};

export const DetailKegiatan: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const toastError = useToastStore((s) => s.showError);
  const toastSuccess = useToastStore((s) => s.showSuccess);
  const canManage = user?.role === 'KONSULTAN';

  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal Tambah / Edit WorkItem
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WorkItemProgress | null>(null);
  const [divisionName, setDivisionName] = useState('');
  const [paymentCode, setPaymentCode] = useState('');
  const [description, setDescription] = useState('');
  const [unit, setUnit] = useState('m3');
  const [targetVolume, setTargetVolume] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Panel AI Suggest WorkItems (Gemini)
  const [aiContext, setAiContext] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AiSuggestWorkItemsResponse | null>(null);
  const [draftSuggestions, setDraftSuggestions] = useState<DraftSuggestionRow[]>([]);
  const [savingDrafts, setSavingDrafts] = useState(false);

  const loadActivity = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const res = await activityService.getById(id);
      setActivity(res.data);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 403) {
        setError('Akses ditolak: kegiatan ini berada pada kontrak milik instansi lain.');
      } else if (status === 404) {
        setError('Kegiatan tidak ditemukan.');
      } else {
        setError(getErrorMessage(err, 'Gagal memuat detail kegiatan.'));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const openCreateModal = () => {
    setEditingItem(null);
    setDivisionName('');
    setPaymentCode('');
    setDescription('');
    setUnit('m3');
    setTargetVolume('');
    setUnitPrice('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: WorkItemProgress) => {
    setEditingItem(item);
    setDivisionName(item.divisionName || '');
    setPaymentCode(item.paymentCode || '');
    setDescription(item.description);
    setUnit(item.unit);
    setTargetVolume(String(item.targetVolume));
    setUnitPrice(String(item.unitPrice));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveWorkItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activity) return;

    const vol = Number(targetVolume);
    const price = Number(unitPrice);

    if (!description.trim() || description.trim().length < 2) {
      setFormError('Uraian pekerjaan minimal 2 karakter.');
      return;
    }
    if (!unit.trim()) {
      setFormError('Satuan wajib diisi.');
      return;
    }
    if (targetVolume.trim() === '' || Number.isNaN(vol) || vol < 0) {
      setFormError('Target volume harus angka dan tidak boleh negatif.');
      return;
    }
    if (unitPrice.trim() === '' || Number.isNaN(price) || price < 0) {
      setFormError('Harga satuan harus angka dan tidak boleh negatif.');
      return;
    }

    try {
      setSavingItem(true);
      setFormError(null);

      const payload = {
        divisionName: divisionName.trim() || undefined,
        paymentCode: paymentCode.trim() || undefined,
        description: description.trim(),
        unit: unit.trim(),
        targetVolume: vol,
        unitPrice: price,
      };

      if (editingItem) {
        await activityService.updateWorkItem(editingItem.id, payload);
        toastSuccess('Item pekerjaan berhasil diperbarui & bobot dihitung ulang.');
      } else {
        await activityService.createWorkItem(activity.id, payload);
        toastSuccess('Item pekerjaan berhasil ditambahkan & bobot dihitung ulang.');
      }

      setModalOpen(false);
      await loadActivity();
    } catch (err: any) {
      const msg = getErrorMessage(err, 'Gagal menyimpan item pekerjaan.');
      setFormError(msg);
      toastError(msg);
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteWorkItem = async (item: WorkItemProgress) => {
    if (!window.confirm(`Hapus item pekerjaan "${item.description}"?`)) return;
    try {
      await activityService.removeWorkItem(item.id);
      toastSuccess('Item pekerjaan berhasil dihapus & bobot dihitung ulang.');
      await loadActivity();
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = getErrorMessage(err, 'Gagal menghapus item pekerjaan.');
      if (status === 409) {
        toastError(msg, 'Item Sedang Digunakan (409 Conflict)');
      } else {
        toastError(msg);
      }
    }
  };

  const handleDeleteActivity = async () => {
    if (!activity) return;
    if (
      !window.confirm(
        `Hapus kegiatan "${activity.name}" beserta seluruh item RKK di dalamnya?`,
      )
    ) {
      return;
    }
    try {
      await activityService.remove(activity.id);
      toastSuccess('Kegiatan berhasil dihapus.');
      navigate(`/kontrak/${activity.contractId}`);
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Gagal menghapus kegiatan.'));
    }
  };

  const handleRequestAiSuggestions = async () => {
    if (!activity) return;
    try {
      setAiLoading(true);
      setAiError(null);
      const res = await activityService.suggestWorkItems(activity.id, aiContext);
      setAiResponse(res.data);
      setDraftSuggestions(
        res.data.suggestions.map((s) => ({
          ...s,
          selected: true,
          targetVolume: '1',
          unitPrice: '0',
        })),
      );
      toastSuccess(`Gemini menghasilkan ${res.data.suggestions.length} saran draf item RKK.`);
    } catch (err: any) {
      const msg = getErrorMessage(err, 'Gagal meminta saran RKK dari Gemini AI.');
      setAiError(msg);
      toastError(msg, 'AI Saran RKK Gagal');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplySelectedSuggestions = async () => {
    if (!activity) return;
    const selectedRows = draftSuggestions.filter((row) => row.selected);
    if (selectedRows.length === 0) {
      toastError('Pilih minimal 1 saran item pekerjaan untuk disimpan.');
      return;
    }

    for (const row of selectedRows) {
      const vol = Number(row.targetVolume);
      const price = Number(row.unitPrice);
      if (Number.isNaN(vol) || vol < 0 || Number.isNaN(price) || price < 0) {
        toastError(`Volume dan harga satuan pada "${row.description}" tidak boleh negatif.`);
        return;
      }
    }

    try {
      setSavingDrafts(true);
      let savedCount = 0;
      for (const row of selectedRows) {
        await activityService.createWorkItem(activity.id, {
          divisionName: row.divisionName.trim() || undefined,
          description: row.description.trim(),
          unit: row.unit.trim() || 'Ls',
          targetVolume: Number(row.targetVolume) || 0,
          unitPrice: Number(row.unitPrice) || 0,
        });
        savedCount += 1;
      }

      toastSuccess(
        `${savedCount} item pekerjaan terpilih berhasil disimpan & bobot dihitung otomatis oleh backend.`,
      );
      setDraftSuggestions((prev) => prev.filter((row) => !row.selected));
      await loadActivity();
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Sebagian item saran gagal disimpan.'));
      await loadActivity();
    } finally {
      setSavingDrafts(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <div className="w-10 h-10 border-4 border-corporate-navy border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-corporate-slate">
          Memuat detail kegiatan & RKK...
        </p>
      </div>
    );
  }

  if (error || !activity) {
    return (
      <div className="bg-white rounded-2xl border border-corporate-border p-8 text-center max-w-lg mx-auto my-12 space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-status-danger flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-corporate-navy">
          Kegiatan Tidak Dapat Ditampilkan
        </h2>
        <p className="text-xs text-corporate-slate">{error || 'Kegiatan tidak ditemukan.'}</p>
        <button
          onClick={() => navigate('/kontrak')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-corporate-navy text-white text-xs font-bold rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Kontrak</span>
        </button>
      </div>
    );
  }

  const selectedCount = draftSuggestions.filter((r) => r.selected).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to={`/kontrak/${activity.contractId}`}
            className="p-2 rounded-xl text-corporate-slate hover:text-corporate-navy hover:bg-white border border-corporate-border transition-colors"
            title="Kembali ke Detail Kontrak"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[11px] font-semibold text-corporate-slate">
              Kontrak Induk:{' '}
              <Link
                to={`/kontrak/${activity.contractId}`}
                className="text-corporate-navy hover:underline font-bold"
              >
                {activity.contract.name}
              </Link>{' '}
              • SPK {activity.contract.spkNumber}
            </p>
            <h1 className="text-xl sm:text-2xl font-black text-corporate-navy tracking-tight mt-0.5">
              {activity.name}
            </h1>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs text-corporate-slate">
              {activity.status === 'ACTIVE' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <Clock className="w-3 h-3" /> Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-corporate-slate border border-corporate-border text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3" /> Selesai
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> {activity.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <HardHat className="w-3.5 h-3.5" /> {activity.contractorName}
              </span>
            </div>
          </div>
        </div>

        {canManage && (
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/kontrak/${activity.contractId}/kegiatan/${activity.id}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-corporate-border text-corporate-navy text-xs font-bold rounded-xl hover:bg-corporate-slateLighter"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Kegiatan</span>
            </Link>
            <button
              onClick={handleDeleteActivity}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-red-50 border border-red-200 text-status-danger text-xs font-bold rounded-xl hover:bg-red-100"
            >
              <Trash2 className="w-4 h-4" />
              <span>Hapus</span>
            </button>
          </div>
        )}
      </div>

      {/* KPI & Progress Cards (Nilai 100% dari Backend) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-corporate-border p-5 shadow-sm md:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-corporate-navy uppercase tracking-wider">
              <TrendingUp className="w-4 h-4" />
              <span>Progres Fisik Kegiatan</span>
            </div>
            <span className="text-xl font-black text-corporate-navy">
              {activity.progressPercent.toFixed(2)}%
            </span>
          </div>
          <div className="w-full h-3 bg-corporate-slateLighter rounded-full overflow-hidden">
            <div
              className="h-full bg-corporate-navy rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, activity.progressPercent))}%` }}
            />
          </div>
          <p className="text-[11px] text-corporate-slate">
            Dihitung deterministik oleh backend dari akumulasi realisasi harian terhadap bobot RKK.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-5 shadow-sm space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-corporate-slate">
            <DollarSign className="w-4 h-4 text-corporate-navy" />
            <span>Total Nilai RKK</span>
          </div>
          <p className="text-base font-black text-corporate-navy">
            {formatRupiah(activity.totalRkkValue)}
          </p>
          <p className="text-[11px] text-corporate-slate">
            Pagu Kegiatan: {formatRupiah(activity.contractValue)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-5 shadow-sm space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-corporate-slate">
            <Calendar className="w-4 h-4 text-corporate-navy" />
            <span>Periode & Item RKK</span>
          </div>
          <p className="text-xs font-bold text-slate-800">
            {formatTanggal(activity.startDate)} – {formatTanggal(activity.endDate)}
          </p>
          <p className="text-[11px] text-corporate-slate">
            {activity.workItems.length} item RKK • Total Bobot:{' '}
            <strong className="text-corporate-navy">
              {activity.totalWeightPercent.toFixed(2)}%
            </strong>
          </p>
        </div>
      </div>

      {/* Panel AI Saran Item Pekerjaan (Khusus KONSULTAN) */}
      {canManage && (
        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-corporate-border pb-3">
            <div className="flex items-center gap-2 text-corporate-navy font-bold text-sm">
              <Sparkles className="w-4 h-4" />
              <span>AI Generator Draf RKK (Google Gemini)</span>
            </div>
            <button
              onClick={handleRequestAiSuggestions}
              disabled={aiLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-corporate-navy text-white text-xs font-bold rounded-xl disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{aiLoading ? 'Menyusun Saran RKK...' : 'Minta Saran Item Pekerjaan (AI)'}</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={aiContext}
              onChange={(e) => setAiContext(e.target.value)}
              maxLength={500}
              placeholder="Catatan tambahan opsional untuk AI (mis. fokus drainase U-Ditch & overlay AC-WC 1.2 km)..."
              className="flex-1 px-3.5 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs text-slate-800 focus:outline-none focus:border-corporate-navy focus:bg-white"
            />
          </div>

          {aiError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-status-danger text-xs flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
          )}

          {draftSuggestions.length > 0 && (
            <div className="space-y-3">
              <div className="overflow-x-auto border border-corporate-border rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-corporate-slateLighter text-corporate-navy uppercase border-b border-corporate-border">
                      <th className="p-2.5 w-10 text-center">Pilih</th>
                      <th className="p-2.5 font-bold">Divisi</th>
                      <th className="p-2.5 font-bold">Uraian Pekerjaan (Draf)</th>
                      <th className="p-2.5 font-bold w-24">Satuan</th>
                      <th className="p-2.5 font-bold w-28">Target Vol.</th>
                      <th className="p-2.5 font-bold w-36">Harga Satuan (Rp)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-corporate-border">
                    {draftSuggestions.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              setDraftSuggestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, selected: e.target.checked } : item,
                                ),
                              )
                            }
                            className="rounded border-corporate-border"
                          />
                        </td>
                        <td className="p-2.5 text-corporate-slate">{row.divisionName}</td>
                        <td className="p-2.5 font-semibold text-corporate-navy">
                          {row.description}
                        </td>
                        <td className="p-2.5">
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              setDraftSuggestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, unit: e.target.value } : item,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 border border-corporate-border rounded-lg bg-white text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={row.targetVolume}
                            onChange={(e) =>
                              setDraftSuggestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, targetVolume: e.target.value } : item,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 border border-corporate-border rounded-lg bg-white text-xs"
                          />
                        </td>
                        <td className="p-2.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={row.unitPrice}
                            onChange={(e) =>
                              setDraftSuggestions((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, unitPrice: e.target.value } : item,
                                ),
                              )
                            }
                            className="w-full px-2 py-1 border border-corporate-border rounded-lg bg-white text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2 text-[11px] text-corporate-slate">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {aiResponse?.disclaimer ||
                      'Saran AI adalah draf awal. Pilih item secara manual; bobot (%) tetap dihitung deterministik oleh backend.'}
                  </span>
                </div>
                <button
                  onClick={handleApplySelectedSuggestions}
                  disabled={savingDrafts || selectedCount === 0}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-xl hover:bg-emerald-800 disabled:opacity-50 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {savingDrafts
                      ? 'Menyimpan...'
                      : `Simpan Item Terpilih (${selectedCount})`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tabel CRUD RKK Ringkas (WorkItems) */}
      <div className="bg-white rounded-2xl border border-corporate-border shadow-sm overflow-hidden">
        <div className="p-5 border-b border-corporate-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-corporate-navy font-bold text-sm">
            <ClipboardList className="w-4 h-4" />
            <span>Daftar Item Pekerjaan (RKK Ringkas)</span>
          </div>
          {canManage && (
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 bg-corporate-navy text-white text-xs font-bold rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Item RKK</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-corporate-slateLighter text-corporate-navy text-[11px] uppercase border-b border-corporate-border">
                <th className="p-3.5 font-bold">Divisi / Kode</th>
                <th className="p-3.5 font-bold">Uraian Pekerjaan</th>
                <th className="p-3.5 font-bold text-right">Target Vol.</th>
                <th className="p-3.5 font-bold text-right">Harga Satuan</th>
                <th className="p-3.5 font-bold text-right">Jumlah Harga</th>
                <th className="p-3.5 font-bold text-right">Bobot (%)</th>
                <th className="p-3.5 font-bold text-right">Realisasi / Progres</th>
                {canManage && <th className="p-3.5 font-bold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-corporate-border text-xs">
              {activity.workItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 8 : 7}
                    className="py-10 text-center text-corporate-slate"
                  >
                    <Layers className="w-6 h-6 mx-auto mb-2 opacity-40" />
                    <p>Belum ada item pekerjaan (RKK Ringkas) pada kegiatan ini.</p>
                  </td>
                </tr>
              ) : (
                activity.workItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 align-top">
                    <td className="p-3.5">
                      <div className="font-semibold text-corporate-navy">
                        {item.divisionName || '-'}
                      </div>
                      {item.paymentCode && (
                        <div className="text-[11px] text-corporate-slate">
                          Kode: {item.paymentCode}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 font-semibold text-slate-800">{item.description}</td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <span className="font-semibold text-slate-800">
                        {item.targetVolume.toLocaleString('id-ID')}
                      </span>{' '}
                      <span className="text-corporate-slate">{item.unit}</span>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap text-slate-700">
                      {formatRupiah(item.unitPrice)}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap font-bold text-corporate-navy">
                      {formatRupiah(item.itemValue)}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap font-bold text-corporate-navy">
                      {item.weightPercent.toFixed(2)}%
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="font-semibold text-slate-800">
                        {item.realizedVolume.toLocaleString('id-ID')} {item.unit} (
                        {item.rawCompletionPercent.toFixed(1)}%)
                      </div>
                      <div className="text-[11px] text-corporate-slate">
                        Kontribusi: {item.progressContribution.toFixed(2)}%
                      </div>
                      {item.isOverTarget && (
                        <span className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                          <AlertTriangle className="w-3 h-3" /> Melebihi Target (+
                          {item.overTargetVolume})
                        </span>
                      )}
                    </td>
                    {canManage && (
                      <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
                          title="Edit item"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteWorkItem(item)}
                          className="p-1.5 text-status-danger hover:bg-red-50 rounded-lg"
                          title="Hapus item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
            {activity.workItems.length > 0 && (
              <tfoot>
                <tr className="bg-[#F8FAFC] border-t border-corporate-border text-xs font-bold text-corporate-navy">
                  <td colSpan={4} className="p-3.5 text-right">
                    Total RKK Ringkas
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap">
                    {formatRupiah(activity.totalRkkValue)}
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap">
                    {activity.totalWeightPercent.toFixed(2)}%
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap">
                    Progres: {activity.progressPercent.toFixed(2)}%
                  </td>
                  {canManage && <td />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit WorkItem */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-corporate-border w-full max-w-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-corporate-border">
              <h3 className="text-sm font-bold text-corporate-navy">
                {editingItem ? 'Edit Item Pekerjaan (RKK)' : 'Tambah Item Pekerjaan (RKK)'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-corporate-slate hover:text-corporate-navy rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWorkItem} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-status-danger text-xs">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-corporate-navy mb-1">
                    Divisi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={divisionName}
                    onChange={(e) => setDivisionName(e.target.value)}
                    placeholder="Contoh: Divisi 6 - Aspal"
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-corporate-navy mb-1">
                    Kode Mata Pembayaran (Opsional)
                  </label>
                  <input
                    type="text"
                    value={paymentCode}
                    onChange={(e) => setPaymentCode(e.target.value)}
                    placeholder="Contoh: 6.3.(5a)"
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-corporate-navy mb-1">
                  Uraian Pekerjaan <span className="text-status-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Contoh: Laston Lapis Aus (AC-WC)"
                  className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-corporate-navy mb-1">
                    Satuan <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="m3 / ton / Ls"
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-corporate-navy mb-1">
                    Target Volume <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={targetVolume}
                    onChange={(e) => setTargetVolume(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-corporate-navy mb-1">
                    Harga Satuan (Rp) <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-xs"
                  />
                </div>
              </div>

              <p className="text-[11px] text-corporate-slate bg-[#F8FAFC] p-3 rounded-xl border border-corporate-border">
                Bobot persen (%) seluruh item pada kegiatan ini akan dihitung ulang secara
                deterministik oleh backend setelah penyimpanan.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-corporate-border text-xs font-semibold text-corporate-slate"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-corporate-navy text-white text-xs font-bold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingItem ? 'Menyimpan...' : 'Simpan Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DetailKegiatan;
