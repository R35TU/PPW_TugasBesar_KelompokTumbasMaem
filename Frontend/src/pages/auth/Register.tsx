import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';

export const Register: React.FC = () => {
  return (
    <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-corporate-border p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <h1 className="text-xl font-black text-corporate-navy">Registrasi Terkontrol Admin</h1>
      <p className="text-xs text-corporate-slate leading-relaxed">
        Pembuatan akun baru pada sistem SAKA-REP hanya dapat dilakukan oleh{' '}
        <strong className="text-corporate-navy">ADMIN</strong> melalui halaman Manajemen Akun.
      </p>
      <Link
        to="/login"
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-corporate-navy text-white text-xs font-bold rounded-xl hover:bg-corporate-slateDark transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Halaman Login</span>
      </Link>
    </div>
  );
};

export default Register;
