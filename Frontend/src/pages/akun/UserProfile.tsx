import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    User,
    Contact,
    ShieldCheck,
    Briefcase,
    Settings,
    Shield,
    HelpCircle,
    ChevronRight,
    Pencil,
    Mail
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { authService } from '../../services/auth.service';

export default function UserProfile() {
    const navigate = useNavigate();
    const { user, setUser } = useAuthStore();

    useEffect(() => {
        authService.getMe().then((res) => res.data && setUser(res.data)).catch(() => {});
    }, [setUser]);

    return (
    <main className="min-h-screen bg-corporate-softGray pb-12">
        <header className="bg-white border-b border-corporate-border px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="w-5"></div>
        <h1 className="text-lg font-bold text-corporate-navy font-sans">
            Akun
        </h1>
        <button
            onClick={() => navigate('/settings')}
            aria-label="Edit Akun"
            className="text-corporate-navy hover:text-corporate-slate transition-colors p-1 rounded focus:outline-none focus:ring-2 focus:ring-corporate-navy"
        >
            <Pencil className="w-5 h-5" />
        </button>
        </header>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        <section className="flex items-center gap-4 py-2" aria-label="Informasi Pengguna">
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-corporate-navy text-white rounded-full flex items-center justify-center font-black text-xl">
                {(user?.fullName || 'TS').slice(0, 2).toUpperCase()}
            </div>

            <div>
            <h2 className="text-lg sm:text-xl font-bold text-corporate-navy">
                {user?.fullName || 'Pengguna SAKA-REP'}
            </h2>
            <p className="text-sm text-corporate-slate font-medium">{user?.role || '-'}</p>
            </div>
        </section>

        <section aria-labelledby="informasi-profil-heading">
            <h3 id="informasi-profil-heading" className="text-sm font-bold text-corporate-navy mb-3">
            Informasi Profil
            </h3>
            <article className="bg-white rounded-2xl border border-corporate-border divide-y divide-corporate-border shadow-sm overflow-hidden">
            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                    <User className="w-5 h-5 text-corporate-slate" />
                <span className="text-sm font-medium text-corporate-navy">Nama Lengkap</span>
                </div>
                <span className="text-sm text-corporate-slate">{user?.fullName || '-'}</span>
            </div>

            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                <Contact className="w-5 h-5 text-corporate-slate" />
                <span className="text-sm font-medium text-corporate-navy">Username</span>
                </div>
                <span className="text-sm text-corporate-slate">@{user?.username || '-'}</span>
            </div>

            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-corporate-slate" />
                <span className="text-sm font-medium text-corporate-navy">Email</span>
                </div>
                <span className="text-sm text-corporate-slate">{user?.email || '-'}</span>
            </div>

            <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-corporate-slate" />
                <span className="text-sm font-medium text-corporate-navy">Role</span>
                </div>
                <span className="text-sm font-bold text-corporate-navy">{user?.role || '-'}</span>
            </div>
            </article>
        </section>

        <section aria-labelledby="proyek-terkait-heading">
            <h3 id="proyek-terkait-heading" className="text-sm font-bold text-corporate-navy mb-3">
            Instansi / Perusahaan
            </h3>
            <article className="bg-white rounded-2xl border border-corporate-border p-4 shadow-sm flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Briefcase className="w-6 h-6" />
            </div>
            <div>
                <h4 className="text-sm font-bold text-corporate-navy">
                {user?.companyOrAgency || 'CV. Tata Saka Consultant'}
                </h4>
                <p className="text-xs text-corporate-slate mt-1">
                Telepon: {user?.phone || '-'}
                </p>
            </div>
            </article>
        </section>

        <section aria-labelledby="menu-lainnya-heading">
            <h3 id="menu-lainnya-heading" className="text-sm font-bold text-corporate-navy mb-3">
            Menu Lainnya
            </h3>
            <article className="bg-white rounded-2xl border border-corporate-border divide-y divide-corporate-border shadow-sm overflow-hidden">
            
            <button 
                onClick={() => navigate('/settings')}
                className="w-full flex items-center justify-between p-4 hover:bg-corporate-slateLighter transition-colors text-left focus:outline-none focus:bg-corporate-slateLighter"
                aria-label="Buka Pengaturan"
            >
                <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-corporate-slate">
                    <Settings className="w-5 h-5" />
                </div>
                <div>
                    <div className="text-sm font-bold text-corporate-navy">Pengaturan</div>
                    <div className="text-xs text-corporate-slate">Notifikasi, Tema, dan lainnya</div>
                </div>
                </div>
                <ChevronRight className="w-5 h-5 text-corporate-slate" />
            </button>

            <button 
                onClick={() => navigate('/audit-logs')}
                className="w-full flex items-center justify-between p-4 hover:bg-corporate-slateLighter transition-colors text-left focus:outline-none focus:bg-corporate-slateLighter"
                aria-label="Buka Audit Log"
            >
                <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-corporate-slate">
                    <Shield className="w-5 h-5" />
                </div>
                <div>
                    <div className="text-sm font-bold text-corporate-navy">Audit Log Aktivitas</div>
                    <div className="text-xs text-corporate-slate">Riwayat login & mutasi data</div>
                </div>
                </div>
                    <ChevronRight className="w-5 h-5 text-corporate-slate" />
            </button>

            <button 
                onClick={() => navigate('/faq')}
                className="w-full flex items-center justify-between p-4 hover:bg-corporate-slateLighter transition-colors text-left focus:outline-none focus:bg-corporate-slateLighter"
                aria-label="Buka Bantuan dan FAQ"
            >
                <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-corporate-slate">
                    <HelpCircle className="w-5 h-5" />
                </div>
                <div>
                    <div className="text-sm font-bold text-corporate-navy">Bantuan & FAQ</div>
                    <div className="text-xs text-corporate-slate">Pusat bantuan dan pertanyaan</div>
                </div>
                </div>
                    <ChevronRight className="w-5 h-5 text-corporate-slate" />
                </button>

                </article>
            </section>
        </div>
    </main>
    );
}
