/**
 * Whole-book backups for the cash model (format version 2).
 * A backup holds every stored collection plus settings and users. Derived
 * figures (balances, credits, cash ledger) are not stored: they are
 * recalculated from the records after a restore.
 */

import { computeBooks } from './engine.js';
import { emptyState } from './service.js';

export const BACKUP_FORMAT = 'ledgerflow-backup';
export const BACKUP_VERSION = 2;
const SAFETY_KEY = 'ledgerflow_safety_snapshot_v2';

export function buildBackup({ state, settings, users, requests, ownerEmail, createdBy }) {
  const books = computeBooks(state);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    model: 'cash-only',
    createdAt: new Date().toISOString(),
    createdBy: createdBy || '',
    data: {
      parties: state.parties,
      groups: state.groups,
      transactions: state.transactions,
      settlements: state.settlements,
      verifications: state.verifications,
      dayClosings: state.dayClosings,
      audit: state.audit,
      legacy: state.legacy || [],
      savedSelections: state.savedSelections || [],
      config: state.config,
      settings,
      users,
      requests,
      ownerEmail: ownerEmail || null,
    },
    // Figures at the time of backup, used to confirm a restore reproduces them.
    checks: {
      currentCash: books.totals.currentCash,
      grossContributionReceivable: books.totals.grossContributionReceivable,
      outstandingAdvances: books.totals.outstandingAdvances,
      totalCredits: books.totals.totalCredits,
      transactions: state.transactions.length,
    },
  };
}

export function backupFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `ledgerflow-backup-v2-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

export function downloadJson(object, filename) {
  const blob = new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const REQUIRED_ARRAYS = ['parties', 'groups', 'transactions', 'settlements', 'verifications', 'dayClosings', 'audit'];

/**
 * Checks a backup file before anything is replaced, and returns what it
 * holds plus the state it would produce.
 */
export async function readBackup(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('That file is not valid JSON. Choose a backup file saved from LedgerFlow.');
  }
  if (!parsed || parsed.format !== BACKUP_FORMAT || !parsed.data) throw new Error('That file is not a LedgerFlow backup.');
  if (parsed.version === 1) {
    throw new Error('This is a version 1 backup from the old bank-and-voucher model. It cannot be restored into the cash books. Its contents are unchanged in the file.');
  }
  if (parsed.version !== BACKUP_VERSION) throw new Error(`Backup version ${parsed.version} is not supported by this app (expects ${BACKUP_VERSION}).`);
  const d = parsed.data;
  const problems = [];
  for (const key of REQUIRED_ARRAYS) if (!Array.isArray(d[key])) problems.push(`missing ${key}`);
  if (!d.config || typeof d.config !== 'object') problems.push('missing configuration');
  const ids = new Set();
  for (const t of d.transactions || []) {
    if (!t.id || ids.has(t.id)) problems.push(`duplicate or missing transaction id ${t.id || ''}`);
    ids.add(t.id);
    if (typeof t.amount !== 'number' || !Number.isFinite(t.amount)) problems.push(`transaction ${t.voucherNo || t.id} has no valid amount`);
  }
  const partyIds = new Set((d.parties || []).map((p) => p.id));
  for (const t of d.transactions || []) {
    for (const a of t.allocations || []) if (!partyIds.has(a.partyId)) problems.push(`${t.voucherNo} refers to a party that is not in the backup`);
  }
  if (problems.length) throw new Error(`The backup failed validation: ${[...new Set(problems)].slice(0, 5).join('; ')}.`);

  const base = emptyState();
  const state = {
    ...base,
    parties: d.parties,
    groups: d.groups,
    transactions: d.transactions,
    settlements: d.settlements,
    verifications: d.verifications,
    dayClosings: d.dayClosings,
    audit: d.audit,
    legacy: Array.isArray(d.legacy) ? d.legacy : [],
    savedSelections: Array.isArray(d.savedSelections) ? d.savedSelections : [],
    config: { ...base.config, ...d.config, prefixes: { ...base.config.prefixes, ...(d.config.prefixes || {}) } },
  };
  const books = computeBooks(state);
  const mismatches = [];
  if (parsed.checks) {
    for (const key of ['currentCash', 'grossContributionReceivable', 'outstandingAdvances', 'totalCredits']) {
      if (parsed.checks[key] !== undefined && parsed.checks[key] !== books.totals[key]) mismatches.push(key);
    }
  }
  return {
    backup: parsed,
    state,
    settings: d.settings || null,
    users: Array.isArray(d.users) ? d.users : [],
    requests: Array.isArray(d.requests) ? d.requests : [],
    ownerEmail: d.ownerEmail || null,
    summary: {
      createdAt: parsed.createdAt,
      createdBy: parsed.createdBy,
      parties: d.parties.length,
      groups: d.groups.length,
      transactions: d.transactions.length,
      settlements: d.settlements.length,
      verifications: d.verifications.length,
      dayClosings: d.dayClosings.length,
      audit: d.audit.length,
      users: Array.isArray(d.users) ? d.users.length : 0,
      currentCash: books.totals.currentCash,
      mismatches,
    },
  };
}

/** Keeps a copy of the current books in the browser before a restore. */
export function saveSafetySnapshot(backup) {
  try {
    localStorage.setItem(SAFETY_KEY, JSON.stringify(backup));
    return true;
  } catch {
    return false;
  }
}

export function loadSafetySnapshot() {
  try {
    const raw = localStorage.getItem(SAFETY_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
