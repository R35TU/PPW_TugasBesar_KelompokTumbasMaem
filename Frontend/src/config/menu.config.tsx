import {
  LayoutDashboard,
  Folder,
  FileText,
  TrendingUp,
  User,
  MessageSquare,
  Users,
  Activity,
} from 'lucide-react';
import { NavMenuItem } from '../types/navigation.types';

export const MAIN_NAV_ITEMS: NavMenuItem[] = [
  {
    title: 'Dashboard',
    path: '/dashboard',
    icon: <LayoutDashboard className="w-5 h-5" />,
  },
  {
    title: 'Manajemen User',
    path: '/users',
    icon: <Users className="w-5 h-5" />,
    roles: ['ADMIN'],
  },
  {
    title: 'Audit Log',
    path: '/audit-logs',
    icon: <Activity className="w-5 h-5" />,
    roles: ['ADMIN', 'KONSULTAN', 'DINAS'],
  },
  {
    title: 'Kontrak',
    path: '/kontrak',
    icon: <Folder className="w-5 h-5" />,
    roles: ['KONSULTAN', 'DINAS'],
  },
  {
    title: 'Laporan',
    path: '/laporan',
    icon: <FileText className="w-5 h-5" />,
  },
  {
    title: 'Feedback Evaluasi',
    path: '/feedback',
    icon: <MessageSquare className="w-5 h-5" />,
  },
  {
    title: 'Timeline',
    path: '/timeline',
    icon: <TrendingUp className="w-5 h-5" />,
  },
  {
    title: 'Akun',
    path: '/pengaturan',
    icon: <User className="w-5 h-5" />,
  },
];
