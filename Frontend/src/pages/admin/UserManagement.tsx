import React, { useCallback, useEffect, useState } from 'react';
import { Users, Plus, Search, Edit2, Trash2, Shield, CheckCircle2, XCircle } from 'lucide-react';
import { usersService } from '../../services/users.service';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../store/toastStore';
import { CreateUserPayload, UpdateUserPayload, UserProfile, UserRole } from '../../types/auth.types';
import { UserFormModal } from './UserFormModal';

const ROLES: UserRole[] = ['ADMIN', 'KONSULTAN', 'DINAS'];

export const UserManagement: React.FC = () => {
  const currentUser = useAuthStore((s) => s.user);
  const toast = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await usersService.list({ page, limit: 10, role: roleFilter || undefined, search: search.trim() || undefined });
      setUsers(res.data || []);
      setTotalPages(res.meta?.totalPages || 1);
      setTotalItems(res.meta?.totalItems || 0);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, search, toast]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const handleSubmit = async (payload: CreateUserPayload | UpdateUserPayload) => {
    try {
      setSubmitting(true);
      if (editingUser) {
        await usersService.update(editingUser.id, payload as UpdateUserPayload);
        toast.success('Akun pengguna berhasil diperbarui.');
      } else {
        await usersService.create(payload as CreateUserPayload);
        toast.success('Akun pengguna baru berhasil dibuat.');
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      const msg = err.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg.join(', ') : msg || 'Operasi gagal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (u: UserProfile) => {
    if (!window.confirm(`Hapus akun "${u.fullName}" (${u.username})?`)) return;
    try {
      await usersService.remove(u.id);
      toast.success('Akun pengguna berhasil dihapus.');
      fetchUsers();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Gagal menghapus pengguna.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-corporate-navy flex items-center gap-2"><Users className="w-6 h-6" /><span>Manajemen Akun</span></h1>
          <p className="text-xs text-corporate-slate mt-1">Kelola akun ADMIN, KONSULTAN, DINAS ({totalItems} akun)</p>
        </div>
        <button onClick={() => { setEditingUser(null); setModalOpen(true); }} className="inline-flex items-center gap-2 px-4 py-2.5 bg-corporate-navy text-white text-xs font-bold rounded-xl">
          <Plus className="w-4 h-4" /><span>Tambah Akun</span>
        </button>
      </div>
      <div className="bg-white rounded-2xl border border-corporate-border p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1 flex items-center px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl">
          <Search className="w-4 h-4 text-corporate-slate mr-2" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Cari nama, username, email..." className="w-full bg-transparent text-sm focus:outline-none" />
        </div>
        <select value={roleFilter} onChange={(e) => { setPage(1); setRoleFilter(e.target.value); }} className="px-3 py-2 bg-[#F8FAFC] border border-corporate-border rounded-xl text-sm">
          <option value="">Semua Role</option>
          {ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-corporate-border shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-corporate-slateLighter text-corporate-navy text-xs uppercase border-b border-corporate-border">
              <th className="p-3.5 font-bold">Nama</th><th className="p-3.5 font-bold">Username / Email</th><th className="p-3.5 font-bold">Role</th><th className="p-3.5 font-bold">Status</th><th className="p-3.5 font-bold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-corporate-border text-sm">
            {loading ? <tr><td colSpan={5} className="py-8 text-center text-corporate-slate">Memuat...</td></tr> : users.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-corporate-slate">Kosong</td></tr> : users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="p-3.5 font-semibold text-corporate-navy">{u.fullName}<div className="text-xs text-corporate-slate font-normal">{u.companyOrAgency || '-'}</div></td>
                <td className="p-3.5"><div>@{u.username}</div><div className="text-xs text-corporate-slate">{u.email}</div></td>
                <td className="p-3.5"><span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-corporate-slateLighter text-xs font-bold"><Shield className="w-3 h-3" />{u.role}</span></td>
                <td className="p-3.5">{u.isActive ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="w-3.5 h-3.5" />Aktif</span> : <span className="inline-flex items-center gap-1 text-xs text-red-700"><XCircle className="w-3.5 h-3.5" />Nonaktif</span>}</td>
                <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                  <button onClick={() => { setEditingUser(u); setModalOpen(true); }} className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(u)} disabled={u.id === currentUser?.id} className="p-2 text-status-danger hover:bg-red-50 rounded-lg disabled:opacity-30"><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="p-3 border-t border-corporate-border flex items-center justify-between text-xs text-corporate-slate">
          <span>Hal {page}/{totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded-lg disabled:opacity-40">Prev</button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded-lg disabled:opacity-40">Next</button>
          </div>
        </div>
      </div>
      <UserFormModal isOpen={modalOpen} editingUser={editingUser} submitting={submitting} onClose={() => setModalOpen(false)} onSubmit={handleSubmit} />
    </div>
  );
};
export default UserManagement;
