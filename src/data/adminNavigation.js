import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  BookOpen,
  HandCoins,
  Scale,
  Wallet,
  Network,
  FileBarChart,
  ShieldCheck,
} from 'lucide-react';

/**
 * The sidebar. Each page lists the permission needed to open it; the
 * sidebar hides pages the signed-in user cannot open.
 */
export const NAV_SECTIONS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    pages: [
      { id: 'overview', label: 'Overview', perm: 'viewDashboard' },
      { id: 'summary', label: 'Financial Summary', perm: 'viewDashboard' },
      { id: 'today', label: "Today's Activity", perm: 'viewDashboard' },
    ],
  },
  {
    id: 'parties',
    label: 'Party Management',
    icon: Users,
    pages: [
      { id: 'all', label: 'All Parties', perm: 'viewParties' },
      { id: 'add', label: 'Add Party', perm: 'addParty' },
      { id: 'groups', label: 'Party Groups', perm: 'viewParties' },
      { id: 'details', label: 'Party Details', perm: 'viewParties' },
      { id: 'import', label: 'Party Import', perm: 'importRecords' },
    ],
  },
  {
    id: 'cash',
    label: 'Cash Transactions',
    icon: ArrowLeftRight,
    pages: [
      { id: 'all', label: 'All Transactions', perm: 'viewTransactions' },
      { id: 'quick', label: 'Quick Cash Entry', perm: ['createCashReceipt', 'createCashPayment'] },
      { id: 'received', label: 'Cash Received', perm: 'createCashReceipt' },
      { id: 'paid', label: 'Cash Paid', perm: 'createCashPayment' },
      { id: 'combined-receipt', label: 'Combined Receipt', perm: 'createCombinedReceipt' },
      { id: 'combined-payment', label: 'Combined Payment', perm: 'createCombinedPayment' },
      { id: 'due', label: 'Contribution Due Entry', perm: 'createContributionDue' },
    ],
  },
  {
    id: 'ledgers',
    label: 'Party Ledgers',
    icon: BookOpen,
    pages: [
      { id: 'all', label: 'All Party Ledgers', perm: 'viewPartyLedger' },
      { id: 'contribution', label: 'Contribution Ledger', perm: 'viewPartyLedger' },
      { id: 'advance', label: 'Advance Ledger', perm: 'viewPartyLedger' },
      { id: 'credit', label: 'Party Credit Ledger', perm: 'viewPartyLedger' },
      { id: 'statement', label: 'Complete Party Statement', perm: 'viewPartyLedger' },
    ],
  },
  {
    id: 'advances',
    label: 'Advance Management',
    icon: HandCoins,
    pages: [
      { id: 'all', label: 'All Advances', perm: 'viewTransactions' },
      { id: 'give', label: 'Give Advance', perm: 'giveAdvance' },
      { id: 'return', label: 'Receive Advance Return', perm: 'recordAdvanceReturn' },
      { id: 'pending', label: 'Pending Recovery', perm: 'viewTransactions' },
      { id: 'history', label: 'Advance History', perm: 'viewTransactions' },
    ],
  },
  {
    id: 'settlement',
    label: 'Settlement',
    icon: Scale,
    pages: [
      { id: 'dashboard', label: 'Settlement Dashboard', perm: 'viewSettlement' },
      { id: 'party', label: 'Party-wise Settlement', perm: 'viewSettlement' },
      { id: 'collections', label: 'Pending Collections', perm: 'viewSettlement' },
      { id: 'recoveries', label: 'Pending Recoveries', perm: 'viewSettlement' },
      { id: 'credits', label: 'Party Credits', perm: 'viewSettlement' },
      { id: 'unallocated', label: 'Unallocated Transactions', perm: 'viewSettlement' },
      { id: 'history', label: 'Settlement History', perm: 'viewSettlement' },
    ],
  },
  {
    id: 'cashmgmt',
    label: 'Cash Management',
    icon: Wallet,
    pages: [
      { id: 'company', label: 'Company Cash', perm: 'viewCashBook' },
      { id: 'book', label: 'Cash Book', perm: 'viewCashBook' },
      { id: 'verify', label: 'Cash Verification', perm: 'cashVerification' },
      { id: 'counter', label: 'Cash Denomination Counter', perm: 'viewCashBook' },
      { id: 'closing', label: 'Daily Closing', perm: 'cashVerification' },
      { id: 'adjustments', label: 'Cash Adjustment History', perm: 'viewCashBook' },
    ],
  },
  {
    id: 'visual',
    label: 'Visual Analytics',
    icon: Network,
    pages: [
      { id: 'overview', label: 'Financial Overview', perm: 'viewReports' },
      { id: 'money-flow', label: 'Money Flow Diagram', perm: 'viewReports' },
      { id: 'party', label: 'Party-wise Visualization', perm: 'viewReports' },
      { id: 'custom', label: 'Custom Group Visualization', perm: 'viewReports' },
      { id: 'contribution', label: 'Contribution Flow', perm: 'viewReports' },
      { id: 'advance', label: 'Advance Flow', perm: 'viewReports' },
      { id: 'timeline', label: 'Cash Movement Timeline', perm: 'viewReports' },
      { id: 'settlement', label: 'Settlement Visualization', perm: 'viewReports' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: FileBarChart,
    pages: [
      { id: 'daily', label: 'Daily Report', perm: 'viewReports' },
      { id: 'monthly', label: 'Monthly Report', perm: 'viewReports' },
      { id: 'party', label: 'Party Report', perm: 'viewReports' },
      { id: 'group', label: 'Group Report', perm: 'viewReports' },
      { id: 'contribution', label: 'Contribution Report', perm: 'viewReports' },
      { id: 'advance', label: 'Advance Report', perm: 'viewReports' },
      { id: 'receipts', label: 'Cash Receipt Report', perm: 'viewReports' },
      { id: 'payments', label: 'Cash Payment Report', perm: 'viewReports' },
      { id: 'outstanding', label: 'Outstanding Report', perm: 'viewReports' },
      { id: 'credit', label: 'Credit Report', perm: 'viewReports' },
      { id: 'settlement', label: 'Settlement Report', perm: 'viewReports' },
      { id: 'audit', label: 'Audit Report', perm: 'viewAuditLogs' },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    icon: ShieldCheck,
    pages: [
      { id: 'users', label: 'Users', perm: 'manageUsers' },
      { id: 'company', label: 'Company Settings', perm: 'manageSettings' },
      { id: 'vouchers', label: 'Voucher Settings', perm: 'manageSettings' },
      { id: 'categories', label: 'Categories', perm: 'manageSettings' },
      { id: 'import-export', label: 'Import / Export', perm: ['importRecords', 'exportExcel'] },
      { id: 'backup', label: 'Backup / Restore', perm: 'manageSettings' },
      { id: 'audit', label: 'Audit History', perm: 'viewAuditLogs' },
      { id: 'data', label: 'Data Management', perm: 'resetData' },
    ],
  },
];

export function findPage(path) {
  const [sectionId, pageId] = (path || '').split('/');
  const section = NAV_SECTIONS.find((s) => s.id === sectionId);
  const page = section?.pages.find((p) => p.id === pageId);
  return section && page ? { section, page } : null;
}

export function allowed(page, can) {
  const perms = Array.isArray(page.perm) ? page.perm : [page.perm];
  return perms.some((p) => can(p));
}
