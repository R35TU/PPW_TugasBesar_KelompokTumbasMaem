import React, { useEffect, useState } from 'react';
import { User, Lock, Save, KeyRound } from 'lucide-react';
import { authService } from '../../services/auth.service';
import { useAuthStore } from '../../store/authStore';
import { useToast } from '../../store/toastStore';

export default function Settings() {
    const { user, setUser } = useAuthStore();
    const toast = useToast();
    const [fullName, setFullName] = useState(user?.fullName || '');
    const [email, setEmail] = useState(user?.email || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [companyOrAgency, setCompanyOrAgency] = useState(user?.companyOrAgency || '');
    const [savingProfile, setSavingProfile] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [savingPassword, setSavingPassword] = useState(false);

    useEffect(() => {
        authService.getMe().then((res) => {
            if (res.data) {
                setUser(res.data);
                setFullName(res.data.fullName || '');
                setEmail(res.data.email || '');
                setPhone(res.data.phone || '');
                setCompanyOrAgency(res.data.companyOrAgency || '');
            }
        }).catch(() => {});
    }, [setUser]);

    const handleSaveProfile = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            setSavingProfile(true);
            const res = await authService.updateMe({
                fullName: fullName.trim(),
                email: email.trim().toLowerCase(),
                phone: phone.trim() || undefined,
                companyOrAgency: companyOrAgency.trim() || undefined,
            });
            if (res.data) setUser(res.data);
            toast.success('Profil berhasil diperbarui.');
        } catch (err: any) {
            const msg = err.response?.data?.message;
            toast.error(Array.isArray(msg) ? msg.join(', ') : msg || 'Gagal memperbarui profil.');
        } finally { setSavingProfile(false); }
    };

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword !== confirmPassword) { toast.error('Konfirmasi sandi baru tidak cocok.'); return; }
        try {
            setSavingPassword(true);
            await authService.changePassword({ currentPassword, newPassword });
            setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
            toast.success('Kata sandi berhasil diubah.');
        } catch (err: any) {
            const msg = err.response?.data?.message;
            toast.error(Array.isArray(msg) ? msg.join(', ') : msg || 'Gagal mengubah kata sandi.');
        } finally { setSavingPassword(false); }
    };
    return (
    <main className="min-h-screen bg-corporate-softGray flex flex-col p-4 sm:p-6 md:p-8">
        <header className="mb-8 text-center mt-6">
        <h1 className="text-3xl font-bold text-corporate-navy font-sans">
            Pengaturan & Keamanan
        </h1>
        <p className="text-corporate-slate mt-2 text-sm sm:text-base">
            Kelola preferensi akun, kata sandi, dan notifikasi aplikasi Anda.
        </p>
        </header>

        <section className="max-w-3xl w-full mx-auto flex-grow space-y-6" aria-label="Formulir Pengaturan dan Keamanan">
        
        <form onSubmit={handleSaveProfile} className="bg-corporate-surface rounded-2xl shadow-sm border border-corporate-border p-6 sm:p-8 space-y-4">
            <h2 className="text-lg font-bold text-corporate-navy flex items-center gap-2 border-b border-corporate-border pb-3">
            <User className="w-5 h-5 text-corporate-slate" aria-hidden="true" />
            Informasi Akun
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-corporate-slate mb-1">Nama Lengkap</label>
                <input type="text" id="fullName" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
            </div>
            <div>
                <label htmlFor="email" className="block text-sm font-medium text-corporate-slate mb-1">Email Kontak</label>
                <input type="email" id="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
            </div>
            <div>
                <label htmlFor="phone" className="block text-sm font-medium text-corporate-slate mb-1">No. HP / WhatsApp</label>
                <input type="text" id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
            </div>
            <div>
                <label htmlFor="company" className="block text-sm font-medium text-corporate-slate mb-1">Instansi / Perusahaan</label>
                <input type="text" id="company" value={companyOrAgency} onChange={(e) => setCompanyOrAgency(e.target.value)} className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
            </div>
            </div>
            <div className="flex justify-end pt-2">
                <button type="submit" disabled={savingProfile} className="inline-flex items-center gap-2 bg-corporate-navy text-white px-6 py-2.5 rounded-xl hover:bg-corporate-slateDark font-medium text-sm disabled:opacity-50">
                    <Save className="w-4 h-4" /><span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil'}</span>
                </button>
            </div>
        </form>

        <form onSubmit={handleChangePassword} className="bg-corporate-surface rounded-2xl shadow-sm border border-corporate-border p-6 sm:p-8 space-y-4">
            <h2 className="text-lg font-bold text-corporate-navy flex items-center gap-2 border-b border-corporate-border pb-3">
            <Lock className="w-5 h-5 text-corporate-slate" aria-hidden="true" />
            Ubah Kata Sandi
            </h2>
            <div className="space-y-4 pt-2">
            <div>
                <label htmlFor="currentPassword" className="block text-sm font-medium text-corporate-slate mb-1">Kata Sandi Saat Ini</label>
                <input type="password" id="currentPassword" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="••••••••" className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-corporate-slate mb-1">Kata Sandi Baru (Min 8 char, huruf & angka)</label>
                <input type="password" id="newPassword" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
                </div>
                <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-corporate-slate mb-1">Konfirmasi Kata Sandi Baru</label>
                <input type="password" id="confirmPassword" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full p-2.5 border border-corporate-border rounded-lg text-sm" />
                </div>
            </div>
            </div>
            <div className="flex justify-end pt-2">
                <button type="submit" disabled={savingPassword} className="inline-flex items-center gap-2 bg-corporate-navy text-white px-6 py-2.5 rounded-xl hover:bg-corporate-slateDark font-medium text-sm disabled:opacity-50">
                    <KeyRound className="w-4 h-4" /><span>{savingPassword ? 'Memproses...' : 'Perbarui Kata Sandi'}</span>
                </button>
            </div>
        </form>
        </section>
        </main>
    );
}
