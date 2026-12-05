/**
 * Safe migration of the old (v1) LedgerFlow books into the cash-only model.
 *
 * Nothing old is deleted or overwritten: the v1 keys stay in the browser
 * untouched. The preview reads them, counts them, and shows how each record
 * will be carried over. Only parties become live records. Their old single
 * Dr/Cr opening amount is NOT treated as a contribution or an advance; it is
 * kept as "Legacy balance pending review". Old vouchers and ledger lines are
 * archived as legacy records with a suggested mapping, and only become cash
 * entries when an Admin reviews and posts them one by one.
 */

import { toPaise, round2, parseAmount } from './money.js';
import { newId } from './service.js';

export const LEGACY_KEYS = {
  parties: 'ledgerflow_parties_v1',
  transactions: 'ledgerflow_party_txns_v1',
  vouchers: 'ledgerflow_vouchers_v1',
};

export const MIGRATION_FLAG = 'ledgerflow_migration_v2_done';

function readRaw(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return { present: false, value: null, error: null };
    return { present: true, value: JSON.parse(raw), error: null };
  } catch (error) {
    return { present: true, value: null, error: error?.message || 'Unreadable' };
  }
}

export function migrationDone() {
  try {
    return Boolean(localStorage.getItem(MIGRATION_FLAG));
  } catch {
    return false;
  }
}

