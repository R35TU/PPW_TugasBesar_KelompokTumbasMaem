import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CreateUserPayload, UpdateUserPayload, UserProfile, UserRole } from '../../types/auth.types';

const ROLES: UserRole[] = ['ADMIN', 'KONSULTAN', 'DINAS'];

interface Props {
  isOpen: boolean;
  editingUser: UserProfile | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateUserPayload | UpdateUserPayload) => Promise<void>;
}

export const UserFormModal: React.FC<Props> = ({ isOpen, editingUser, submitting, onClose, onSubmit }) => {
  const [form, setForm] = useState({
    fullName: '', username: '', email: '', phone: '', companyOrAgency: '',
    role: 'KONSULTAN' as UserRole, password: '', isActive: true,
  });

  useEffect(() => {
    setForm(editingUser ? {
      fullName: editingUser.fullName, username: editingUser.username, email: editingUser.email,
      phone: editingUser.phone || '', companyOrAgency: editingUser.companyOrAgency || '',
      role: (editingUser.role as UserRole) || 'KONSULTAN', password: '', isActive: editingUser.isActive ?? true,
    } : {
      fullName: '', username: '', email: '', phone: '', companyOrAgency: '',
      role: 'KONSULTAN', password: '', isActive: true,
    });
  }, [editingUser, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = {
      fullName: form.fullName.trim(),
      username: form.username.trim().toLowerCase(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim() || undefined,
      companyOrAgency: form.companyOrAgency.trim() || undefined,
      role: form.role,
      isActive: form.isActive,
    };
    await onSubmit(editingUser && !form.password.trim() ? base : { ...base, password: form.password });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-corporate-border w-full max-w-lg p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-corporate-border pb-3">
          <h2 className="text-lg font-bold text-corporate-navy">{editingUser ? 'Edit Akun' : 'Tambah Akun Baru'}</h2>
          <button onClick={onClose} className="p-1 text-corporate-slate hover:text-corporate-navy"><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Nama Lengkap *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm" />
            <input required placeholder="Username *" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input type="email" required placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm" />
            <input placeholder="No. HP / WhatsApp" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm">
              {ROLES.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
            <input placeholder="Instansi / Perusahaan" value={form.companyOrAgency} onChange={(e) => setForm({ ...form, companyOrAgency: e.target.value })} className="px-3 py-2 border border-corporate-border rounded-xl text-sm" />
          </div>
          <input type="password" required={!editingUser} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder={editingUser ? 'Password baru (opsional)' : 'Password * (Min 8 char, huruf & angka)'} className="w-full px-3 py-2 border border-corporate-border rounded-xl text-sm" />
          <label className="flex items-center gap-2 text-xs font-semibold text-corporate-navy">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>Akun Aktif</span>
          </label>
          <div className="flex justify-end gap-2 pt-3 border-t border-corporate-border">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-corporate-slate rounded-xl">Batal</button>
            <button type="submit" disabled={submitting} className="px-5 py-2 text-xs font-bold bg-corporate-navy text-white rounded-xl disabled:opacity-50">{submitting ? 'Menyimpan...' : 'Simpan'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
