/**
 * Storage adapter for the financial books.
 *
 * DEVELOPMENT-STAGE STORAGE. Everything is kept in this browser's
 * localStorage. It is not a secure or shared production database: another
 * browser, device or user on the deployed site sees its own separate copy.
 * The optional /api/sync endpoint only exists while running `vite dev` or
 * `vite preview` on one machine; it is not present on Vercel.
 *
 * Screens never touch localStorage directly. They call `loadBooks` /
 * `saveBooks` through the FinanceProvider, so a future backend can replace
 * this file without rewriting any screen.
 */

import { emptyState } from './service.js';

export const STORAGE_KEYS = {
  parties: 'ledgerflow_parties_v2',
  groups: 'ledgerflow_party_groups_v2',
  transactions: 'ledgerflow_cash_transactions_v2',
  settlements: 'ledgerflow_settlements_v2',
  dayClosings: 'ledgerflow_day_closings_v2',
  verifications: 'ledgerflow_cash_verifications_v2',
  audit: 'ledgerflow_audit_events_v2',
  config: 'ledgerflow_finance_config_v2',
  legacy: 'ledgerflow_legacy_records_v2',
  savedSelections: 'ledgerflow_saved_selections_v2',
};

/**
 * Keys the specification lists whose contents are derived, not stored.
 * Allocations live on each transaction; contributions, advances, returns,
 * credits, the cash ledger and settlement items are recalculated by the
 * engine from the transactions every time. Keeping one stored source means
 * no two copies can disagree.
 */
export const DERIVED_COLLECTIONS = [
  'ledgerflow_cash_allocations_v2',
  'ledgerflow_contributions_v2',
  'ledgerflow_advances_v2',
  'ledgerflow_advance_returns_v2',
  'ledgerflow_party_credits_v2',
  'ledgerflow_cash_ledger_v2',
  'ledgerflow_settlement_items_v2',
];

const ARRAY_FIELDS = ['parties', 'groups', 'transactions', 'settlements', 'dayClosings', 'verifications', 'audit', 'legacy', 'savedSelections'];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function hasStoredBooks() {
  try {
    return localStorage.getItem(STORAGE_KEYS.config) != null;
  } catch {
    return false;
  }
}

export function loadBooks() {
  const base = emptyState();
  const state = { ...base, legacy: [], savedSelections: [] };
  for (const field of ARRAY_FIELDS) {
    const value = readJson(STORAGE_KEYS[field], []);
    state[field] = Array.isArray(value) ? value : [];
  }
  const config = readJson(STORAGE_KEYS.config, null);
  state.config = { ...base.config, ...(config && typeof config === 'object' ? config : {}) };
  state.config.prefixes = { ...base.config.prefixes, ...(state.config.prefixes || {}) };
  return state;
}

/**
 * Writes every collection. Returns {ok, error} so the caller can tell the
 * user when the browser refused the write (for example, storage full)
 * instead of pretending it was saved.
 */
export function saveBooks(state) {
  try {
    for (const field of ARRAY_FIELDS) {
      localStorage.setItem(STORAGE_KEYS[field], JSON.stringify(state[field] || []));
    }
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(state.config));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error?.message || 'The browser refused to save.' };
  }
}

/* ------------------------------------------------------------------ */
/* Optional local sync (vite dev / preview only)                       */
/* ------------------------------------------------------------------ */

const SYNC_URL = '/api/sync';

/**
 * Checks whether the development sync endpoint exists. On Vercel it does
 * not, and the app says so rather than claiming data is shared.
 */
export async function probeSync() {
  try {
    const response = await fetch(SYNC_URL, { cache: 'no-store' });
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !type.includes('application/json')) return { available: false, server: null };
    const server = await response.json();
    return { available: true, server };
  } catch {
    return { available: false, server: null };
  }
}

export async function pushBooks(state) {
  const response = await fetch(SYNC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ patch: { financeV2: state } }),
  });
  if (!response.ok) throw new Error(`Sync server answered ${response.status}.`);
  return response.json();
}

export async function pullBooks() {
  const response = await fetch(SYNC_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Sync server answered ${response.status}.`);
  const server = await response.json();
  return normalizeBooks(server?.financeV2);
}

/**
 * Checks a book that came from outside this browser (the dev sync server).
 * Returns a complete state, or null when it is not a v2 cash book, so a
 * stale or foreign payload is ignored instead of replacing local records.
 */
export function normalizeBooks(raw) {
  if (!raw || typeof raw !== 'object' || !raw.config || typeof raw.config !== 'object') return null;
  for (const field of ['parties', 'groups', 'transactions']) if (!Array.isArray(raw[field])) return null;
  const base = emptyState();
  const state = { ...base, legacy: [], savedSelections: [] };
  for (const field of ARRAY_FIELDS) state[field] = Array.isArray(raw[field]) ? raw[field] : [];
  state.config = { ...base.config, ...raw.config, prefixes: { ...base.config.prefixes, ...(raw.config.prefixes || {}) } };
  return state;
}

export function revisionOf(state) {
  return Number(state?.config?.revision || 0);
}
