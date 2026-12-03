import {
  LayoutDashboard,
  FilePlus2,
  BookOpen,
  Landmark,
  Users,
  FolderTree,
  CheckSquare,
  GitCompareArrows,
  BarChart3,
  Scale,
  UserCog,
  History,
  Settings,
  ShieldAlert,
} from 'lucide-react';

export const ADMIN_NAV_GROUPS = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'quick-entry', label: 'Quick Entry', icon: FilePlus2 },
      { id: 'day-book', label: 'Day Book', icon: BookOpen },
    ],
  },
  {
    label: 'ACCOUNTS',
    items: [
      { id: 'cash-bank', label: 'Cash & Bank', icon: Landmark },
      { id: 'party-ledgers', label: 'Party Ledgers', icon: Users },
      { id: 'chart-of-accounts', label: 'Chart of Accounts', icon: FolderTree },
    ],
  },
  {
    label: 'OPERATIONS',
    items: [
      { id: 'voucher-approvals', label: 'Voucher Approvals', icon: CheckSquare },
      {
        id: 'bank-reconciliation',
        label: 'Bank Reconciliation',
        icon: GitCompareArrows,
      },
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
      { id: 'data-governance', label: 'Data Governance', icon: ShieldAlert },
    ],
  },
];
