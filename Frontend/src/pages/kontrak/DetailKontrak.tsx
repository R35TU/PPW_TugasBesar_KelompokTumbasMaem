import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit2,
  Edit3,
  Eye,
  FileText,
  Folder,
  HardHat,
  Info,
  Layers,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingUp,
  User,
} from 'lucide-react';
import { activityService } from '../../services/activity.service';
import { contractService } from '../../services/contract.service';
import { ActivityItem } from '../../types/activity.types';
import { ContractAiBrief, ContractItem } from '../../types/contract.types';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';
import { formatRupiah } from '../../utils/validation';

const formatTanggal = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const getErrorMessage = (err: any, fallback: string) => {
  const msg = err?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join(', ');
  return msg || fallback;
};

export const DetailKontrak: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const toastError = useToastStore((s) => s.showError);
  const toastSuccess = useToastStore((s) => s.showSuccess);
  const canManage = user?.role === 'KONSULTAN';

  const [contract, setContract] = useState<ContractItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brief, setBrief] = useState<ContractAiBrief | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [contractProgressPercent, setContractProgressPercent] = useState(0);

  const loadActivities = async (contractId: string) => {
    try {
      setActivitiesLoading(true);
      const actRes = await activityService.listByContract(contractId, { limit: 100 });
      setActivities(actRes.data || []);
      setContractProgressPercent(actRes.meta?.contractProgressPercent ?? 0);
    } catch {
      setActivities([]);
      setContractProgressPercent(0);
    } finally {
      setActivitiesLoading(false);
    }
  };

  useEffect(() => {
    const load = async () => {
      if (!id) return;
      try {
        setLoading(true);
        setError(null);
        const res = await contractService.getById(id);
        setContract(res.data);
        await loadActivities(id);
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 403) {
          setError('Akses ditolak: kontrak ini bukan milik instansi Anda.');
        } else if (status === 404) {
          setError('Kontrak tidak ditemukan.');
        } else {
          setError(getErrorMessage(err, 'Gagal memuat detail kontrak.'));
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleAiBrief = async () => {
    if (!id) return;
    try {
      setBriefLoading(true);
      setBriefError(null);
      const res = await contractService.aiBrief(id);
      setBrief(res.data);
      toastSuccess('AI Contract Brief berhasil dihasilkan.');
    } catch (err: any) {
      const msg = getErrorMessage(err, 'Gagal meminta AI Contract Brief.');
      setBriefError(msg);
      toastError(msg, 'AI Contract Brief Gagal');
    } finally {
      setBriefLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <div className="w-10 h-10 border-4 border-corporate-navy border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-corporate-slate">Memuat detail kontrak...</p>
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="bg-white rounded-2xl border border-corporate-border p-8 text-center max-w-lg mx-auto my-12 space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-status-danger flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-corporate-navy">Kontrak Tidak Dapat Ditampilkan</h2>
        <p className="text-xs text-corporate-slate">{error || 'Kontrak tidak ditemukan.'}</p>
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

  const durasiHari = Math.max(
    0,
    Math.round(
      (new Date(contract.endDate).getTime() - new Date(contract.startDate).getTime()) /
        (1000 * 60 * 60 * 24)
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Link
            to="/kontrak"
            className="p-2 rounded-xl text-corporate-slate hover:text-corporate-navy hover:bg-white border border-corporate-border transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-corporate-navy tracking-tight">
              {contract.name}
            </h1>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-lg bg-corporate-slateLighter text-corporate-navy border border-corporate-border text-[11px] font-bold">
                {contract.activityType}
              </span>
              {contract.status === 'ACTIVE' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <Clock className="w-3 h-3" /> Aktif
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-corporate-slate border border-corporate-border text-[11px] font-bold">
                  <CheckCircle2 className="w-3 h-3" /> Selesai
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleAiBrief}
            disabled={briefLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-corporate-navy text-white text-xs font-bold rounded-xl disabled:opacity-50"
          >
            <span>{briefLoading ? 'Menganalisis...' : 'AI Contract Brief'}</span>
          </button>
          {canManage && (
            <Link
              to={`/kontrak/${contract.id}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-corporate-border text-corporate-navy text-xs font-bold rounded-xl hover:bg-corporate-slateLighter"
            >
              <Edit3 className="w-4 h-4" />
              <span>Edit Kontrak</span>
            </Link>
          )}
        </div>
      </div>

      {briefError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-status-danger text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{briefError}</span>
        </div>
      )}

      {brief && (
        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-corporate-border pb-3">
            <div className="flex items-center gap-2 font-bold text-corporate-navy">
              <span>AI Contract Brief</span>
            </div>
            <span className="text-[11px] text-corporate-slate">
              Dibuat {new Date(brief.generatedAt).toLocaleString('id-ID')}
            </span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{brief.executiveBrief}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#F8FAFC] p-4 rounded-xl border border-corporate-border">
              <h3 className="text-xs font-bold text-corporate-navy uppercase tracking-wider mb-2">
                Field Kurang / Lemah
              </h3>
              {brief.missingOrWeakFields.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {brief.missingOrWeakFields.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-corporate-slate">Tidak ada field yang ditandai.</p>
              )}
            </div>
            <div className="bg-[#F8FAFC] p-4 rounded-xl border border-corporate-border">
              <h3 className="text-xs font-bold text-corporate-navy uppercase tracking-wider mb-2">
                Catatan Review
              </h3>
              {brief.reviewNotes.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                  {brief.reviewNotes.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-corporate-slate">Tidak ada catatan tambahan.</p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-corporate-slate border-t border-corporate-border pt-3">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Hasil AI hanya berupa catatan review dan tidak mengubah data kontrak.
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <FileText className="w-4 h-4" />
            <span>Data Pokok Kontrak</span>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <p className="text-corporate-slate font-semibold">Nama Paket Kontrak</p>
              <p className="text-slate-800 font-bold mt-0.5">{contract.name}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-corporate-slate font-semibold">Jenis Kegiatan</p>
                <p className="text-slate-800 font-semibold mt-0.5">{contract.activityType}</p>
              </div>
              <div>
                <p className="text-corporate-slate font-semibold">Sumber Dana</p>
                <p className="text-slate-800 font-semibold mt-0.5">{contract.fundingSource}</p>
              </div>
            </div>
            <div>
              <p className="text-corporate-slate font-semibold">Deskripsi</p>
              <p className="text-slate-700 leading-relaxed mt-0.5">
                {contract.description || '-'}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <DollarSign className="w-4 h-4" />
            <span>Nilai & Legalitas</span>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <p className="text-corporate-slate font-semibold">Nilai Kontrak</p>
              <p className="text-lg font-black text-corporate-navy mt-0.5">
                {formatRupiah(contract.contractValue)}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-corporate-slate font-semibold">Nomor SPK</p>
                <p className="text-slate-800 font-semibold mt-0.5 break-words">
                  {contract.spkNumber}
                </p>
              </div>
              <div>
                <p className="text-corporate-slate font-semibold">Nomor SPMK</p>
                <p className="text-slate-800 font-semibold mt-0.5 break-words">
                  {contract.spmkNumber}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 text-corporate-slate">
              <Calendar className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Periode Kontrak ({durasiHari} hari)</p>
                <p className="text-slate-800 font-semibold mt-0.5">
                  {formatTanggal(contract.startDate)} s.d. {formatTanggal(contract.endDate)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <Building2 className="w-4 h-4" />
            <span>Instansi Dinas Pemilik</span>
          </div>
          <div className="space-y-2 text-xs">
            <p className="text-corporate-slate font-semibold">Akun Dinas</p>
            <p className="text-slate-800 font-bold">
              {contract.dinas?.fullName || '-'}
            </p>
            <p className="text-corporate-slate">
              {contract.dinas?.companyOrAgency || '-'}
            </p>
            <p className="text-corporate-slate">
              {contract.dinas?.email ? `Email: ${contract.dinas.email}` : ''}
              {contract.dinas?.username ? ` • @${contract.dinas.username}` : ''}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5 pb-3 border-b border-corporate-border text-corporate-navy font-bold text-sm">
            <User className="w-4 h-4" />
            <span>Informasi Pencatatan</span>
          </div>
          <div className="space-y-2 text-xs">
            <p className="text-corporate-slate font-semibold">Dibuat Oleh</p>
            <p className="text-slate-800 font-semibold">
              {contract.createdBy?.fullName || '-'}
            </p>
            <p className="text-corporate-slate">
              Dibuat: {new Date(contract.createdAt).toLocaleString('id-ID')}
            </p>
            <p className="text-corporate-slate">
              Diperbarui: {new Date(contract.updatedAt).toLocaleString('id-ID')}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-corporate-border p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-corporate-border">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-corporate-navy font-bold text-sm">
              <Layers className="w-4 h-4" />
              <span>Daftar Kegiatan & Progres Fisik ({activities.length})</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-corporate-slate">
              <span className="inline-flex items-center gap-1 font-semibold text-corporate-navy">
                <TrendingUp className="w-3.5 h-3.5" />
                Progres Kontrak: {contractProgressPercent.toFixed(2)}%
              </span>
              <div className="w-32 h-2 bg-corporate-slateLighter rounded-full overflow-hidden">
                <div
                  className="h-full bg-corporate-navy rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, contractProgressPercent))}%`,
                  }}
                />
              </div>
            </div>
          </div>
          {canManage && (
            <Link
              to={`/kontrak/${contract.id}/kegiatan/tambah`}
              className="inline-flex items-center gap-2 px-4 py-2 bg-corporate-navy text-white text-xs font-bold rounded-xl shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Kegiatan</span>
            </Link>
          )}
        </div>

        {activitiesLoading ? (
          <p className="text-xs text-corporate-slate py-4">Memuat daftar kegiatan...</p>
        ) : activities.length === 0 ? (
          <div className="flex items-center gap-3 text-xs text-corporate-slate py-2">
            <Folder className="w-4 h-4 shrink-0" />
            <span>Belum ada kegiatan pada kontrak ini.</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-corporate-slateLighter text-corporate-navy uppercase border-b border-corporate-border">
                  <th className="p-3 font-bold">Nama Kegiatan / Lokasi</th>
                  <th className="p-3 font-bold">Kontraktor</th>
                  <th className="p-3 font-bold">Item RKK</th>
                  <th className="p-3 font-bold">Progres Fisik</th>
                  <th className="p-3 font-bold">Status</th>
                  <th className="p-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-corporate-border">
                {activities.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50 align-top">
                    <td className="p-3">
                      <Link
                        to={`/kegiatan/${act.id}`}
                        className="font-bold text-corporate-navy hover:underline"
                      >
                        {act.name}
                      </Link>
                      <div className="flex items-center gap-1 text-[11px] text-corporate-slate mt-0.5">
                        <MapPin className="w-3 h-3" />
                        <span>{act.location}</span>
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">
                      <div className="inline-flex items-center gap-1">
                        <HardHat className="w-3.5 h-3.5 text-corporate-slate" />
                        <span>{act.contractorName}</span>
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap text-slate-700">
                      {act.workItemsCount} item
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-bold text-corporate-navy">
                        {act.progressPercent.toFixed(2)}%
                      </div>
                      <div className="w-24 h-1.5 bg-corporate-slateLighter rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-corporate-navy rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, act.progressPercent))}%`,
                          }}
                        />
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {act.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                          <Clock className="w-3 h-3" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-corporate-slate border border-corporate-border text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Selesai
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right space-x-1 whitespace-nowrap">
                      <button
                        onClick={() => navigate(`/kegiatan/${act.id}`)}
                        className="p-1.5 text-corporate-navy hover:bg-corporate-slateLighter rounded-lg"
                        title="Detail Kegiatan & RKK"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            onClick={() =>
                              navigate(`/kontrak/${contract.id}/kegiatan/${act.id}/edit`)
                            }
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg"
                            title="Edit Kegiatan"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={async () => {
                              if (!window.confirm(`Hapus kegiatan "${act.name}"?`)) return;
                              try {
                                await activityService.remove(act.id);
                                toastSuccess('Kegiatan berhasil dihapus.');
                                await loadActivities(contract.id);
                              } catch (err: any) {
                                toastError(
                                  getErrorMessage(err, 'Gagal menghapus kegiatan.'),
                                );
                              }
                            }}
                            className="p-1.5 text-status-danger hover:bg-red-50 rounded-lg"
                            title="Hapus Kegiatan"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DetailKontrak;
