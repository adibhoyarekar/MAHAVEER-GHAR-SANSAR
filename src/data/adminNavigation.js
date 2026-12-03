import {
  LayoutDashboard,
  FilePlus2,
  Landmark,
  Users,
  BarChart3,
  Scale,
  UserCog,
  History,
  Settings,
} from 'lucide-react';

export const ADMIN_NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'quick-entry', label: 'Quick Entry', icon: FilePlus2 },
    ],
  },
  {
    label: 'ACCOUNTS',
    items: [
      { id: 'cash-bank', label: 'Cash & Bank', icon: Landmark },
      { id: 'party-ledgers', label: 'Party Ledgers', icon: Users },
    ],
  },
  {
    label: 'REPORTS',
    items: [
      { id: 'reports-exports', label: 'Reports & Exports', icon: BarChart3 },
      { id: 'trial-balance', label: 'Trial Balance', icon: Scale },
    ],
  },
  {
    label: 'ADMINISTRATION',
    items: [
      { id: 'users-permissions', label: 'Users & Permissions', icon: UserCog },
      { id: 'audit-log', label: 'Audit Log', icon: History },
      { id: 'settings-backups', label: 'Settings & Backups', icon: Settings },
    ],
  },
];
