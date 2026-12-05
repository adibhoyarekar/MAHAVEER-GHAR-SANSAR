/**
 * The financial service. Every change to the books goes through one of these
 * functions. Each takes the current state, an input and the acting user, and
 * returns a new state plus the record it created. Components never change a
 * balance themselves: balances are always recalculated by the engine from
 * the records this service writes.
 *
 * Inputs are validated here. Invalid input throws a FinanceError carrying a
 * list of {field, message} so forms can show the problem next to the field.
 */

import { add, sub, sum, maxMoney, round2, toPaise, parseAmount } from './money.js';
import {
  DEFAULT_PREFIXES,
  GROUP_TYPES,
  OPEN_SETTLEMENT_STATUSES,
  SETTLEMENT_STATUSES,
  TX_KIND,
  TX_STATUS,
} from './constants.js';
import { calculateSettlement, computeBooks, unallocatedOf } from './engine.js';

export class FinanceError extends Error {
  constructor(errors) {
    const list = Array.isArray(errors) ? errors : [{ field: null, message: String(errors) }];
    super(list.map((e) => e.message).join(' '));
    this.name = 'FinanceError';
    this.errors = list;
  }
}

const fail = (field, message) => {
  throw new FinanceError([{ field, message }]);
};

/* ------------------------------------------------------------------ */
/* Basics                                                              */
/* ------------------------------------------------------------------ */

