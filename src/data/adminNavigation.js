import {
  LayoutDashboard,
  Users,
  ArrowLeftRight,
  FileText,
  BookOpen,
  Wallet,
  Network,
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
      { id: 'overview', label: 'Dashboard Overview', perm: 'viewDashboard' },
    ],
  },
  {
    id: 'parties',
    label: 'Party Management',
    icon: Users,
    pages: [
      { id: 'all', label: 'All Parties', perm: 'viewParties' },
      { id: 'groups', label: 'Party Groups', perm: 'viewParties' },
      { id: 'details', label: 'Party Details', perm: 'viewParties' },
    ],
  },
  {
    id: 'cash',
    label: 'Cash Transactions',
    icon: ArrowLeftRight,
    pages: [
      { id: 'all', label: 'Cash Transactions', perm: 'viewTransactions' },
    ],
  },
  {
    id: 'drafts',
    label: 'Saved Draft',
    icon: FileText,
    pages: [
      { id: 'list', label: 'Saved Draft', perm: ['createCashReceipt', 'createCashPayment', 'createCombinedReceipt', 'createCombinedPayment'] },
    ],
  },
  {
    id: 'ledgers',
    label: 'Party & Balances',
    icon: BookOpen,
    pages: [
      { id: 'all', label: 'Party & Balances', perm: 'viewPartyLedger' },
    ],
  },
  {
    id: 'cashmgmt',
    label: 'Cash Management',
    icon: Wallet,
    pages: [
      { id: 'company', label: 'Cash Balance', perm: 'viewCashBook' },
      { id: 'book', label: 'Cash Register', perm: 'viewCashBook' },
      { id: 'closing', label: 'Close the Day', perm: 'cashVerification' },
    ],
  },
  {
    id: 'visual',
    label: 'Charts & Flow',
    icon: Network,
    pages: [
      { id: 'dashboard', label: 'Charts & Flow', perm: 'viewReports' },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    icon: ShieldCheck,
    pages: [
      { id: 'users', label: 'Users & Access', perm: 'manageUsers' },
      { id: 'import-export', label: 'Import & Export', perm: ['importRecords', 'exportExcel'] },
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
  'admin/company': { path: 'admin/import-export' },
  'admin/categories': { path: 'admin/import-export' },
  'admin/vouchers': { path: 'admin/import-export' },
  'admin/backup': { path: 'admin/import-export' },
  'cash/due': { path: 'cash/all' },
  'parties/import': { path: 'admin/import-export' },
  'reports/audit': { path: 'admin/audit' },
  // The Reports section is gone; old report links open the Dashboard.
  'reports/daily': { path: 'dashboard/overview' },
  'reports/monthly': { path: 'dashboard/overview' },
  'reports/party': { path: 'dashboard/overview' },
  'reports/group': { path: 'dashboard/overview' },
  'reports/contribution': { path: 'dashboard/overview' },
  'reports/receipts': { path: 'dashboard/overview' },
  'reports/payments': { path: 'dashboard/overview' },
  'reports/outstanding': { path: 'dashboard/overview' },
  'reports/credit': { path: 'dashboard/overview' },
  'reports/advance': { path: 'dashboard/overview' },
  'reports/settlement': { path: 'dashboard/overview' },
  'dashboard/summary': { path: 'dashboard/overview' },
  'dashboard/today': { path: 'dashboard/overview', params: { period: 'today' } },
  'cashmgmt/verify': { path: 'cashmgmt/company' },
  'cashmgmt/counter': { path: 'cashmgmt/company' },
  'cashmgmt/adjustments': { path: 'cashmgmt/company' },
  'cash/quick': { path: 'cash/new' },
  'cash/received': { path: 'cash/new', params: { type: 'in', who: 'one' } },
  'cash/paid': { path: 'cash/new', params: { type: 'out', who: 'one' } },
  'cash/combined-receipt': { path: 'cash/new', params: { type: 'in', who: 'several' } },
  'cash/combined-payment': { path: 'cash/new', params: { type: 'out', who: 'several' } },
  'ledgers/book': { path: 'ledgers/all' },
  'ledgers/statement': { path: 'ledgers/all' },
  'ledgers/contribution': { path: 'ledgers/all' },
  'ledgers/advance': { path: 'ledgers/all' },
  'ledgers/credit': { path: 'ledgers/all' },
  // Advances are not used, so old advance links open the cash list instead.
  'advances/all': { path: 'cash/all' },
  'advances/pending': { path: 'cash/all' },
  'advances/history': { path: 'cash/all' },
  'advances/give': { path: 'cash/new', params: { type: 'out', who: 'one' } },
  'advances/return': { path: 'cash/new', params: { type: 'in', who: 'one' } },
  'visual/advance': { path: 'visual/dashboard' },
  // The Settle-up section is gone: balances and amounts to return live in Party & Balances.
  'settlement/dashboard': { path: 'ledgers/all' },
  'settlement/party': { path: 'ledgers/all' },
  'settlement/history': { path: 'ledgers/all' },
  'settlement/collections': { path: 'ledgers/all' },
  'settlement/recoveries': { path: 'ledgers/all' },
  'settlement/credits': { path: 'ledgers/all' },
  'visual/overview': { path: 'visual/dashboard' },
  'visual/money-flow': { path: 'visual/dashboard' },
  'visual/party': { path: 'visual/dashboard' },
  'visual/custom': { path: 'visual/dashboard', params: { kind: 'group' } },
  'visual/contribution': { path: 'visual/dashboard' },
  'visual/timeline': { path: 'visual/dashboard' },
  'visual/settlement': { path: 'visual/dashboard' },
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
