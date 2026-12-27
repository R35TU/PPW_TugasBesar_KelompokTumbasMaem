import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Folder,
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { contractService } from '../../services/contract.service';
import { ContractItem, ContractStatus } from '../../types/contract.types';
import { useAuthStore } from '../../store/authStore';
import { useToastStore } from '../../store/toastStore';
import { formatRupiah } from '../../utils/validation';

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

export const DaftarKontrak: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const toastError = useToastStore((s) => s.showError);
  const toastSuccess = useToastStore((s) => s.showSuccess);
  const canManage = user?.role === 'KONSULTAN';

  const [contracts, setContracts] = useState<ContractItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContractStatus | ''>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const fetchContracts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await contractService.list({
        page,
        limit: 8,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      });
      setContracts(res.data || []);
      setTotalPages(res.meta?.totalPages || 1);
      setTotalItems(res.meta?.totalItems || 0);
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Gagal memuat daftar kontrak.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, toastError]);

  useEffect(() => {
    fetchContracts();
  }, [fetchContracts]);

  const handleDelete = async (contract: ContractItem) => {
    if (!window.confirm(`Hapus kontrak "${contract.name}" (SPK ${contract.spkNumber})?`)) {
      return;
    }
    try {
      await contractService.remove(contract.id);
      toastSuccess('Kontrak pengawasan berhasil dihapus.');
      if (contracts.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        fetchContracts();
      }
    } catch (err: any) {
      toastError(getErrorMessage(err, 'Gagal menghapus kontrak.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-corporate-navy flex items-center gap-2">
            <Folder className="w-6 h-6" />
            <span>Manajemen Kontrak Pengawasan</span>
          </h1>
          <p className="text-xs text-corporate-slate mt-1">
            {canManage
              ? `Kelola data kontrak pengawasan konsultan (${totalItems} kontrak)`
              : `Daftar kontrak milik instansi Anda (${totalItems} kontrak)`}
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => navigate('/kontrak/tambah')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-corporate-navy text-white text-xs font-bold rounded-xl"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kontrak</span>
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-corporate-border p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl">
          <Search className="w-4 h-4 text-corporate-slate mr-2" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Cari nama kontrak, nomor SPK/SPMK, jenis kegiatan..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value as ContractStatus | '');
          }}
          className="px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm"
        >
          <option value="">Semua Status</option>
          <option value="ACTIVE">Aktif</option>
          <option value="COMPLETED">Selesai</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-corporate-border shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-corporate-slateLighter text-corporate-navy text-xs uppercase border-b border-corporate-border">
              <th className="p-3.5 font-bold">Nama Paket / Jenis</th>
              <th className="p-3.5 font-bold">Nomor SPK / SPMK</th>
              <th className="p-3.5 font-bold">Dinas Pemilik</th>
              <th className="p-3.5 font-bold">Nilai Kontrak</th>
              <th className="p-3.5 font-bold">Periode</th>
              <th className="p-3.5 font-bold">Status</th>
              <th className="p-3.5 font-bold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-corporate-border text-sm">
            {loading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-corporate-slate">
                  Memuat...
                </td>
              </tr>
            ) : contracts.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-corporate-slate">
                  Belum ada data kontrak.
                </td>
              </tr>
            ) : (
              contracts.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50 align-top">
                  <td className="p-3.5 font-semibold text-corporate-navy">
                    {c.name}
                    <div className="text-xs text-corporate-slate font-normal">
                      {c.activityType}
                    </div>
                  </td>
                  <td className="p-3.5 text-xs text-slate-700">
                    <div className="font-semibold">SPK: {c.spkNumber}</div>
                    <div className="text-corporate-slate">SPMK: {c.spmkNumber}</div>
                  </td>
                  <td className="p-3.5 text-xs text-slate-700">
                    <div className="font-semibold">
                      {c.dinas?.companyOrAgency || c.dinas?.fullName || '-'}
                    </div>
                    <div className="text-corporate-slate">
                      {c.dinas?.username ? `@${c.dinas.username}` : '-'}
                    </div>
                  </td>
                  <td className="p-3.5 text-xs font-bold text-corporate-navy whitespace-nowrap">
                    {formatRupiah(c.contractValue)}
                  </td>
                  <td className="p-3.5 text-xs text-corporate-slate whitespace-nowrap">
                    {formatTanggal(c.startDate)}
                    <div>s.d. {formatTanggal(c.endDate)}</div>
                  </td>
                  <td className="p-3.5">
                    {c.status === 'ACTIVE' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                        <Clock className="w-3 h-3" /> Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-corporate-slate border border-corporate-border text-[11px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> Selesai
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                    <button
                      onClick={() => navigate(`/kontrak/${c.id}`)}
                      className="p-2 text-corporate-navy hover:bg-corporate-slateLighter rounded-lg"
                      title="Lihat detail"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canManage && (
                      <>
                        <button
                          onClick={() => navigate(`/kontrak/${c.id}/edit`)}
                          className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg"
                          title="Edit kontrak"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(c)}
                          className="p-2 text-status-danger hover:bg-red-50 rounded-lg"
                          title="Hapus kontrak"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <div className="p-3 border-t border-corporate-border flex items-center justify-between text-xs text-corporate-slate">
          <span>
            Hal {page}/{totalPages}
          </span>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 border rounded-lg disabled:opacity-40"
            >
              Prev
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border rounded-lg disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DaftarKontrak;
