/**
 * Spreadsheet import for the cash books. Pure functions: map columns,
 * validate every row against the current books, flag duplicates, then post
 * the valid rows through the same service functions as the forms.
 *
 * Duplicate protection:
 * - Each imported transaction carries an importKey (target + voucher, or a
 *   content fingerprint when the sheet has no voucher column). The service
 *   refuses an importKey it has already seen, so re-importing the same file
 *   never posts anything twice.
 * - Party codes must be unique, within the file and against the books.
 * - Opening balances are only written for a party whose opening balances
 *   are all zero and which has no activity; otherwise the row is rejected
 *   and the user is told to change them in the party form with a reason.
 */
import * as svc from './service.js';
import { parseAmount, toPaise } from './money.js';
import { PARTY_TYPES } from './constants.js';

const F = (key, label, opts = {}) => ({ key, label, required: false, aliases: [], ...opts });

export const IMPORT_TARGETS = [
  {
    id: 'parties',
    label: 'Parties',
    fields: [
      F('code', 'Party code', { required: true, aliases: ['code', 'party code', 'partycode'] }),
      F('name', 'Party name', { required: true, aliases: ['name', 'party name', 'party'] }),
      F('type', 'Party type', { aliases: ['type', 'party type'] }),
      F('contactPerson', 'Contact person', { aliases: ['contact', 'contact person'] }),
      F('mobile', 'Mobile', { aliases: ['mobile', 'phone', 'mobile number'] }),
      F('email', 'Email', { aliases: ['email', 'email address'] }),
      F('addressLine1', 'Address', { aliases: ['address', 'address line 1'] }),
      F('city', 'City', { aliases: ['city'] }),
      F('state', 'State', { aliases: ['state'] }),
      F('pinCode', 'PIN code', { aliases: ['pin', 'pin code', 'pincode'] }),
      F('pan', 'PAN', { aliases: ['pan'] }),
      F('gstin', 'GSTIN', { aliases: ['gstin', 'gst'] }),
      F('group', 'Group name', { aliases: ['group', 'group name'] }),
      F('effectiveDate', 'Effective date', { aliases: ['effective date', 'date'] }),
    ],
  },
  {
    id: 'openings',
    label: 'Opening balances',
    fields: [
      F('code', 'Party code', { required: true, aliases: ['code', 'party code'] }),
      F('openingContributionDue', 'Opening contribution due', { aliases: ['opening contribution due', 'contribution due', 'opening due'] }),
      F('openingContributionCredit', 'Opening contribution credit', { aliases: ['opening contribution credit', 'contribution credit'] }),
      F('openingAdvanceReceivable', 'Opening advance receivable', { aliases: ['opening advance receivable', 'opening advance', 'advance receivable'] }),
      F('openingAdvanceReturnCredit', 'Opening advance return credit', { aliases: ['opening advance return credit', 'advance return credit'] }),
      F('effectiveDate', 'Effective date', { aliases: ['effective date', 'date'] }),
      F('openingNotes', 'Notes', { aliases: ['notes', 'remarks'] }),
    ],
  },
  txTarget('dues', 'Contribution dues', 'Description', true),
  txTarget('receipts', 'Cash receipts', 'Category'),
  txTarget('payments', 'Cash payments', 'Category'),
  txTarget('advances', 'Advances', 'Purpose'),
  txTarget('returns', 'Advance returns', 'Description'),
];

function txTarget(id, label, extraLabel, descriptionRequired = false) {
  const fields = [
    F('voucherNo', 'Voucher number', { aliases: ['voucher', 'voucher no', 'voucher number', 'ref', 'reference no'] }),
    F('date', 'Date', { required: true, aliases: ['date', 'txn date', 'transaction date'] }),
    F('code', 'Party code', { required: id !== 'payments' && id !== 'receipts', aliases: ['code', 'party code'] }),
    F('amount', 'Amount', { required: true, aliases: ['amount', 'amount (₹)', 'rs', 'value'] }),
    F('description', 'Description', { required: descriptionRequired, aliases: ['description', 'narration', 'particulars'] }),
    F('remarks', 'Remarks', { aliases: ['remarks', 'notes'] }),
  ];
  if (id === 'receipts' || id === 'payments') fields.push(F('category', extraLabel, { aliases: ['category', 'type'] }));
  if (id === 'payments') fields.push(F('payeeName', 'Paid to (if no party)', { aliases: ['payee', 'paid to'] }));
  if (id === 'advances') {
    fields.push(F('purpose', 'Purpose', { aliases: ['purpose'] }));
    fields.push(F('expectedReturnDate', 'Expected return date', { aliases: ['expected return', 'expected return date', 'return date'] }));
  }
  return { id, label, fields, transactional: true };
}

const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');

