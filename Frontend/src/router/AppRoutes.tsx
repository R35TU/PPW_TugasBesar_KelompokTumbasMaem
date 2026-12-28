import React, { Suspense, lazy } from 'react';
import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import GuestRoute from './GuestRoute';
import GlobalLayout from '../components/layout/GlobalLayout';
import AuthLayout from '../layouts/AuthLayout';
import LoadingSpinner from '../components/common/LoadingSpinner';

// Import Halaman
import UserProfile from '../pages/akun/UserProfile';
import Settings from '../pages/akun/Settings';
import FAQ from '../pages/FAQ';

const Dashboard = lazy(() => import('../pages/dashboard/Dashboard'));
const NotFound = lazy(() => import('../pages/NotFound'));

const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const Hero = lazy(() => import('../Hero/hero'));
const UserManagement = lazy(() => import('../pages/admin/UserManagement'));
const AuditLogs = lazy(() => import('../pages/audit/AuditLogs'));
const DaftarKontrak = lazy(() => import('../pages/kontrak/DaftarKontrak'));
const DetailKontrak = lazy(() => import('../pages/kontrak/DetailKontrak'));
const DetailKegiatan = lazy(() => import('../pages/kegiatan/DetailKegiatan'));

// Modul Form
const FormKontrak = lazy(() => import('../pages/forms/FormKontrak'));
const FormKegiatan = lazy(() => import('../pages/forms/FormKegiatan'));
const FormLaporan = lazy(() => import('../pages/forms/FormLaporan'));
const FeedbackForm = lazy(() => import('../pages/forms/FeedbackForm'));

// Modul Laporan 
const Laporan = lazy(() => import('../pages/laporan/Laporan'));
const DataLaporan = lazy(() => import('../pages/laporan/DataLaporan'));
// [103122400022] - a. Halaman Detail Item (Dynamic Route)
const DetailLaporan = lazy(() => import('../pages/laporan/DetailLaporan'));
const BuatLaporanHarian = lazy(() => import('../pages/laporan/BuatLaporanHarian'));
const BuatLaporanMingguan = lazy(() => import('../pages/laporan/BuatLaporanMingguan'));

export const AppRoutes: React.FC = () => {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-corporate-softGray">
          <LoadingSpinner size="lg" label="Memuat modul sistem..." />
        </div>
      }
    >
      <Routes>
        <Route path="/" element={<Hero />} />

        <Route element={<GuestRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<GlobalLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />

            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="/users" element={<UserManagement />} />
            </Route>
            <Route path="/audit-logs" element={<AuditLogs />} />

            {/* Modul Kontrak (Task 2) & Kegiatan/RKK (Task 3) */}
            <Route element={<ProtectedRoute allowedRoles={['KONSULTAN', 'DINAS']} />}>
              <Route path="/kontrak" element={<DaftarKontrak />} />
              <Route path="/kontrak/:id" element={<DetailKontrak />} />
              <Route path="/kegiatan/:id" element={<DetailKegiatan />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['KONSULTAN']} />}>
              <Route path="/kontrak/tambah" element={<FormKontrak />} />
              <Route path="/kontrak/:id/edit" element={<FormKontrak />} />
              <Route path="/kontrak/:contractId/kegiatan/tambah" element={<FormKegiatan />} />
              <Route
                path="/kontrak/:contractId/kegiatan/:activityId/edit"
                element={<FormKegiatan />}
              />
            </Route>

            {/* Modul Laporan */}
            <Route path="/laporan" element={<Laporan />} />
            <Route path="/laporan/data" element={<DataLaporan />} />
            <Route path="/laporan/data/:id" element={<DetailLaporan />} />
            {/* [103122400022] - a. Halaman Detail Item (Dynamic Route) */}
            <Route path="/laporan/detail/:id" element={<DetailLaporan />} />
            <Route path="/laporan/harian" element={<BuatLaporanHarian />} />
            <Route path="/laporan/harian/buat" element={<BuatLaporanHarian />} />
            <Route path="/laporan/mingguan" element={<BuatLaporanMingguan />} />
            <Route path="/laporan/harian/buat" element={<FormLaporan />} />

            <Route path="/laporan/buat" element={<FormLaporan />} />

            <Route path="/laporan/:id/edit" element={<FormLaporan />} />

            <Route path="/feedback" element={<FeedbackForm />} />

            <Route path="/pengaturan" element={<UserProfile />} />
            <Route path="/profile" element={<UserProfile />} />
            <Route path="/akun" element={<UserProfile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/faq" element={<FAQ />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;