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
      { id: 'new', label: 'New Cash Entry', perm: ['createCashReceipt', 'createCashPayment', 'createCombinedReceipt', 'createCombinedPayment'] },
      { id: 'due', label: 'Add Contribution Charge', perm: 'createContributionDue' },
    ],
  },
  {
    id: 'ledgers',
    label: 'Party Accounts',
    icon: BookOpen,
    pages: [
      { id: 'all', label: 'All Balances', perm: 'viewPartyLedger' },
      { id: 'book', label: 'Account Book', perm: 'viewPartyLedger' },
      { id: 'statement', label: 'Party Statement', perm: 'viewPartyLedger' },
    ],
  },
  {
    id: 'advances',
    label: 'Advances',
    icon: HandCoins,
    pages: [
      { id: 'all', label: 'All Advances', perm: 'viewTransactions' },
      { id: 'give', label: 'Give Advance', perm: 'giveAdvance' },
      { id: 'return', label: 'Take Advance Back', perm: 'recordAdvanceReturn' },
    ],
  },
  {
    id: 'settlement',
    label: 'Settle-up',
    icon: Scale,
    pages: [
      { id: 'dashboard', label: 'Settle-up Overview', perm: 'viewSettlement' },
      { id: 'party', label: 'Settle-up by Party', perm: 'viewSettlement' },
      { id: 'open', label: 'Pending Money', perm: 'viewSettlement' },
      { id: 'history', label: 'Settle-up History', perm: 'viewSettlement' },
    ],
  },
  {
    id: 'cashmgmt',
    label: 'Cash Management',
    icon: Wallet,
    pages: [
      { id: 'company', label: 'Cash Balance', perm: 'viewCashBook' },
      { id: 'book', label: 'Cash Book', perm: 'viewCashBook' },
      { id: 'verify', label: 'Count the Cash', perm: 'cashVerification' },
      { id: 'counter', label: 'Note & Coin Counter', perm: 'viewCashBook' },
      { id: 'closing', label: 'Close the Day', perm: 'cashVerification' },
      { id: 'adjustments', label: 'Cash Corrections', perm: 'viewCashBook' },
    ],
  },
  {
    id: 'visual',
    label: 'Charts & Flow',
    icon: Network,
    pages: [
      { id: 'overview', label: 'Charts Overview', perm: 'viewReports' },
      { id: 'money-flow', label: 'Money Flow', perm: 'viewReports' },
      { id: 'party', label: 'Party Flow', perm: 'viewReports' },
      { id: 'custom', label: 'Group Flow', perm: 'viewReports' },
      { id: 'contribution', label: 'Contribution Flow', perm: 'viewReports' },
      { id: 'advance', label: 'Advance Flow', perm: 'viewReports' },
      { id: 'timeline', label: 'Cash Timeline', perm: 'viewReports' },
      { id: 'settlement', label: 'Settle-up Flow', perm: 'viewReports' },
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
      { id: 'receipts', label: 'Cash Received Report', perm: 'viewReports' },
      { id: 'payments', label: 'Cash Paid Report', perm: 'viewReports' },
      { id: 'outstanding', label: 'Balance Left Report', perm: 'viewReports' },
      { id: 'credit', label: 'Money Owed Report', perm: 'viewReports' },
      { id: 'settlement', label: 'Settle-up Report', perm: 'viewReports' },
      { id: 'audit', label: 'Activity Log Report', perm: 'viewAuditLogs' },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    icon: ShieldCheck,
    pages: [
      { id: 'users', label: 'Users & Access', perm: 'manageUsers' },
      { id: 'company', label: 'Company Settings', perm: 'manageSettings' },
      { id: 'vouchers', label: 'Entry Numbering', perm: 'manageSettings' },
      { id: 'categories', label: 'Category Lists', perm: 'manageSettings' },
      { id: 'import-export', label: 'Import & Export', perm: ['importRecords', 'exportExcel'] },
      { id: 'backup', label: 'Backup & Restore', perm: 'manageSettings' },
      { id: 'audit', label: 'Activity Log', perm: 'viewAuditLogs' },
      { id: 'data', label: 'Data Tools', perm: 'resetData' },
    ],
  },
];

/**
 * Pages that were merged into another page. Opening an old link (a bookmark,
 * a card on the Overview, a search result) lands on the merged page with the
 * right choice already selected. Extra values in the link (such as a party
 * id) are kept.
 */
export const ROUTE_ALIASES = {
  'cash/quick': { path: 'cash/new' },
  'cash/received': { path: 'cash/new', params: { type: 'in', who: 'one' } },
  'cash/paid': { path: 'cash/new', params: { type: 'out', who: 'one' } },
  'cash/combined-receipt': { path: 'cash/new', params: { type: 'in', who: 'several' } },
  'cash/combined-payment': { path: 'cash/new', params: { type: 'out', who: 'several' } },
  'ledgers/contribution': { path: 'ledgers/book', params: { tab: 'contribution' } },
  'ledgers/advance': { path: 'ledgers/book', params: { tab: 'advance' } },
  'ledgers/credit': { path: 'ledgers/book', params: { tab: 'credit' } },
  'advances/pending': { path: 'advances/all', params: { view: 'pending' } },
  'advances/history': { path: 'advances/all' },
  'settlement/collections': { path: 'settlement/open', params: { tab: 'collect' } },
  'settlement/recoveries': { path: 'settlement/open', params: { tab: 'advances' } },
  'settlement/credits': { path: 'settlement/open', params: { tab: 'owed' } },
  'settlement/unallocated': { path: 'settlement/open', params: { tab: 'split' } },
};

export function resolveRoute(route) {
  const alias = ROUTE_ALIASES[route.path];
  return alias ? { path: alias.path, params: { ...route.params, ...alias.params } } : route;
}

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
