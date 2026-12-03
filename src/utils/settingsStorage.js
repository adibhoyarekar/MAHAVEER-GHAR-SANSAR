/**
 * Organisation profile, posting preferences and whole-book backups.
 *
 * Everything the app knows lives in the browser, so a backup file is the only
 * way to move the books to another device or recover them after a delete.
 */

const SETTINGS_KEY = 'ledgerflow_settings_v1';
const BACKUP_META_KEY = 'ledgerflow_backup_meta_v1';

export const DATE_FORMATS = ['DD/MM/YYYY', 'DD-MMM-YYYY', 'YYYY-MM-DD'];
export const FINANCIAL_YEAR_STARTS = [
  'April',
  'January',
  'July',
  'October',
];
export const DECIMAL_OPTIONS = ['0', '2'];

export const DEFAULT_SETTINGS = {
  businessName: 'Mahaveer Ghar Sansar',
  logo: '',
  gstin: '',
  pan: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  pin: '',
  financialYearStart: 'April',
  dateFormat: 'DD/MM/YYYY',
  decimals: '2',
  expenseCategories: ['Office expense', 'Travel', 'Refreshments', 'Transport', 'Miscellaneous'],
  advancePurposes: ['Working advance', 'Personal advance', 'Event advance', 'Other'],
  contributionCategories: ['Regular contribution', 'Special contribution', 'Event contribution'],
};

/** Settings that belonged to the old bank-and-voucher model; dropped on load. */
const RETIRED_SETTINGS = ['defaultVoucherType', 'defaultPaymentMode', 'defaultBank', 'bankAccounts', 'upi', 'cheque'];

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    for (const key of RETIRED_SETTINGS) delete merged[key];
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable — keep the in-memory copy */
  }
}

export function loadBackupMeta() {
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBackupMeta(meta) {
  try {
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    /* storage unavailable */
  }
}

export const BACKUP_FORMAT = 'ledgerflow-backup';
export const BACKUP_VERSION = 1;

/** Wraps the whole book in one portable object. */
export function buildBackup({
  parties,
  transactionsByParty,
  vouchers,
  teamMembers,
  accessRequests,
  settings,
}) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    data: {
      parties: parties || [],
      transactionsByParty: transactionsByParty || {},
      vouchers: vouchers || [],
      teamMembers: teamMembers || [],
      accessRequests: accessRequests || [],
      settings: settings || { ...DEFAULT_SETTINGS },
    },
  };
}

export function backupFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  return `ledgerflow-backup-${stamp}.json`;
}

export function downloadBackup(backup) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = backupFileName(new Date(backup.createdAt));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function countTransactions(map) {
  if (!map || typeof map !== 'object') return 0;
  return Object.values(map).reduce(
    (total, list) => total + (Array.isArray(list) ? list.length : 0),
    0
  );
}

/**
 * Reads a backup file and reports what it holds, so the figures can be shown
 * before anything is overwritten.
 */
export async function readBackupFile(file) {
  const text = await file.text();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON. Choose a backup file saved from this app.');
  }

  if (!parsed || parsed.format !== BACKUP_FORMAT || !parsed.data) {
    throw new Error('That file is not a LedgerFlow backup.');
  }

  const data = parsed.data;
  if (!Array.isArray(data.parties) || !Array.isArray(data.vouchers)) {
    throw new Error('The backup is missing its parties or vouchers.');
  }

  return {
    backup: parsed,
    summary: {
      createdAt: parsed.createdAt || null,
      parties: data.parties.length,
      transactions: countTransactions(data.transactionsByParty),
      vouchers: data.vouchers.length,
      users: Array.isArray(data.teamMembers) ? data.teamMembers.length : 0,
      requests: Array.isArray(data.accessRequests)
        ? data.accessRequests.length
        : 0,
      hasSettings: Boolean(data.settings),
    },
  };
}

export function formatBackupTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export { countTransactions };