let idCounter = 0;
export function newId(prefix) {
  idCounter = (idCounter + 1) % 1e6;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${rand}`;
}

export function emptyState() {
  return {
    parties: [],
    groups: [],
    transactions: [],
    settlements: [],
    verifications: [],
    dayClosings: [],
    audit: [],
    config: {
      openingCash: 0,
      openingCashDate: '',
      prefixes: { ...DEFAULT_PREFIXES },
      seq: 0,
    },
  };
}

export function actorName(actor) {
  if (!actor) return 'Unknown user';
  return actor.name || actor.fullName || actor.email || 'Unknown user';
}

function nowIso(clock) {
  return clock ? clock() : new Date().toISOString();
}

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function requireAmount(value, field = 'amount', { allowZero = false } = {}) {
  const amount = parseAmount(value);
  if (Number.isNaN(amount)) fail(field, 'Enter an amount in rupees, with at most two decimal places.');
  if (amount < 0) fail(field, 'Amount cannot be negative.');
  if (!allowZero && toPaise(amount) === 0) fail(field, 'Amount must be more than zero.');
  return amount;
}

function requireDate(value, field = 'date') {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail(field, 'Choose a date.');
  return value;
}

function findParty(state, id, field = 'partyId') {
  const party = state.parties.find((p) => p.id === id);
  if (!party) fail(field, 'Choose a party.');
  if (party.status === 'Inactive') fail(field, `${party.name} is inactive. Reactivate the party first.`);
  return party;
}

function closedDay(state, date) {
  return (state.dayClosings || []).find((d) => d.date === date && d.status === 'Closed');
}

function assertDayOpen(state, date) {
  if (closedDay(state, date)) {
    fail('date', `The cash day ${date} is closed, so no cash entry can be added or changed on that date. Reopen it from Cash Management → Close the Day. A closed day opens again by itself on the next date.`);
  }
}

export function nextVoucherNo(state, kindKey) {
  const prefix = (state.config.prefixes && state.config.prefixes[kindKey]) || DEFAULT_PREFIXES[kindKey] || 'V';
  let max = 0;
  const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`);
  for (const t of state.transactions) {
    const m = re.exec(t.voucherNo || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  for (const s of state.settlements || []) {
    const m = re.exec(s.number || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${String(max + 1).padStart(4, '0')}`;
}

function audit(state, actor, { module, action, recordId, previous = null, next = null, description, reason = '' }, clock) {
  const event = {
    id: newId('aud'),
    at: nowIso(clock),
    user: actorName(actor),
    userEmail: actor?.email || '',
    module,
    action,
    recordId,
    previous,
    next,
    description,
    reason,
  };
  return { ...state, audit: [...(state.audit || []), event] };
}

function duplicateSubmission(state, submissionKey) {
  if (!submissionKey) return null;
  return state.transactions.find((t) => t.submissionKey === submissionKey) || null;
}

function voucherKindKey(kind) {
  if (kind === TX_KIND.CASH_IN) return 'cashReceived';
  if (kind === TX_KIND.CASH_OUT) return 'cashPaid';
  if (kind === TX_KIND.CONTRIBUTION_DUE) return 'contributionDue';
  return 'adjustment';
}

/**
 * Writes one transaction. All public operations below build their record
 * and pass it here, so numbering, sequencing, audit and duplicate checks
 * happen in one place.
 */
function writeTransaction(state, draft, actor, options = {}) {
  const existing = duplicateSubmission(state, draft.submissionKey);
  if (existing) return { state, record: existing, duplicate: true };

  if (draft.importKey && state.transactions.some((t) => t.importKey === draft.importKey)) {
    fail('voucherNo', `Voucher ${draft.voucherNo || draft.importKey} has already been imported.`);
  }

  if (draft.voucherNo && state.transactions.some((t) => t.voucherNo === draft.voucherNo)) {
    fail('voucherNo', `Voucher number ${draft.voucherNo} is already in use.`);
  }

  const status = draft.status || TX_STATUS.POSTED;
  if ((status === TX_STATUS.POSTED || status === TX_STATUS.DRAFT) && (draft.direction === 'in' || draft.direction === 'out')) {
    assertDayOpen(state, draft.date);
  }

  const seq = (state.config.seq || 0) + 1;
  const at = nowIso(options.clock);
  const record = {
    id: draft.id || newId('tx'),
    voucherNo: draft.voucherNo || nextVoucherNo(state, voucherKindKey(draft.kind)),
    seq,
    date: draft.date,
    time: draft.time || '',
    kind: draft.kind,
    direction: draft.direction || null,
    category: draft.category || '',
    amount: round2(draft.amount),
    allocations: (draft.allocations || []).map((a) => ({ ...a, amount: round2(a.amount) })),
    groupId: draft.groupId || null,
    settlementId: draft.settlementId || null,
    creditType: draft.creditType || null,
    purpose: draft.purpose || '',
    expectedReturnDate: draft.expectedReturnDate || '',
    expenseCategory: draft.expenseCategory || '',
    payeeName: draft.payeeName || '',
    description: (draft.description || '').trim(),
    reference: (draft.reference || '').trim(),
    remarks: (draft.remarks || '').trim(),
    attachment: draft.attachment || '',
    dueDate: draft.dueDate || '',
    contributionCategory: draft.contributionCategory || '',
    payerDescription: (draft.payerDescription || '').trim(),
    allocationNotes: (draft.allocationNotes || '').trim(),
    status,
    createdBy: actorName(actor),
    createdByEmail: actor?.email || '',
    createdAt: at,
    approvedBy: status === TX_STATUS.POSTED ? actorName(actor) : '',
    approvedAt: status === TX_STATUS.POSTED ? at : '',
    reversedBy: null,
    reversalOf: draft.reversalOf || null,
    submissionKey: draft.submissionKey || null,
    importKey: draft.importKey || null,
    source: draft.source || 'manual',
  };

  let next = {
    ...state,
    transactions: [...state.transactions, record],
    config: { ...state.config, seq },
  };
  next = audit(
    next,
    actor,
    {
      module: options.module || 'Cash Transactions',
      action: options.action || (status === TX_STATUS.POSTED ? 'Posted' : 'Saved draft'),
      recordId: record.voucherNo,
      next: summarizeTx(record, state),
      description: options.description || describeTx(record, state),
      reason: draft.reason || '',
    },
    options.clock
  );
  return { state: next, record };
}

function partyName(state, id) {
  return state.parties.find((p) => p.id === id)?.name || id;
}

function summarizeTx(t, state) {
  return {
    voucherNo: t.voucherNo,
    date: t.date,
    kind: t.kind,
    category: t.category,
    amount: t.amount,
    status: t.status,
    allocations: t.allocations.map((a) => `${partyName(state, a.partyId)} ₹${a.amount}`).join(', '),
  };
}

const KIND_LABEL = {
  cash_in: 'Cash received',
  cash_out: 'Cash paid',
  contribution_due: 'New amount',
  adjustment: 'Adjustment',
};

function describeTx(t, state) {
  const who = t.allocations.length
    ? t.allocations.map((a) => partyName(state, a.partyId)).join(', ')
    : t.groupId
      ? state.groups.find((g) => g.id === t.groupId)?.name || 'group'
      : t.payeeName || 'company';
  return `${KIND_LABEL[t.kind] || t.kind} ${t.voucherNo}: ₹${t.amount} (${t.category.replace(/_/g, ' ')}) — ${who}`;
}

function normalizeAllocations(state, rows, { requireParty = true } = {}) {
  const errors = [];
  const seen = new Set();
  const list = [];
  (rows || []).forEach((row, i) => {
    if (!row || (!row.partyId && (row.amount === '' || row.amount == null))) return;
    const amount = parseAmount(row.amount);
    if (!row.partyId && requireParty) {
      errors.push({ field: `allocations.${i}.partyId`, message: `Row ${i + 1}: choose a party.` });
      return;
    }
    if (Number.isNaN(amount) || toPaise(amount) <= 0) {
      errors.push({ field: `allocations.${i}.amount`, message: `Row ${i + 1}: enter an amount more than zero.` });
      return;
    }
    const party = state.parties.find((p) => p.id === row.partyId);
    if (!party) {
      errors.push({ field: `allocations.${i}.partyId`, message: `Row ${i + 1}: that party no longer exists.` });
      return;
    }
    if (party.status === 'Inactive') {
      errors.push({ field: `allocations.${i}.partyId`, message: `Row ${i + 1}: ${party.name} is inactive.` });
      return;
    }
    const key = `${row.partyId}|${row.purpose || ''}|${row.advanceRef || ''}`;
    if (seen.has(key)) {
      errors.push({ field: `allocations.${i}.partyId`, message: `Row ${i + 1}: ${party.name} is listed twice.` });
      return;
    }
    seen.add(key);
    list.push({ ...row, amount });
  });
  if (errors.length) throw new FinanceError(errors);
  return list;
}

/* ------------------------------------------------------------------ */
/* Cash received / cash paid                                           */
/* ------------------------------------------------------------------ */

const RECEIPT_CATEGORIES = new Set(['contribution', 'advance_return', 'other']);
const PAYMENT_CATEGORIES = new Set(['advance', 'expense', 'refund', 'settlement', 'other']);

/** Cash received from one party. */
export function createCashReceipt(state, input, actor, options) {
  const date = requireDate(input.date);
  const amount = requireAmount(input.amount);
  const category = input.category || 'contribution';
  if (!RECEIPT_CATEGORIES.has(category)) fail('category', 'Choose what the cash is for.');
  const allocations = [];
  if (category !== 'other' || input.partyId) {
    const party = findParty(state, input.partyId);
    allocations.push({ partyId: party.id, amount, advanceRef: input.advanceRef || null });
  }
  return writeTransaction(
    state,
    {
      ...input,
      date,
      amount,
      kind: TX_KIND.CASH_IN,
      direction: 'in',
      category,
      allocations,
    },
    actor,
    options
  );
}

/** Cash paid to one party or for a company expense. */
export function createCashPayment(state, input, actor, options) {
  const date = requireDate(input.date);
  const amount = requireAmount(input.amount);
  const category = input.category || 'expense';
  if (!PAYMENT_CATEGORIES.has(category)) fail('category', 'Choose what the cash is for.');

  if (category === 'advance') {
    if (input.recoverable === false) {
      return createCashPayment(state, { ...input, category: 'expense', expenseCategory: input.expenseCategory || 'Non-recoverable advance' }, actor, options);
    }
    return createAdvance(state, input, actor, options);
  }

  const allocations = [];
  if (category === 'refund' || category === 'settlement') {
    const party = findParty(state, input.partyId);
    const books = computeBooks(state);
    const creditType = input.creditType || 'excess_contribution';
    const available = books.parties.get(party.id)?.creditTotals[creditType] || 0;
    if (toPaise(amount) > toPaise(available)) {
      fail('amount', `${party.name} has ₹${available} of ${creditType.replace(/_/g, ' ')} credit available. A refund cannot be more than that.`);
    }
    allocations.push({ partyId: party.id, amount, creditType });
  } else if (input.partyId) {
    const party = findParty(state, input.partyId);
    allocations.push({ partyId: party.id, amount });
  }

  if (category === 'expense' && !input.partyId && !(input.payeeName || '').trim()) {
    fail('payeeName', 'Enter who the cash was paid to.');
  }

  const books = computeBooks(state, { asOn: date });
  if (!options?.allowNegativeCash && toPaise(amount) > toPaise(books.totals.currentCash)) {
    fail('amount', `Cash with us on ${date} is ₹${books.totals.currentCash}. This payment would make it negative.`);
  }

  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.CASH_OUT, direction: 'out', category, allocations },
    actor,
    options
  );
}

/**
 * One cash amount received from several parties or a group. The allocation
 * rows must add up to the full amount; the cash is counted once.
 */
export function createCombinedReceipt(state, input, actor, options) {
  const date = requireDate(input.date);
  const amount = requireAmount(input.amount);
  const category = input.category || 'contribution';
  if (!RECEIPT_CATEGORIES.has(category)) fail('category', 'Choose what the cash is for.');
  const allocations = normalizeAllocations(state, input.allocations);
  const allocated = sum(allocations, (a) => a.amount);
  if (toPaise(allocated) > toPaise(amount)) {
    fail('allocations', `Allocated ₹${allocated} is more than the ₹${amount} received.`);
  }
  const remainder = sub(amount, allocated);
  if (toPaise(remainder) > 0) {
    // A receipt from several parties or a group must be fully divided when it
    // is entered. Only data imported from before this rule may stay part-split.
    if (!input.allowUnsplit) {
      fail('allocations', `₹${remainder} is not given to any party yet. Divide the full ₹${amount} between the parties to continue.`);
    }
    if (category !== 'contribution') {
      fail('allocations', 'Allocate the full amount: only contribution receipts can be held unallocated.');
    }
    if (input.groupId && !state.groups.find((g) => g.id === input.groupId)) fail('groupId', 'Choose a group.');
    if (!input.groupId && !input.allowSuspense) {
      fail('groupId', `₹${remainder} is unallocated. Choose the group it was received from, or allocate it to parties.`);
    }
  }
  if (allocations.length === 0 && !input.groupId) fail('allocations', 'Add at least one party, or choose a group.');
  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.CASH_IN, direction: 'in', category, allocations },
    actor,
    options
  );
}

/** One cash amount paid out to several parties. Must be fully allocated. */
export function createCombinedPayment(state, input, actor, options) {
  const date = requireDate(input.date);
  const amount = requireAmount(input.amount);
  const category = input.category || 'advance';
  if (!PAYMENT_CATEGORIES.has(category)) fail('category', 'Choose what the cash is for.');
  const allocations = normalizeAllocations(state, input.allocations);
  if (allocations.length === 0) fail('allocations', 'Add at least one party.');
  const allocated = sum(allocations, (a) => a.amount);
  if (toPaise(allocated) !== toPaise(amount)) {
    fail('allocations', `Rows add up to ₹${allocated}; the payment is ₹${amount}. They must match.`);
  }
  if (category === 'refund' || category === 'settlement') {
    const books = computeBooks(state);
    for (const a of allocations) {
      const type = a.creditType || input.creditType || 'excess_contribution';
      const available = books.parties.get(a.partyId)?.creditTotals[type] || 0;
      if (toPaise(a.amount) > toPaise(available)) {
        fail('allocations', `${partyName(state, a.partyId)} has only ₹${available} of ${type.replace(/_/g, ' ')} credit.`);
      }
      a.creditType = type;
    }
  }
  const books = computeBooks(state, { asOn: date });
  if (!options?.allowNegativeCash && toPaise(amount) > toPaise(books.totals.currentCash)) {
    fail('amount', `Cash with us on ${date} is ₹${books.totals.currentCash}. This payment would make it negative.`);
  }
  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.CASH_OUT, direction: 'out', category, allocations },
    actor,
    options
  );
}

/* ------------------------------------------------------------------ */
/* Contribution dues (no cash)                                         */
/* ------------------------------------------------------------------ */

/**
 * Records that parties owe a contribution. It moves no cash. Either a list
 * of party rows, or a group-level due with no rows.
 */
export function createContributionDue(state, input, actor, options) {
  const date = requireDate(input.date);
  const allocations = normalizeAllocations(state, input.allocations);
  let amount;
  if (allocations.length) {
    amount = sum(allocations, (a) => a.amount);
  } else if (input.groupId) {
    const group = state.groups.find((g) => g.id === input.groupId);
    if (!group) fail('groupId', 'Choose a group.');
    if (group.type !== 'financial') fail('groupId', 'A group-level due needs a financial contribution group.');
    amount = requireAmount(input.amount);
  } else {
    fail('allocations', 'Add at least one party.');
  }
  if (!(input.description || '').trim()) fail('description', 'Describe what the contribution is for.');
  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.CONTRIBUTION_DUE, direction: null, category: 'contribution', allocations },
    actor,
    { module: 'Contributions', ...options }
  );
}

/* ------------------------------------------------------------------ */
/* Advances                                                            */
/* ------------------------------------------------------------------ */

export function createAdvance(state, input, actor, options) {
  const rows = input.allocations
    ? input.allocations
    : [{ partyId: input.partyId, amount: input.amount, purpose: input.purpose, expectedReturnDate: input.expectedReturnDate }];
  const allocations = normalizeAllocations(state, rows);
  if (!allocations.length) fail('partyId', 'Choose a party.');
  const amount = sum(allocations, (a) => a.amount);
  const date = requireDate(input.date);
  const books = computeBooks(state, { asOn: date });
  if (!options?.allowNegativeCash && toPaise(amount) > toPaise(books.totals.currentCash)) {
    fail('amount', `Cash with us on ${date} is ₹${books.totals.currentCash}. This advance would make it negative.`);
  }
  return writeTransaction(
    state,
    {
      ...input,
      date,
      amount,
      kind: TX_KIND.CASH_OUT,
      direction: 'out',
      category: 'advance',
      allocations: allocations.map((a) => ({
        partyId: a.partyId,
        amount: a.amount,
        purpose: a.purpose || input.purpose || '',
        expectedReturnDate: a.expectedReturnDate || input.expectedReturnDate || '',
      })),
    },
    actor,
    { module: 'Advance Management', ...options }
  );
}

/**
 * Cash returned against an advance. Anything above the party's outstanding
 * advance becomes an excess-advance-return credit, kept separate.
 */
export function createAdvanceReturn(state, input, actor, options) {
  return createCashReceipt(
    state,
    { ...input, category: 'advance_return' },
    actor,
    { module: 'Advance Management', ...options }
  );
}

/** Writes off part of an advance. Moves no cash; Admin approval is the caller's job. */
export function writeOffAdvance(state, input, actor, options) {
  const party = findParty(state, input.partyId);
  const amount = requireAmount(input.amount);
  const date = requireDate(input.date);
  if (!(input.reason || '').trim()) fail('reason', 'Give a reason for the write-off.');
  const books = computeBooks(state);
  const outstanding = books.parties.get(party.id)?.advance.outstanding || 0;
  if (toPaise(amount) > toPaise(outstanding)) fail('amount', `${party.name} has ₹${outstanding} outstanding.`);
  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.ADJUSTMENT, category: 'advance_writeoff', allocations: [{ partyId: party.id, amount, advanceRef: input.advanceRef || null }] },
    actor,
    { module: 'Advance Management', action: 'Written off', ...options }
  );
}

/* ------------------------------------------------------------------ */
/* Group receipts                                                      */
/* ------------------------------------------------------------------ */

/**
 * Allocates part of an unallocated group receipt to members. No new cash:
 * the original receipt gains allocation rows, and the audit log records the
 * before and after.
 */
export function allocateGroupReceipt(state, input, actor, options) {
  const tx = state.transactions.find((t) => t.id === input.txId);
  if (!tx) fail('txId', 'Choose the receipt to allocate.');
  if (tx.status !== TX_STATUS.POSTED || tx.reversedBy || tx.reversalOf) fail('txId', 'Only a posted receipt can be allocated.');
  const rows = normalizeAllocations(state, input.allocations);
  if (!rows.length) fail('allocations', 'Add at least one member.');
  const group = tx.groupId ? state.groups.find((g) => g.id === tx.groupId) : null;
  if (group) {
    for (const row of rows) {
      const member = state.parties.find((p) => p.id === row.partyId);
      if (member.groupId !== group.id) fail('allocations', `${member.name} is not a member of ${group.name}.`);
    }
  }
  const remainder = unallocatedOf(tx);
  const adding = sum(rows, (a) => a.amount);
  if (toPaise(adding) > toPaise(remainder)) {
    fail('allocations', `Only ₹${remainder} of ${tx.voucherNo} is unallocated.`);
  }
  const merged = [...tx.allocations];
  for (const row of rows) {
    const existing = merged.find((a) => a.partyId === row.partyId);
    if (existing) existing.amount = add(existing.amount, row.amount);
    else merged.push({ partyId: row.partyId, amount: row.amount });
  }
  const updated = { ...tx, allocations: merged.map((a) => ({ ...a })) };
  let next = { ...state, transactions: state.transactions.map((t) => (t.id === tx.id ? updated : t)) };
  next = audit(
    next,
    actor,
    {
      module: 'Cash Transactions',
      action: 'Allocated',
      recordId: tx.voucherNo,
      previous: summarizeTx(tx, state),
      next: summarizeTx(updated, state),
      description: `Allocated ₹${adding} of ${tx.voucherNo} to ${rows.map((r) => partyName(state, r.partyId)).join(', ')}. No new cash was recorded.`,
      reason: input.reason || '',
    },
    options?.clock
  );
  return { state: next, record: updated };
}

/* ------------------------------------------------------------------ */
/* Credits                                                             */
/* ------------------------------------------------------------------ */

export function createPartyCredit(state, input, actor, options) {
  const party = findParty(state, input.partyId);
  const amount = requireAmount(input.amount);
  const date = requireDate(input.date);
  if (!(input.reason || '').trim()) fail('reason', 'Give the reason this credit was approved.');
  return writeTransaction(
    state,
    { ...input, date, amount, kind: TX_KIND.ADJUSTMENT, category: 'other_credit', allocations: [{ partyId: party.id, amount }], description: input.description || input.reason },
    actor,
    { module: 'Party Credits', action: 'Credit approved', ...options }
  );
}

/** Refunds a party's credit in cash. */
export function refundPartyCredit(state, input, actor, options) {
  return createCashPayment(state, { ...input, category: 'refund' }, actor, { module: 'Party Credits', action: 'Refunded', ...options });
}

/**
 * Uses a party's own credit against the same party's contribution or
 * advance balance. Never across parties, and never automatically.
 */
export function adjustPartyCredit(state, input, actor, options) {
  const party = findParty(state, input.partyId);
  const amount = requireAmount(input.amount);
  const date = requireDate(input.date);
  if (input.targetPartyId && input.targetPartyId !== party.id) {
    fail('targetPartyId', "A party's credit can only be used against that same party's balance.");
  }
  const fromCredit = input.fromCredit || 'excess_contribution';
  const toLedger = input.toLedger === 'advance' ? 'advance' : 'contribution';
  const books = computeBooks(state);
  const s = books.parties.get(party.id);
  const available = s.creditTotals[fromCredit] || 0;
  if (toPaise(amount) > toPaise(available)) fail('amount', `${party.name} has ₹${available} of this credit available.`);
  const target = toLedger === 'advance' ? s.advance.outstanding : s.contribution.outstanding;
  if (toPaise(amount) > toPaise(maxMoney(target, 0))) {
    fail('amount', `${party.name} owes ₹${maxMoney(target, 0)} on the ${toLedger} ledger.`);
  }
  if (!(input.reason || '').trim()) fail('reason', 'Give a reason for the adjustment.');
  return writeTransaction(
    state,
    {
      ...input,
      date,
      amount,
      kind: TX_KIND.ADJUSTMENT,
      category: 'credit_use',
      allocations: [{ partyId: party.id, amount, fromCredit, toLedger }],
      description: input.description || `Used ${fromCredit.replace(/_/g, ' ')} credit against ${toLedger}`,
    },
    actor,
    { module: 'Party Credits', action: 'Adjusted', ...options }
  );
}

/* ------------------------------------------------------------------ */
/* Drafts and reversals                                                */
/* ------------------------------------------------------------------ */

export function postDraft(state, txId, actor, options) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) fail('txId', 'That draft no longer exists.');
  if (tx.status !== TX_STATUS.DRAFT) fail('txId', 'Only a draft can be posted.');
  if (tx.direction) assertDayOpen(state, tx.date);
  if (tx.direction === 'out') {
    const books = computeBooks(state, { asOn: tx.date });
    if (toPaise(tx.amount) > toPaise(books.totals.currentCash)) {
      fail('amount', `Cash with us on ${tx.date} is ₹${books.totals.currentCash}. Posting would make it negative.`);
    }
  }
  const at = nowIso(options?.clock);
  const updated = { ...tx, status: TX_STATUS.POSTED, approvedBy: actorName(actor), approvedAt: at };
  let next = { ...state, transactions: state.transactions.map((t) => (t.id === tx.id ? updated : t)) };
  next = audit(next, actor, { module: 'Cash Transactions', action: 'Posted', recordId: tx.voucherNo, previous: { status: tx.status }, next: { status: updated.status }, description: `Posted draft ${tx.voucherNo}.` }, options?.clock);
  return { state: next, record: updated };
}

/** Drafts can be discarded. Posted records cannot be deleted, only reversed. */
export function discardDraft(state, txId, actor, options) {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) fail('txId', 'That draft no longer exists.');
  if (tx.status !== TX_STATUS.DRAFT) fail('txId', 'A posted transaction cannot be deleted. Reverse it instead.');
  let next = { ...state, transactions: state.transactions.filter((t) => t.id !== txId) };
  next = audit(next, actor, { module: 'Cash Transactions', action: 'Discarded draft', recordId: tx.voucherNo, previous: summarizeTx(tx, state), description: `Discarded draft ${tx.voucherNo}.` }, options?.clock);
  return { state: next, record: tx };
}

/**
 * Reverses a posted record with an opposite entry. Both stay in the books;
 * the original is marked reversed and drops out of the party ledgers, and
 * the cash book shows both lines, netting to zero.
 */
export function reverseTransaction(state, input, actor, options) {
  const tx = state.transactions.find((t) => t.id === input.txId);
  if (!tx) fail('txId', 'Choose the transaction to reverse.');
  if (tx.status !== TX_STATUS.POSTED) fail('txId', 'Only a posted transaction can be reversed. Discard a draft instead.');
  if (tx.reversedBy) fail('txId', `${tx.voucherNo} has already been reversed.`);
  if (tx.reversalOf) fail('txId', `${tx.voucherNo} is itself a reversal.`);
  if (!(input.reason || '').trim()) fail('reason', 'Give a reason for the reversal.');
  const date = input.date || today();
  requireDate(date);

  if (tx.direction === 'in') {
    const books = computeBooks(state, { asOn: date });
    if (toPaise(tx.amount) > toPaise(books.totals.currentCash) && !options?.allowNegativeCash) {
      fail('txId', `Reversing ${tx.voucherNo} takes ₹${tx.amount} out of cash, but cash with us is ₹${books.totals.currentCash}.`);
    }
  }

  const draft = {
    date,
    kind: tx.kind,
    direction: tx.direction === 'in' ? 'out' : tx.direction === 'out' ? 'in' : null,
    category: tx.category,
    amount: tx.amount,
    allocations: tx.allocations.map((a) => ({ ...a })),
    groupId: tx.groupId,
    settlementId: tx.settlementId,
    description: `Reversal of ${tx.voucherNo}: ${input.reason}`,
    reason: input.reason,
    reversalOf: tx.id,
    voucherNo: nextVoucherNo(state, 'reversal'),
  };
  const { state: written, record } = writeTransaction(state, draft, actor, {
    module: 'Cash Transactions',
    action: 'Reversed',
    description: `Reversed ${tx.voucherNo} with ${draft.voucherNo}. Reason: ${input.reason}`,
    clock: options?.clock,
  });
  const next = {
    ...written,
    transactions: written.transactions.map((t) => (t.id === tx.id ? { ...t, reversedBy: record.id } : t)),
  };
  return { state: next, record };
}

/* ------------------------------------------------------------------ */
/* Parties and groups                                                  */
/* ------------------------------------------------------------------ */

const OPENING_FIELDS = [
  'openingContributionDue',
  'openingContributionCredit',
  'openingAdvanceReceivable',
  'openingAdvanceReturnCredit',
  'otherApprovedPayable',
];

export function saveParty(state, input, actor, options) {
  const errors = [];
  const name = (input.name || '').trim();
  const code = (input.code || '').trim().toUpperCase();
  if (!name) errors.push({ field: 'name', message: 'Enter the party name.' });
  if (!code) errors.push({ field: 'code', message: 'Enter a party code.' });
  if (code && state.parties.some((p) => p.code.toUpperCase() === code && p.id !== input.id)) {
    errors.push({ field: 'code', message: `Code ${code} is already used by another party.` });
  }
  if (input.mobile && !/^[0-9+\-\s]{6,15}$/.test(input.mobile)) {
    errors.push({ field: 'mobile', message: 'Enter a valid mobile number.' });
  }
  if (input.pan && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(input.pan.trim())) {
    errors.push({ field: 'pan', message: 'PAN should look like ABCDE1234F.' });
  }
  if (input.gstin && !/^[0-9A-Za-z]{15}$/.test(input.gstin.trim())) {
    errors.push({ field: 'gstin', message: 'GSTIN has 15 letters and digits.' });
  }
  if (input.pinCode && !/^[0-9]{6}$/.test(input.pinCode.trim())) {
    errors.push({ field: 'pinCode', message: 'PIN code has 6 digits.' });
  }
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) {
    errors.push({ field: 'email', message: 'Enter a valid email address.' });
  }
  const opening = {};
  for (const field of OPENING_FIELDS) {
    const raw = input[field];
    if (raw === '' || raw == null) {
      opening[field] = 0;
      continue;
    }
    const value = parseAmount(raw);
    if (Number.isNaN(value) || value < 0) errors.push({ field, message: 'Enter an amount of zero or more.' });
    else opening[field] = value;
  }
  if (input.groupId && !state.groups.find((g) => g.id === input.groupId)) {
    errors.push({ field: 'groupId', message: 'Choose a group that exists.' });
  }
  if (errors.length) throw new FinanceError(errors);

  const at = nowIso(options?.clock);
  const previous = input.id ? state.parties.find((p) => p.id === input.id) : null;

  if (previous) {
    const changedOpening = OPENING_FIELDS.filter((f) => toPaise(previous[f] || 0) !== toPaise(opening[f]));
    if (changedOpening.length && !options?.allowOpeningChange) {
      const hasActivity = state.transactions.some((t) => t.allocations.some((a) => a.partyId === previous.id));
      if (hasActivity && !(input.openingChangeReason || '').trim()) {
        fail('openingContributionDue', 'This party has transactions. Give a reason for changing the opening balances.');
      }
    }
  }

  const record = {
    ...(previous || {}),
    id: previous?.id || input.id || newId('pty'),
    code,
    name,
    type: input.type || 'Individual',
    contactPerson: (input.contactPerson || '').trim(),
    mobile: (input.mobile || '').trim(),
    alternateMobile: (input.alternateMobile || '').trim(),
    email: (input.email || '').trim(),
    pan: (input.pan || '').trim().toUpperCase(),
    gstin: (input.gstin || '').trim().toUpperCase(),
    addressLine1: (input.addressLine1 || '').trim(),
    addressLine2: (input.addressLine2 || '').trim(),
    city: (input.city || '').trim(),
    district: (input.district || '').trim(),
    state: (input.state || '').trim(),
    pinCode: (input.pinCode || '').trim(),
    country: (input.country || 'India').trim() || 'India',
    description: (input.description || '').trim(),
    openingNotes: (input.openingNotes || '').trim(),
    groupId: input.groupId || null,
    category: (input.category || '').trim(),
    ...opening,
    effectiveDate: input.effectiveDate || previous?.effectiveDate || today(),
    contributionTerms: (input.contributionTerms || '').trim(),
    advanceLimit: input.advanceLimit === '' || input.advanceLimit == null ? null : parseAmount(input.advanceLimit),
    status: input.status || 'Active',
    legacyReview: input.legacyReview ?? previous?.legacyReview ?? null,
    createdBy: previous?.createdBy || actorName(actor),
    createdAt: previous?.createdAt || at,
    updatedBy: actorName(actor),
    updatedAt: at,
  };

  let next = {
    ...state,
    parties: previous ? state.parties.map((p) => (p.id === record.id ? record : p)) : [...state.parties, record],
  };
  next = audit(
    next,
    actor,
    {
      module: 'Party Management',
      action: previous ? 'Edited' : 'Created',
      recordId: record.code,
      previous: previous ? pickParty(previous) : null,
      next: pickParty(record),
      description: previous ? `Edited party ${record.name} (${record.code}).` : `Created party ${record.name} (${record.code}).`,
      reason: input.openingChangeReason || '',
    },
    options?.clock
  );
  return { state: next, record };
}

function pickParty(p) {
  return {
    code: p.code,
    name: p.name,
    status: p.status,
    groupId: p.groupId,
    openingContributionDue: p.openingContributionDue,
    openingContributionCredit: p.openingContributionCredit,
    openingAdvanceReceivable: p.openingAdvanceReceivable,
    openingAdvanceReturnCredit: p.openingAdvanceReturnCredit,
    otherApprovedPayable: p.otherApprovedPayable,
  };
}

/** Parties with posted history are deactivated, never deleted. */
export function setPartyStatus(state, partyId, status, actor, options) {
  const party = state.parties.find((p) => p.id === partyId);
  if (!party) fail('partyId', 'That party no longer exists.');
  const updated = { ...party, status, updatedBy: actorName(actor), updatedAt: nowIso(options?.clock) };
  let next = { ...state, parties: state.parties.map((p) => (p.id === partyId ? updated : p)) };
  next = audit(next, actor, { module: 'Party Management', action: status === 'Inactive' ? 'Deactivated' : 'Reactivated', recordId: party.code, previous: { status: party.status }, next: { status }, description: `${party.name} is now ${status}.` }, options?.clock);
  return { state: next, record: updated };
}

export function saveGroup(state, input, actor, options) {
  const name = (input.name || '').trim();
  if (!name) fail('name', 'Enter the group name.');
  if (!GROUP_TYPES.some((g) => g.id === input.type)) fail('type', 'Choose the group type.');
  if (state.groups.some((g) => g.name.toLowerCase() === name.toLowerCase() && g.id !== input.id)) {
    fail('name', `A group called ${name} already exists.`);
  }
  const openingDue = input.openingDue === '' || input.openingDue == null ? 0 : parseAmount(input.openingDue);
  if (Number.isNaN(openingDue) || openingDue < 0) fail('openingDue', 'Enter an amount of zero or more.');
  const previous = input.id ? state.groups.find((g) => g.id === input.id) : null;
  const record = {
    ...(previous || {}),
    id: previous?.id || newId('grp'),
    name,
    type: input.type,
    openingDue: input.type === 'financial' ? openingDue : 0,
    notes: (input.notes || '').trim(),
    createdBy: previous?.createdBy || actorName(actor),
    createdAt: previous?.createdAt || nowIso(options?.clock),
  };
  let parties = state.parties;
  if (Array.isArray(input.memberIds)) {
    const members = new Set(input.memberIds);
    parties = state.parties.map((p) => {
      if (members.has(p.id)) return { ...p, groupId: record.id };
      if (p.groupId === record.id) return { ...p, groupId: null };
      return p;
    });
  }
  let next = {
    ...state,
    parties,
    groups: previous ? state.groups.map((g) => (g.id === record.id ? record : g)) : [...state.groups, record],
  };
  next = audit(next, actor, { module: 'Party Management', action: previous ? 'Edited group' : 'Created group', recordId: record.name, previous: previous ? { name: previous.name, type: previous.type } : null, next: { name: record.name, type: record.type, members: input.memberIds?.length }, description: `${previous ? 'Edited' : 'Created'} ${record.type} group ${record.name}.` }, options?.clock);
  return { state: next, record };
}

/* ------------------------------------------------------------------ */
/* Settlements                                                         */
/* ------------------------------------------------------------------ */

/**
 * Prepares a settlement for a party. Preparing one changes no cash and no
 * balance: it records the position and what has been agreed.
 */
export function createSettlement(state, input, actor, options) {
  const party = findParty(state, input.partyId);
  const date = requireDate(input.date);
  const open = (state.settlements || []).find((s) => s.partyId === party.id && OPEN_SETTLEMENT_STATUSES.includes(s.status));
  if (open) fail('partyId', `${party.name} already has an open settlement (${open.number}).`);
  const books = computeBooks(state);
  const position = calculateSettlement(books, party.id);
  const record = {
    id: newId('stl'),
    number: nextVoucherNo(state, 'settlement'),
    partyId: party.id,
    date,
    status: input.submit ? 'Pending Approval' : 'Draft',
    position,
    agreedCollect: position.amountToCollect,
    agreedPay: position.amountToPay,
    periodFrom: input.periodFrom || '',
    periodTo: input.periodTo || '',
    approvedAdjustment: 0,
    notes: (input.notes || '').trim(),
    preparedBy: actorName(actor),
    preparedAt: nowIso(options?.clock),
    approvedBy: '',
    approvedAt: '',
    history: [{ at: nowIso(options?.clock), user: actorName(actor), status: input.submit ? 'Pending Approval' : 'Draft', note: 'Prepared' }],
  };
  let next = { ...state, settlements: [...(state.settlements || []), record] };
  next = audit(next, actor, { module: 'Settlement', action: 'Prepared', recordId: record.number, next: { status: record.status, collect: position.amountToCollect, pay: position.amountToPay }, description: `Prepared settlement ${record.number} for ${party.name}: collect ₹${position.amountToCollect}, pay ₹${position.amountToPay}. No cash moved.` }, options?.clock);
  return { state: next, record };
}

const SETTLEMENT_TRANSITIONS = {
  Draft: ['Pending Approval', 'Cancelled'],
  'Pending Approval': ['Approved', 'Rejected', 'Draft'],
  Approved: ['Partially Settled', 'Settled', 'Cancelled'],
  'Partially Settled': ['Settled', 'Cancelled'],
  Settled: [],
  Rejected: ['Draft'],
  Cancelled: [],
};

export function updateSettlementStatus(state, input, actor, options) {
  const s = (state.settlements || []).find((x) => x.id === input.settlementId);
  if (!s) fail('settlementId', 'That settlement no longer exists.');
  if (!SETTLEMENT_STATUSES.includes(input.status)) fail('status', 'Unknown status.');
  if (!SETTLEMENT_TRANSITIONS[s.status].includes(input.status)) {
    fail('status', `A ${s.status} settlement cannot move to ${input.status}.`);
  }
  if (['Rejected', 'Cancelled'].includes(input.status) && !(input.reason || '').trim()) fail('reason', 'Give a reason.');
  const at = nowIso(options?.clock);
  const updated = {
    ...s,
    status: input.status,
    approvedBy: input.status === 'Approved' ? actorName(actor) : s.approvedBy,
    approvedAt: input.status === 'Approved' ? at : s.approvedAt,
    history: [...s.history, { at, user: actorName(actor), status: input.status, note: input.reason || '' }],
  };
  let next = { ...state, settlements: state.settlements.map((x) => (x.id === s.id ? updated : x)) };
  next = audit(next, actor, { module: 'Settlement', action: input.status, recordId: s.number, previous: { status: s.status }, next: { status: input.status }, description: `Settlement ${s.number} moved from ${s.status} to ${input.status}.`, reason: input.reason || '' }, options?.clock);
  return { state: next, record: updated };
}

function settlementAfterCash(state, settlement, actor, clock) {
  const books = computeBooks(state);
  const position = calculateSettlement(books, settlement.partyId);
  const status = position.isSettled ? 'Settled' : 'Partially Settled';
  if (status === settlement.status) return state;
  const at = nowIso(clock);
  const updated = { ...settlement, status, history: [...settlement.history, { at, user: actorName(actor), status, note: 'Updated after cash posting' }] };
  return { ...state, settlements: state.settlements.map((x) => (x.id === settlement.id ? updated : x)) };
}

function approvedSettlement(state, id) {
  const s = (state.settlements || []).find((x) => x.id === id);
  if (!s) fail('settlementId', 'That settlement no longer exists.');
  if (!['Approved', 'Partially Settled'].includes(s.status)) fail('settlementId', `Settlement ${s.number} must be approved before cash is posted.`);
  return s;
}

/** Cash collected under a settlement: a normal posted receipt linked to it. */
export function postSettlementCollection(state, input, actor, options) {
  const s = approvedSettlement(state, input.settlementId);
  const ledger = input.ledger === 'advance' ? 'advance_return' : 'contribution';
  const { state: written, record } = createCashReceipt(
    state,
    { ...input, partyId: s.partyId, category: ledger, settlementId: s.id, description: input.description || `Settlement ${s.number} collection` },
    actor,
    { module: 'Settlement', action: 'Collection posted', ...options }
  );
  return { state: settlementAfterCash(written, s, actor, options?.clock), record };
}

/** Cash paid under a settlement against one credit type. */
export function postSettlementPayment(state, input, actor, options) {
  const s = approvedSettlement(state, input.settlementId);
  const { state: written, record } = createCashPayment(
    state,
    { ...input, partyId: s.partyId, category: 'settlement', creditType: input.creditType || 'excess_contribution', settlementId: s.id, description: input.description || `Settlement ${s.number} payment` },
    actor,
    { module: 'Settlement', action: 'Payment posted', ...options }
  );
  return { state: settlementAfterCash(written, s, actor, options?.clock), record };
}

/* ------------------------------------------------------------------ */
/* Cash verification and day closing                                   */
/* ------------------------------------------------------------------ */

export function denominationTotal(counts) {
  return Object.entries(counts || {}).reduce((total, [note, qty]) => add(total, Number(note) * (Number(qty) || 0)), 0);
}

/**
 * Records a physical count. A difference is recorded and flagged; it never
 * changes the cash balance. Correcting it needs a separate, approved
 * adjustment.
 */
export function recordCashVerification(state, input, actor, options) {
  const date = requireDate(input.date);
  const counts = {};
  for (const [note, qty] of Object.entries(input.counts || {})) {
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 0) fail(`counts.${note}`, 'Enter a whole number of notes or coins.');
    counts[note] = n;
  }
  const counted = denominationTotal(counts);
  const books = computeBooks(state, { asOn: date });
  const expected = books.totals.currentCash;
  const difference = sub(counted, expected);
  if (toPaise(difference) !== 0 && !(input.reason || '').trim()) {
    fail('reason', `Counted cash differs from the books by ₹${difference}. Explain the difference.`);
  }
  const record = {
    id: newId('ver'),
    date,
    counts,
    counted,
    expected,
    difference,
    status: toPaise(difference) === 0 ? 'Matched' : 'Difference recorded',
    reason: (input.reason || '').trim(),
    verifiedBy: actorName(actor),
    verifiedAt: nowIso(options?.clock),
    adjustmentStatus: toPaise(difference) === 0 ? null : 'Not requested',
  };
  let next = { ...state, verifications: [...(state.verifications || []), record] };
  next = audit(next, actor, { module: 'Cash Management', action: 'Cash verified', recordId: date, next: { counted, expected, difference }, description: `Counted ₹${counted} against book cash ₹${expected} on ${date}. Difference ₹${difference}.`, reason: record.reason }, options?.clock);
  return { state: next, record };
}

/**
 * Admin-approved correction of a verification difference. This is the only
 * way a counted difference reaches the cash book, and it is a normal posted
 * record, so it can itself be reversed.
 */
export function approveCashAdjustment(state, input, actor, options) {
  const v = (state.verifications || []).find((x) => x.id === input.verificationId);
  if (!v) fail('verificationId', 'That verification no longer exists.');
  if (toPaise(v.difference) === 0) fail('verificationId', 'There is no difference to adjust.');
  if (v.adjustmentStatus === 'Approved') fail('verificationId', 'This difference has already been adjusted.');
  if (!(input.reason || '').trim()) fail('reason', 'Give the reason for the adjustment.');
  const amount = Math.abs(v.difference);
  const direction = v.difference > 0 ? 'in' : 'out';
  const { state: written, record } = writeTransaction(
    state,
    {
      date: v.date,
      kind: direction === 'in' ? TX_KIND.CASH_IN : TX_KIND.CASH_OUT,
      direction,
      category: direction === 'in' ? 'other' : 'expense',
      expenseCategory: 'Cash difference',
      payeeName: 'Cash count adjustment',
      amount,
      allocations: [],
      description: `Cash count adjustment for ${v.date}: ${input.reason}`,
      reason: input.reason,
      voucherNo: nextVoucherNo(state, 'adjustment'),
    },
    actor,
    { module: 'Cash Management', action: 'Adjustment approved', clock: options?.clock }
  );
  const next = {
    ...written,
    verifications: written.verifications.map((x) => (x.id === v.id ? { ...x, adjustmentStatus: 'Approved', adjustmentTxId: record.id, approvedBy: actorName(actor) } : x)),
  };
  return { state: next, record };
}

export function closeCashDay(state, input, actor, options) {
  const date = requireDate(input.date);
  if (closedDay(state, date)) fail('date', `${date} is already closed.`);
  const drafts = state.transactions.filter((t) => t.date === date && t.status === TX_STATUS.DRAFT && t.direction);
  if (drafts.length && !input.ignoreDrafts) fail('date', `${drafts.length} draft cash record(s) on ${date} are not posted yet.`);
  const books = computeBooks(state, { asOn: date });
  const day = books.cashBook.filter((e) => e.tx.date === date);
  const verification = [...(state.verifications || [])].reverse().find((v) => v.date === date);
  const record = {
    id: newId('day'),
    date,
    opening: sub(add(books.totals.currentCash, sum(day, (e) => e.cashOut)), sum(day, (e) => e.cashIn)),
    received: sum(day, (e) => e.cashIn),
    paid: sum(day, (e) => e.cashOut),
    closing: books.totals.currentCash,
    counted: verification ? verification.counted : null,
    difference: verification ? verification.difference : null,
    status: 'Closed',
    notes: (input.notes || '').trim(),
    closedBy: actorName(actor),
    closedAt: nowIso(options?.clock),
  };
  let next = { ...state, dayClosings: [...(state.dayClosings || []).filter((d) => d.date !== date), record] };
  next = audit(next, actor, { module: 'Cash Management', action: 'Day closed', recordId: date, next: { closing: record.closing, counted: record.counted }, description: `Closed cash day ${date} at ₹${record.closing}.` }, options?.clock);
  return { state: next, record };
}

export function reopenCashDay(state, input, actor, options) {
  const day = closedDay(state, input.date);
  if (!day) fail('date', `${input.date} is not closed.`);
  if (!(input.reason || '').trim()) fail('reason', 'Give a reason for reopening the day.');
  const updated = { ...day, status: 'Reopened', reopenedBy: actorName(actor), reopenedAt: nowIso(options?.clock), reopenReason: input.reason };
  let next = { ...state, dayClosings: state.dayClosings.map((d) => (d.id === day.id ? updated : d)) };
  next = audit(next, actor, { module: 'Cash Management', action: 'Day reopened', recordId: input.date, description: `Reopened cash day ${input.date}.`, reason: input.reason }, options?.clock);
  return { state: next, record: updated };
}

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

export function setOpeningCash(state, input, actor, options) {
  const amount = requireAmount(input.amount, 'amount', { allowZero: true });
  const posted = state.transactions.some((t) => t.status === TX_STATUS.POSTED && t.direction);
  if (posted && !(input.reason || '').trim()) fail('reason', 'Cash records already exist. Give a reason for changing the opening cash.');
  const previous = state.config.openingCash;
  let next = { ...state, config: { ...state.config, openingCash: amount, openingCashDate: input.date || state.config.openingCashDate } };
  next = audit(next, actor, { module: 'Settings', action: 'Opening cash set', recordId: 'Company Cash in Hand', previous: { openingCash: previous }, next: { openingCash: amount }, description: `Opening cash changed from ₹${previous} to ₹${amount}.`, reason: input.reason || '' }, options?.clock);
  return { state: next, record: next.config };
}

export function setVoucherPrefixes(state, prefixes, actor, options) {
  const clean = {};
  for (const [key, value] of Object.entries(prefixes || {})) {
    const v = String(value || '').trim().toUpperCase();
    if (!/^[A-Z]{1,6}$/.test(v)) fail(`prefixes.${key}`, 'Use 1–6 letters.');
    clean[key] = v;
  }
  const values = Object.values({ ...state.config.prefixes, ...clean });
  if (new Set(values).size !== values.length) fail('prefixes', 'Each voucher type needs its own prefix.');
  const previous = state.config.prefixes;
  let next = { ...state, config: { ...state.config, prefixes: { ...state.config.prefixes, ...clean } } };
  next = audit(next, actor, { module: 'Settings', action: 'Voucher prefixes changed', recordId: 'Voucher numbering', previous, next: next.config.prefixes, description: 'Changed voucher number prefixes.' }, options?.clock);
  return { state: next, record: next.config };
}

/** Clears financial records but keeps the audit trail, with a record of the reset. */
export function resetFinancialData(state, actor, options) {
  const counts = {
    parties: state.parties.length,
    groups: state.groups.length,
    transactions: state.transactions.length,
    settlements: (state.settlements || []).length,
  };
  const base = emptyState();
  let next = { ...base, config: { ...base.config, prefixes: state.config.prefixes }, audit: state.audit || [] };
  next = audit(next, actor, { module: 'Administration', action: 'All financial data deleted', recordId: 'Books', previous: counts, description: `Deleted ${counts.parties} parties, ${counts.groups} groups, ${counts.transactions} transactions and ${counts.settlements} settlements.`, reason: options?.reason || '' }, options?.clock);
  return { state: next, record: counts };
}

/** Group-level allocation helper for forms: the pending pool per group. */
export function pendingGroupReceipts(state) {
  return state.transactions.filter(
    (t) => t.status === TX_STATUS.POSTED && !t.reversedBy && !t.reversalOf && t.kind === TX_KIND.CASH_IN && t.category === 'contribution' && toPaise(unallocatedOf(t)) > 0
  );
}
