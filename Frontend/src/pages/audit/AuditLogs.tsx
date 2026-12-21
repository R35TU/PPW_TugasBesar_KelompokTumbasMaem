import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Search, Sparkles, Clock, ShieldAlert } from 'lucide-react';
import { AuditLogAiSummary, AuditLogItem, auditService } from '../../services/audit.service';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../store/toastStore';
import { AiSummaryCard } from './AiSummaryCard';

const ACTIONS = ['LOGIN', 'REGISTER', 'CREATE', 'UPDATE', 'DELETE', 'CHANGE_PASSWORD'];

export const AuditLogs: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const toast = useToast();
  const canUseAi = user?.role === 'ADMIN' || user?.role === 'KONSULTAN';

  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<AuditLogAiSummary | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const fetchLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await auditService.list({ page, limit: 15, action: actionFilter || undefined, search: search.trim() || undefined });
      setLogs(res.data || []);
      setTotalPages(res.meta?.totalPages || 1);
      setTotalItems(res.meta?.totalItems || 0);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Gagal memuat Audit Log.');
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, search, toast]);

  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  const handleAi = async () => {
    try {
      setAiLoading(true); setAiError(null);
      const res = await auditService.summarizeAi();
      setAiSummary(res.data);
      toast.success('Ringkasan AI berhasil dihasilkan.');
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Gagal meminta ringkasan AI.';
      setAiError(msg);
      toast.error(msg, 'AI Ringkasan Gagal');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-corporate-navy flex items-center gap-2"><Activity className="w-6 h-6" /><span>Audit Log Aktivitas</span></h1>
          <p className="text-xs text-corporate-slate mt-1">Riwayat aktivitas sistem (Total: {totalItems} log)</p>
        </div>
        {canUseAi && (
          <button onClick={handleAi} disabled={aiLoading} className="inline-flex items-center gap-2 px-4 py-2.5 bg-corporate-navy text-white text-xs font-bold rounded-xl disabled:opacity-50">
            <Sparkles className="w-4 h-4" /><span>{aiLoading ? 'Menganalisis...' : 'AI Ringkasan Aktivitas'}</span>
          </button>
        )}
      </div>
      {aiError && <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-status-danger text-xs flex items-center gap-2"><ShieldAlert className="w-4 h-4 shrink-0" /><span>{aiError}</span></div>}
      {aiSummary && <AiSummaryCard data={aiSummary} />}
      <div className="bg-white rounded-2xl border border-corporate-border p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl">
          <Search className="w-4 h-4 text-corporate-slate mr-2" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Cari aktor, judul, deskripsi..." className="w-full bg-transparent text-sm focus:outline-none" />
        </div>
        <select value={actionFilter} onChange={(e) => { setPage(1); setActionFilter(e.target.value); }} className="px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm">
          <option value="">Semua Aksi</option>
          {ACTIONS.map((a) => (<option key={a} value={a}>{a}</option>))}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-corporate-border shadow-sm overflow-hidden divide-y divide-corporate-border">
        {loading ? <div className="py-10 text-center text-sm text-corporate-slate">Memuat...</div> : logs.length === 0 ? <div className="py-10 text-center text-sm text-corporate-slate">Belum ada log.</div> : logs.map((log) => (
          <div key={log.id} className="p-4 space-y-1.5 hover:bg-slate-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-lg bg-corporate-navy text-white text-[11px] font-bold">{log.action}</span>
                <span className="px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-[11px] font-semibold border border-corporate-border">{log.entityType}</span>
                <span className="text-sm font-bold text-corporate-navy">{log.title}</span>
              </div>
              <span className="text-xs text-corporate-slate flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{new Date(log.createdAt).toLocaleString('id-ID')}</span>
            </div>
            <p className="text-xs text-slate-600">{log.description}</p>
            <div className="text-[11px] text-corporate-slate">Aktor: <strong>{log.actorName}</strong> ({log.actorRole})</div>
          </div>
        ))}
        <div className="p-3 flex items-center justify-between text-xs text-corporate-slate">
          <span>Hal {page}/{totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded-lg disabled:opacity-40">Prev</button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded-lg disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
    </div>
  );
};
export default AuditLogs;
