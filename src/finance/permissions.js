/**
 * Who may do what.
 *
 * DEVELOPMENT-STAGE ONLY. These checks run in the browser and decide what
 * the interface shows and allows. Anyone with access to the browser's
 * storage or developer tools can bypass them. Real enforcement must be done
 * by a future backend that checks every request.
 */

export const PERMISSIONS = [
  { id: 'viewDashboard', label: 'View dashboard', group: 'Overview' },
  { id: 'viewParties', label: 'View parties', group: 'Parties' },
  { id: 'addParty', label: 'Add party', group: 'Parties' },
  { id: 'editParty', label: 'Edit party', group: 'Parties' },
  { id: 'deactivateParty', label: 'Deactivate party', group: 'Parties' },
  { id: 'viewPartyLedger', label: 'View party account', group: 'Parties' },
  { id: 'viewTransactions', label: 'View transactions', group: 'Cash transactions' },
  { id: 'createCashReceipt', label: 'Create cash receipt', group: 'Cash transactions' },
  { id: 'createCashPayment', label: 'Create cash payment', group: 'Cash transactions' },
  { id: 'createCombinedReceipt', label: 'Create combined receipt', group: 'Cash transactions' },
  { id: 'createCombinedPayment', label: 'Create combined payment', group: 'Cash transactions' },
  { id: 'createContributionDue', label: 'Add contribution charge', group: 'Cash transactions' },
  { id: 'giveAdvance', label: 'Give advance', group: 'Advances and money owed' },
  { id: 'recordAdvanceReturn', label: 'Record advance return', group: 'Advances and money owed' },
  { id: 'manageCredits', label: 'Manage money owed to parties', group: 'Advances and money owed' },
  { id: 'allocateReceipts', label: 'Split combined receipts', group: 'Advances and money owed' },
  { id: 'viewCashBook', label: 'View cash book', group: 'Cash management' },
  { id: 'cashVerification', label: 'Do cash count check', group: 'Cash management' },
  { id: 'submitCashAdjustment', label: 'Submit cash correction', group: 'Cash management' },
  { id: 'viewSettlement', label: 'View settle-ups', group: 'Settlement' },
  { id: 'createSettlement', label: 'Create settle-up', group: 'Settlement' },
  { id: 'approveSettlement', label: 'Approve settle-up', group: 'Settlement' },
  { id: 'viewReports', label: 'View reports', group: 'Reports' },
  { id: 'exportExcel', label: 'Export Excel', group: 'Reports' },
  { id: 'exportPdf', label: 'Export PDF', group: 'Reports' },
  { id: 'importRecords', label: 'Import records', group: 'Administration' },
  { id: 'manageSettings', label: 'Manage settings', group: 'Administration' },
  { id: 'manageUsers', label: 'Manage users', group: 'Administration' },
  { id: 'viewAuditLogs', label: 'View audit logs', group: 'Administration' },
  { id: 'restoreBackup', label: 'Restore backup', group: 'Administration' },
  { id: 'resetData', label: 'Reset financial data', group: 'Administration' },
];

export const ALL_PERMISSION_IDS = PERMISSIONS.map((p) => p.id);

export const VIEW_ONLY = ['viewDashboard', 'viewParties', 'viewPartyLedger', 'viewTransactions', 'viewCashBook', 'viewSettlement', 'viewReports'];

export const ROLES = ['Admin', 'Accountant', 'Entry User', 'Read Only'];
export const ACCESS_MODES = ['View Only', 'Edit', 'Custom'];

/**
 * Suggested permissions for a role. Granting a role does not apply these
 * automatically; the form starts every new user at View Only and the Admin
 * ticks anything more.
 */
export const ROLE_SUGGESTIONS = {
  Admin: ALL_PERMISSION_IDS,
  Accountant: [
    ...VIEW_ONLY,
    'addParty', 'editParty', 'createCashReceipt', 'createCashPayment', 'createCombinedReceipt', 'createCombinedPayment',
    'createContributionDue', 'giveAdvance', 'recordAdvanceReturn', 'manageCredits', 'allocateReceipts', 'cashVerification',
    'submitCashAdjustment', 'createSettlement', 'exportExcel', 'exportPdf', 'importRecords',
  ],
  'Entry User': [...VIEW_ONLY, 'createCashReceipt', 'createCashPayment', 'createContributionDue', 'giveAdvance', 'recordAdvanceReturn'],
  'Read Only': VIEW_ONLY,
};

/** Actions only the Admin (company owner) can ever take. */
export const ADMIN_ONLY = ['manageUsers', 'manageSettings', 'restoreBackup', 'resetData', 'approveSettlement', 'reverse', 'approveAdjustment', 'editOpeningBalances', 'reopenDay'];

const OWNER_KEY = 'ledgerflow_owner_email_v2';
const USERS_KEY = 'ledgerflow_users_v2';
const REQUESTS_KEY = 'ledgerflow_access_requests_v2';

export function loadOwnerEmail() {
  try {
    return (localStorage.getItem(OWNER_KEY) || '').toLowerCase() || null;
  } catch {
    return null;
  }
}

export function saveOwnerEmail(email) {
  try {
    localStorage.setItem(OWNER_KEY, email.toLowerCase());
  } catch {
    /* storage unavailable */
  }
}

export function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUsers(users) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    return true;
  } catch {
    return false;
  }
}

export function loadRequests() {
  try {
    const raw = localStorage.getItem(REQUESTS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRequests(list) {
  try {
    localStorage.setItem(REQUESTS_KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Works out what the signed-in email may do.
 * - The owner (Admin) can do everything.
 * - A granted user gets exactly the permissions the Admin ticked, while
 *   the grant is Active and inside its start and expiry dates.
 * - Anyone else gets no access. An unknown email is never made Admin.
 */
export function resolveAccess(email, { ownerEmail, users }) {
  const key = (email || '').trim().toLowerCase();
  if (!key) return { status: 'none', isAdmin: false, permissions: new Set(), user: null };
  if (ownerEmail && key === ownerEmail) {
    const user = users.find((u) => (u.email || '').toLowerCase() === key) || null;
    return { status: 'owner', isAdmin: true, permissions: new Set([...ALL_PERMISSION_IDS, ...ADMIN_ONLY]), user };
  }
  const user = users.find((u) => (u.email || '').toLowerCase() === key);
  if (!user) return { status: 'none', isAdmin: false, permissions: new Set(), user: null };
  if (user.status !== 'Active') return { status: 'inactive', isAdmin: false, permissions: new Set(), user };
  const day = today();
  if (user.accessStart && day < user.accessStart) return { status: 'not-started', isAdmin: false, permissions: new Set(), user };
  if (user.accessExpiry && day > user.accessExpiry) return { status: 'expired', isAdmin: false, permissions: new Set(), user };
  const isAdmin = user.role === 'Admin';
  const permissions = new Set(isAdmin ? [...ALL_PERMISSION_IDS, ...ADMIN_ONLY] : user.permissions || VIEW_ONLY);
  return { status: 'granted', isAdmin, permissions, user };
}

export function can(access, permission) {
  return Boolean(access && access.permissions && access.permissions.has(permission));
}