export function migrationRecord() {
  try {
    const raw = localStorage.getItem(MIGRATION_FLAG);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function markMigrationDone(summary) {
  try {
    localStorage.setItem(MIGRATION_FLAG, JSON.stringify(summary));
  } catch {
    /* storage unavailable */
  }
}

/** A raw copy of every old collection, for the safety download. */
export function legacySnapshot() {
  const snapshot = {};
  for (const [name, key] of Object.entries(LEGACY_KEYS)) {
    try {
      snapshot[name] = localStorage.getItem(key);
    } catch {
      snapshot[name] = null;
    }
  }
  return { format: 'ledgerflow-legacy-snapshot', createdAt: new Date().toISOString(), keys: LEGACY_KEYS, raw: snapshot };
}

export const VOUCHER_MAPPING = {
  Receipt: 'Suggested as Cash Received only when the old mode was Cash. Otherwise kept as a legacy record.',
  Payment: 'Suggested as Cash Paid only when the old mode was Cash. Otherwise kept as a legacy record.',
  Sales: 'Kept as a legacy receivable. It may be a Contribution Due — needs review.',
  Purchase: 'Kept as a historical legacy payable.',
  Contra: 'Archived as an unsupported legacy record (bank transfer).',
  Journal: 'Kept as a historical manual adjustment that needs review.',
};

export const FIELD_MAPPING = [
  ['partyCode', 'code'],
  ['name', 'name'],
  ['partyType (Customer / Supplier / Other)', 'type (Business / Business / Other)'],
  ['mobile, email, pan, gstin', 'mobile, email, pan, gstin'],
  ['address', 'addressLine1'],
  ['city, state, pin', 'city, state, pinCode'],
  ['notes', 'description'],
  ['status', 'status'],
  ['openingAmount + balanceNature', 'Legacy balance pending review (not counted in any ledger)'],
  ['vouchers / ledger lines', 'Legacy records with a suggested mapping, posted only after review'],
];

function mapPartyType(t) {
  if (t === 'Customer' || t === 'Supplier') return 'Business';
  return 'Individual';
}

function suggestionFor(voucher) {
  const mode = (voucher.mode || '').toLowerCase();
  if (voucher.voucherType === 'Receipt' && mode === 'cash') return { suggestion: 'cash_received', label: 'Cash received (was a cash receipt)' };
  if (voucher.voucherType === 'Payment' && mode === 'cash') return { suggestion: 'cash_paid', label: 'Cash paid (was a cash payment)' };
  if (voucher.voucherType === 'Receipt' || voucher.voucherType === 'Payment') return { suggestion: 'review', label: `Not cash (${voucher.mode || 'mode unknown'}) — review` };
  if (voucher.voucherType === 'Sales') return { suggestion: 'contribution_due_review', label: 'Possible contribution due — review' };
  if (voucher.voucherType === 'Purchase') return { suggestion: 'legacy_payable', label: 'Historical legacy payable' };
  if (voucher.voucherType === 'Contra') return { suggestion: 'archived', label: 'Archived (unsupported)' };
  return { suggestion: 'review', label: 'Manual adjustment — review' };
}

/**
 * Reads the old collections and describes the migration without changing
 * anything. `existingState` is used to spot codes and ids already present.
 */
export function previewMigration(existingState) {
  const parties = readRaw(LEGACY_KEYS.parties);
  const txns = readRaw(LEGACY_KEYS.transactions);
  const vouchers = readRaw(LEGACY_KEYS.vouchers);
  const warnings = [];
  for (const [name, r] of [['parties', parties], ['ledger lines', txns], ['vouchers', vouchers]]) {
    if (r.error) warnings.push(`Old ${name} could not be read (${r.error}). They will be left as they are.`);
  }

  const oldParties = Array.isArray(parties.value) ? parties.value : [];
  const oldVouchers = Array.isArray(vouchers.value) ? vouchers.value : [];
  const oldTxMap = txns.value && typeof txns.value === 'object' ? txns.value : {};

  const existingCodes = new Set(existingState.parties.map((p) => p.code.toUpperCase()));
  const existingIds = new Set(existingState.parties.map((p) => p.id));

  const partyRows = oldParties.map((p) => {
    const code = String(p.partyCode || '').trim().toUpperCase();
    let action = 'create';
    let note = '';
    if (!code || !p.name) {
      action = 'skip';
      note = 'Missing code or name';
    } else if (existingIds.has(p.id)) {
      action = 'skip';
      note = 'Already migrated';
    } else if (existingCodes.has(code)) {
      action = 'skip';
      note = `Code ${code} already exists`;
    }
    const amount = parseAmount(p.openingAmount || 0);
    const legacy = !Number.isNaN(amount) && toPaise(amount) > 0 ? { amount: round2(amount), nature: p.balanceNature || 'Dr', status: 'Pending review' } : null;
    if (legacy) note = note || `Legacy balance ₹${legacy.amount} ${legacy.nature} — pending review`;
    return { old: p, code, action, note, legacy };
  });

  // Ledger lines created from posted vouchers have id `tx-<voucherId>`.
  // They describe the same event, so only the voucher is carried over.
  const voucherIds = new Set(oldVouchers.map((v) => v.id));
  const lineRows = [];
  let linkedLines = 0;
  for (const [partyId, list] of Object.entries(oldTxMap)) {
    if (!Array.isArray(list)) continue;
    for (const line of list) {
      const id = String(line.id || '');
      if (id.startsWith('tx-') && voucherIds.has(id.slice(3))) {
        linkedLines += 1;
        continue;
      }
      lineRows.push({ partyId, line });
    }
  }

  const voucherRows = oldVouchers.map((v) => ({ voucher: v, ...suggestionFor(v) }));
  const counts = {
    parties: oldParties.length,
    partiesToCreate: partyRows.filter((r) => r.action === 'create').length,
    legacyBalances: partyRows.filter((r) => r.legacy && r.action === 'create').length,
    vouchers: oldVouchers.length,
    ledgerLines: lineRows.length + linkedLines,
    linkedLines,
    standaloneLines: lineRows.length,
    cashSuggestions: voucherRows.filter((r) => r.suggestion === 'cash_received' || r.suggestion === 'cash_paid').length,
  };
  if (counts.linkedLines) {
    warnings.push(`${counts.linkedLines} old ledger lines repeat a voucher. Only the voucher is kept, so nothing is counted twice.`);
  }
  const nonCash = voucherRows.filter((r) => ['Receipt', 'Payment'].includes(r.voucher.voucherType) && r.suggestion === 'review').length;
  if (nonCash) warnings.push(`${nonCash} old receipts or payments were not in cash. They are kept as legacy records and not added to company cash.`);

  return {
    hasLegacy: parties.present || vouchers.present || txns.present,
    alreadyDone: migrationDone(),
    counts,
    partyRows,
    voucherRows,
    lineRows,
    warnings,
  };
}

/**
 * Applies a preview. Returns the new state. The caller saves it, writes the
 * flag, and records the audit event; the old keys are not touched.
 */
export function applyMigration(state, preview, actorName) {
  const at = new Date().toISOString();
  const parties = [...state.parties];
  const partyIdMap = new Map();
  for (const row of preview.partyRows) {
    if (row.action !== 'create') continue;
    const p = row.old;
    partyIdMap.set(p.id, p.id);
    parties.push({
      id: p.id,
      code: row.code,
      name: String(p.name).trim(),
      type: mapPartyType(p.partyType),
      contactPerson: '',
      mobile: p.mobile || '',
      alternateMobile: '',
      email: p.email || '',
      pan: (p.pan || '').toUpperCase(),
      gstin: (p.gstin || '').toUpperCase(),
      addressLine1: p.address || '',
      addressLine2: '',
      city: p.city || '',
      district: '',
      state: p.state || '',
      pinCode: p.pin || '',
      country: 'India',
      groupId: null,
      description: p.notes || '',
      status: p.status === 'Inactive' ? 'Inactive' : 'Active',
      openingContributionDue: 0,
      openingContributionCredit: 0,
      openingAdvanceReceivable: 0,
      openingAdvanceReturnCredit: 0,
      otherApprovedPayable: 0,
      effectiveDate: p.effectiveDate || at.slice(0, 10),
      openingNotes: row.legacy ? `Old opening balance ₹${row.legacy.amount} ${row.legacy.nature} — not yet classified.` : '',
      legacyReview: row.legacy,
      migratedFrom: 'v1',
      createdBy: actorName,
      createdAt: at,
      updatedBy: actorName,
      updatedAt: at,
    });
  }

  const legacy = [...(state.legacy || [])];
  const seen = new Set(legacy.map((l) => l.sourceId));
  for (const row of preview.voucherRows) {
    const v = row.voucher;
    if (seen.has(`v:${v.id}`)) continue;
    legacy.push({
      id: newId('leg'),
      sourceId: `v:${v.id}`,
      kind: 'voucher',
      oldType: v.voucherType,
      oldNumber: v.voucherNumber,
      oldMode: v.mode || '',
      oldStatus: v.status,
      date: v.date,
      partyId: v.partyId || null,
      amount: round2(parseAmount(v.amount) || 0),
      description: [v.narration, v.reference ? `Ref ${v.reference}` : '', v.receiverName ? `Receiver ${v.receiverName}` : ''].filter(Boolean).join(' · '),
      suggestion: row.suggestion,
      suggestionLabel: row.label,
      reviewStatus: row.suggestion === 'archived' ? 'Archived' : 'Pending review',
      postedTxId: null,
    });
  }
  for (const { partyId, line } of preview.lineRows) {
    if (seen.has(`l:${line.id}`)) continue;
    const debit = parseAmount(line.debit || 0) || 0;
    const credit = parseAmount(line.credit || 0) || 0;
    legacy.push({
      id: newId('leg'),
      sourceId: `l:${line.id}`,
      kind: 'ledger line',
      oldType: debit ? 'Ledger debit' : 'Ledger credit',
      oldNumber: '',
      oldMode: '',
      oldStatus: 'Posted',
      date: line.date,
      partyId,
      amount: round2(debit || credit),
      description: line.description || '',
      suggestion: 'review',
      suggestionLabel: 'Historical ledger line — review',
      reviewStatus: 'Pending review',
      postedTxId: null,
    });
  }

  return { ...state, parties, legacy };
}