/** Best-guess mapping of sheet headers to target fields. */
export function autoMap(target, headers) {
  const mapping = {};
  for (const field of target.fields) {
    const hit = headers.find((h) => [field.label, field.key, ...field.aliases].map(norm).includes(norm(h)));
    if (hit) mapping[field.key] = hit;
  }
  return mapping;
}

/** Accepts YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, and Excel serial numbers. */
export function parseDate(value) {
  const v = String(value ?? '').trim();
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const m = v.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (/^\d{5}$/.test(v)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

const RECEIPT_MAP = { contribution: 'contribution', 'advance return': 'advance_return', advance_return: 'advance_return', other: 'other', '': 'contribution' };
const PAYMENT_MAP = { expense: 'expense', other: 'other', '': 'expense' };

function fingerprint(targetId, v) {
  return `${targetId}|${v.date}|${(v.code || '').toUpperCase()}|${toPaise(v.amount)}|${norm(v.description)}`;
}

/**
 * Validates mapped rows. Returns { valid, invalid, duplicates }, each row
 * { rowNo, values, input?, errors[] }.
 */
export function validateImport(state, targetId, rows, mapping) {
  const target = IMPORT_TARGETS.find((t) => t.id === targetId);
  const valid = [];
  const invalid = [];
  const duplicates = [];
  const byCode = new Map(state.parties.map((p) => [p.code.toUpperCase(), p]));
  const groupsByName = new Map(state.groups.map((g) => [norm(g.name), g]));
  const seenInFile = new Set();
  const importedKeys = new Set(state.transactions.map((t) => t.importKey).filter(Boolean));
  const vouchers = new Set(state.transactions.map((t) => t.voucherNo));

  rows.forEach((raw, i) => {
    const rowNo = i + 2; // header is row 1
    const v = {};
    for (const field of target.fields) v[field.key] = mapping[field.key] ? String(raw[mapping[field.key]] ?? '').trim() : '';
    const errors = [];
    for (const field of target.fields) if (field.required && !v[field.key]) errors.push(`${field.label} is missing`);
    if (Object.values(v).every((x) => !x)) return; // blank line

    if (targetId === 'parties') {
      const code = v.code.toUpperCase();
      if (code && byCode.has(code)) return duplicates.push({ rowNo, values: v, errors: [`Party code ${code} already exists`] });
      if (code && seenInFile.has(code)) return duplicates.push({ rowNo, values: v, errors: [`Party code ${code} appears twice in the file`] });
      seenInFile.add(code);
      const type = PARTY_TYPES.find((t) => norm(t) === norm(v.type)) || (v.type ? null : 'Individual');
      if (!type) errors.push(`Party type must be one of ${PARTY_TYPES.join(', ')}`);
      const group = v.group ? groupsByName.get(norm(v.group)) : null;
      if (v.group && !group) errors.push(`Group "${v.group}" does not exist — create it first`);
      const effectiveDate = v.effectiveDate ? parseDate(v.effectiveDate) : '';
      if (effectiveDate === null) errors.push('Effective date is not a date');
      const input = { ...v, code, type, groupId: group?.id || '', effectiveDate: effectiveDate || '', status: 'Active' };
      delete input.group;
      return (errors.length ? invalid : valid).push({ rowNo, values: v, input, errors });
    }

    if (targetId === 'openings') {
      const party = byCode.get(v.code.toUpperCase());
      if (!party) return invalid.push({ rowNo, values: v, errors: [`No party with code ${v.code}`] });
      if (seenInFile.has(party.id)) return duplicates.push({ rowNo, values: v, errors: [`${party.code} appears twice in the file`] });
      seenInFile.add(party.id);
      const amounts = {};
      for (const key of ['openingContributionDue', 'openingContributionCredit', 'openingAdvanceReceivable', 'openingAdvanceReturnCredit']) {
        const a = v[key] === '' ? 0 : parseAmount(v[key]);
        if (Number.isNaN(a) || a < 0) errors.push(`${target.fields.find((f) => f.key === key).label} is not a valid amount`);
        amounts[key] = a;
      }
      const existing = ['openingContributionDue', 'openingContributionCredit', 'openingAdvanceReceivable', 'openingAdvanceReturnCredit'].some((k) => toPaise(party[k] || 0) !== 0);
      const hasActivity = state.transactions.some((t) => t.allocations?.some((a) => a.partyId === party.id));
      if (existing || hasActivity) {
        return duplicates.push({ rowNo, values: v, errors: [`${party.code} already has opening balances or transactions. Opening balances are never overwritten by import — change them in the party form with a reason.`] });
      }
      const effectiveDate = v.effectiveDate ? parseDate(v.effectiveDate) : party.effectiveDate;
      if (effectiveDate === null) errors.push('Effective date is not a date');
      return (errors.length ? invalid : valid).push({ rowNo, values: v, input: { ...party, ...amounts, effectiveDate: effectiveDate || party.effectiveDate, openingNotes: v.openingNotes || party.openingNotes }, errors });
    }

    // Transactions
    const date = parseDate(v.date);
    if (date === null) errors.push('Date is not a date');
    const amount = parseAmount(v.amount);
    if (Number.isNaN(amount) || amount <= 0) errors.push('Amount must be more than zero');
    const party = v.code ? byCode.get(v.code.toUpperCase()) : null;
    if (v.code && !party) errors.push(`No party with code ${v.code}`);
    if (party && party.status === 'Inactive') errors.push(`${party.code} is inactive`);
    let category = '';
    if (targetId === 'receipts') {
      category = RECEIPT_MAP[norm(v.category).replace(/_/g, ' ')] ?? RECEIPT_MAP[norm(v.category)];
      if (!category) errors.push('Category must be Contribution, Advance return or Other');
      if (category !== 'other' && !party) errors.push('A contribution or advance-return receipt needs a party code');
    }
    if (targetId === 'payments') {
      category = PAYMENT_MAP[norm(v.category)];
      if (!category) errors.push('Category must be Expense or Other (use the Advances import for advances)');
      if (!party && !v.payeeName) errors.push('Give a party code or who the cash was paid to');
    }
    let expectedReturnDate = '';
    if (targetId === 'advances' && v.expectedReturnDate) {
      expectedReturnDate = parseDate(v.expectedReturnDate);
      if (expectedReturnDate === null) errors.push('Expected return date is not a date');
    }
    const key = v.voucherNo ? `${targetId}|${v.voucherNo.toUpperCase()}` : fingerprint(targetId, { ...v, date, amount });
    if (importedKeys.has(key)) return duplicates.push({ rowNo, values: v, errors: ['Already imported earlier — it will not be posted again'] });
    if (seenInFile.has(key)) return duplicates.push({ rowNo, values: v, errors: ['Same record appears twice in the file'] });
    if (v.voucherNo && vouchers.has(v.voucherNo)) return duplicates.push({ rowNo, values: v, errors: [`Voucher ${v.voucherNo} is already used in the books`] });
    seenInFile.add(key);
    const input = {
      date,
      amount,
      partyId: party?.id || '',
      description: v.description,
      remarks: v.remarks,
      voucherNo: v.voucherNo || undefined,
      importKey: key,
      source: 'import',
    };
    if (targetId === 'receipts') input.category = category;
    if (targetId === 'payments') Object.assign(input, { category, payeeName: v.payeeName, expenseCategory: v.description ? undefined : 'Imported payment' });
    if (targetId === 'advances') Object.assign(input, { purpose: v.purpose, expectedReturnDate });
    if (targetId === 'dues') Object.assign(input, { allocations: party ? [{ partyId: party.id, amount }] : [] });
    (errors.length ? invalid : valid).push({ rowNo, values: v, input, errors });
  });
  return { valid, invalid, duplicates };
}

const OPS = {
  parties: (s, input, actor) => svc.saveParty(s, input, actor, { action: 'Imported' }),
  openings: (s, input, actor) => svc.saveParty(s, input, actor, { action: 'Opening balances imported' }),
  dues: svc.createContributionDue,
  receipts: svc.createCashReceipt,
  payments: svc.createCashPayment,
  advances: svc.createAdvance,
  returns: svc.createAdvanceReturn,
};

/**
 * Posts valid rows in date order. A row that the service refuses (for
 * example a payment that would take cash negative, or a closed day) is
 * reported and skipped; nothing else is changed by it.
 */
export function applyImport(state, targetId, validRows, actor) {
  const ordered = OPS[targetId] && IMPORT_TARGETS.find((t) => t.id === targetId).transactional ? [...validRows].sort((a, b) => (a.input.date < b.input.date ? -1 : a.input.date > b.input.date ? 1 : a.rowNo - b.rowNo)) : validRows;
  let next = state;
  const posted = [];
  const failed = [];
  for (const row of ordered) {
    try {
      const r = OPS[targetId](next, row.input, actor, { action: 'Imported' });
      next = r.state;
      posted.push({ rowNo: row.rowNo, id: r.record.id, label: r.record.voucherNo || r.record.code });
    } catch (error) {
      failed.push({ rowNo: row.rowNo, errors: error.errors ? error.errors.map((e) => e.message) : [error.message] });
    }
  }
  return { state: next, posted, failed };
}

/** Header row for a blank template. */
export function templateHeaders(targetId) {
  return IMPORT_TARGETS.find((t) => t.id === targetId).fields.map((f) => f.label);
}
