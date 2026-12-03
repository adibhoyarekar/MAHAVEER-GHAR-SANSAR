const PARTIES_STORAGE_KEY = 'ledgerflow_parties_v1';
const TRANSACTIONS_STORAGE_KEY = 'ledgerflow_party_txns_v1';
const VOUCHERS_STORAGE_KEY = 'ledgerflow_vouchers_v1';

export const VOUCHER_TYPES = [
  { id: 'Receipt', prefix: 'RCPT', partyEffect: 'credit' },
  { id: 'Payment', prefix: 'PAY', partyEffect: 'debit' },
  { id: 'Sales', prefix: 'SINV', partyEffect: 'debit' },
  { id: 'Purchase', prefix: 'PINV', partyEffect: 'credit' },
  { id: 'Contra', prefix: 'CNTR', partyEffect: 'credit' },
  { id: 'Journal', prefix: 'JRNL', partyEffect: 'debit' },
];

export const PAYMENT_MODES = ['Cash', 'UPI', 'NEFT', 'RTGS', 'IMPS', 'Cheque'];

export const LEDGER_ACCOUNTS = [
  'Cash on hand',
  'HDFC Current · ••1284',
  'ICICI Current · ••4401',
  'SBI Current · ••7720',
];

export const PARTY_TYPES = ['Customer', 'Supplier', 'Other'];
export const BALANCE_NATURES = [
  { value: 'Dr', label: 'Dr — Receivable' },
  { value: 'Cr', label: 'Cr — Payable' },
];
export const PARTY_STATUSES = ['Active', 'Inactive'];

export const DEFAULT_PARTIES = [
  {
    id: 'pty-1',
    partyCode: 'PTY-0001',
    name: 'Aarav Enterprises',
    partyType: 'Customer',
    mobile: '+91 98204 11420',
    email: 'accounts@aaraventerprises.in',
    pan: 'AABCA4521K',
    gstin: '27AABCA4521K1Z5',
    address: '402, Trade Centre, Andheri East',
    city: 'Mumbai',
    state: 'Maharashtra',
    pin: '400069',
    notes: 'Primary wholesale distributor',
    openingAmount: '120000',
    balanceNature: 'Dr',
    effectiveDate: '2026-04-01',
    currentAmount: 245000,
    currentNature: 'Dr',
    status: 'Active',
  },
  {
    id: 'pty-2',
    partyCode: 'PTY-0002',
    name: 'Mehta Hardware & Co.',
    partyType: 'Customer',
    mobile: '+91 98112 55410',
    email: 'billing@mehtahardware.in',
    pan: 'AAEFM8120R',
    gstin: '07AAEFM8120R1Z2',
    address: '18, Chawri Bazar',
    city: 'New Delhi',
    state: 'Delhi',
    pin: '110006',
    notes: '',
    openingAmount: '85000',
    balanceNature: 'Dr',
    effectiveDate: '2026-04-01',
    currentAmount: 194500,
    currentNature: 'Dr',
    status: 'Active',
  },
  {
    id: 'pty-3',
    partyCode: 'PTY-0003',
    name: 'Kiran Home Appliances',
    partyType: 'Customer',
    mobile: '+91 99240 33122',
    email: 'kiran.appliances@gmail.com',
    pan: '',
    gstin: '24AAACK7731P1Z9',
    address: 'Plot 12, GIDC Estate',
    city: 'Surat',
    state: 'Gujarat',
    pin: '395003',
    notes: '',
    openingAmount: '80000',
    balanceNature: 'Dr',
    effectiveDate: '2026-04-01',
    currentAmount: 162000,
    currentNature: 'Dr',
    status: 'Active',
  },
  {
    id: 'pty-4',
    partyCode: 'PTY-0004',
    name: 'Shree Packaging',
    partyType: 'Supplier',
    mobile: '+91 98791 27844',
    email: 'dispatch@shreepackaging.co.in',
    pan: 'AABCS9012M',
    gstin: '27AABCS9012M1Z8',
    address: 'Unit 7, Bhosari MIDC',
    city: 'Pune',
    state: 'Maharashtra',
    pin: '411026',
    notes: 'Corrugated box supplier',
    openingAmount: '110000',
    balanceNature: 'Cr',
    effectiveDate: '2026-04-01',
    currentAmount: 148000,
    currentNature: 'Cr',
    status: 'Active',
  },
  {
    id: 'pty-5',
    partyCode: 'PTY-0005',
    name: 'Rohan Services',
    partyType: 'Other',
    mobile: '+91 90290 84120',
    email: '',
    pan: '',
    gstin: '',
    address: '',
    city: 'Thane',
    state: 'Maharashtra',
    pin: '',
    notes: 'Transport & logistics vendor',
    openingAmount: '',
    balanceNature: 'Dr',
    effectiveDate: '2026-04-01',
    currentAmount: 0,
    currentNature: 'Dr',
    status: 'Inactive',
  },
];

export function loadParties() {
  try {
    const raw = localStorage.getItem(PARTIES_STORAGE_KEY);
    if (!raw) return DEFAULT_PARTIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_PARTIES;
  } catch {
    return DEFAULT_PARTIES;
  }
}

export function saveParties(parties) {
  try {
    localStorage.setItem(PARTIES_STORAGE_KEY, JSON.stringify(parties));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Generates the next sequential party code like PTY-0006.
 */
export function generateNextPartyCode(parties) {
  let maxNum = 0;
  for (const party of parties) {
    const match = /^PTY-(\d+)$/i.exec(party.partyCode || '');
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  }
  return `PTY-${String(maxNum + 1).padStart(4, '0')}`;
}

/**
 * Formats a numeric value using Indian Rupee grouping (e.g. ₹ 1,20,000).
 */
export function formatInr(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num === 0) return '₹ 0';
  return `₹ ${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/**
 * Formats a balance with Dr/Cr badge text or Nil if zero/empty.
 */
export function formatBalanceLabel(amount, nature) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return 'Nil';
  return `${nature || 'Dr'} ${formatInr(num)}`;
}

/**
 * Formats a signed numeric balance where + is Dr and - is Cr.
 */
export function formatSignedBalance(signedValue) {
  if (!Number.isFinite(signedValue) || Math.abs(signedValue) < 0.005) {
    return 'Nil';
  }
  const abs = Math.abs(signedValue);
  return signedValue > 0 ? `${formatInr(abs)} Dr` : `${formatInr(abs)} Cr`;
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export const DEFAULT_TRANSACTIONS = {
  'pty-1': [
    {
      id: 'tx-101',
      date: '2026-04-05',
      description: 'Invoice SINV-0042 · Wholesale supply',
      debit: 150000,
      credit: 0,
    },
    {
      id: 'tx-102',
      date: '2026-04-18',
      description: 'NEFT receipt · RCPT-0028',
      debit: 0,
      credit: 100000,
    },
    {
      id: 'tx-103',
      date: '2026-05-12',
      description: 'Invoice SINV-0074 · Bulk order',
      debit: 175000,
      credit: 0,
    },
    {
      id: 'tx-104',
      date: '2026-05-25',
      description: 'Bank receipt · RCPT-0062',
      debit: 0,
      credit: 100000,
    },
    {
      id: 'tx-105',
      date: '2026-06-08',
      description: 'Invoice SINV-0109 · Quarterly dispatch',
      debit: 250000,
      credit: 0,
    },
    {
      id: 'tx-106',
      date: '2026-06-21',
      description: 'RTGS receipt · RCPT-0094',
      debit: 0,
      credit: 250000,
    },
  ],
  'pty-2': [
    {
      id: 'tx-201',
      date: '2026-04-09',
      description: 'Invoice SINV-0048 · Hardware batch',
      debit: 149500,
      credit: 0,
    },
    {
      id: 'tx-202',
      date: '2026-04-26',
      description: 'RTGS receipt · RCPT-0035',
      debit: 0,
      credit: 40000,
    },
  ],
  'pty-3': [
    {
      id: 'tx-301',
      date: '2026-04-14',
      description: 'Invoice SINV-0053 · Appliances order',
      debit: 132000,
      credit: 0,
    },
    {
      id: 'tx-302',
      date: '2026-05-03',
      description: 'NEFT receipt · RCPT-0041',
      debit: 0,
      credit: 50000,
    },
  ],
  'pty-4': [
    {
      id: 'tx-401',
      date: '2026-04-10',
      description: 'Purchase Bill PINV-0114 · Packaging cartons',
      debit: 0,
      credit: 98000,
    },
    {
      id: 'tx-402',
      date: '2026-05-02',
      description: 'Bank payment · PAY-0039',
      debit: 60000,
      credit: 0,
    },
  ],
};

export function loadAllTransactions() {
  try {
    const raw = localStorage.getItem(TRANSACTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_TRANSACTIONS;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : DEFAULT_TRANSACTIONS;
  } catch {
    return DEFAULT_TRANSACTIONS;
  }
}

export function saveAllTransactions(txMap) {
  try {
    localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(txMap));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Computes full chronological statement rows (with running balance),
 * plus opening, total debit, total credit, and closing balances.
 */
export function buildPartyStatement(party, transactions = [], filters = {}) {
  const openingNum = Number(party?.openingAmount) || 0;
  const openingNature = party?.balanceNature === 'Cr' ? 'Cr' : 'Dr';
  const openingSigned = openingNature === 'Cr' ? -openingNum : openingNum;
  const effectiveDate = party?.effectiveDate || '2026-04-01';

  const sorted = [...transactions].sort((a, b) =>
    (a.date || '').localeCompare(b.date || '')
  );

  let runningSigned = openingSigned;
  const allRows = [];

  if (openingNum > 0) {
    allRows.push({
      id: 'opening-row',
      isOpening: true,
      date: effectiveDate,
      description: 'Opening balance',
      debit: openingNature === 'Dr' ? openingNum : 0,
      credit: openingNature === 'Cr' ? openingNum : 0,
      runningSigned,
    });
  }

  let movementDebit = 0;
  let movementCredit = 0;

  for (const tx of sorted) {
    const debit = Number(tx.debit) || 0;
    const credit = Number(tx.credit) || 0;
    movementDebit += debit;
    movementCredit += credit;
    runningSigned += debit - credit;

    allRows.push({
      id: tx.id,
      isOpening: false,
      date: tx.date,
      description: tx.description,
      debit,
      credit,
      runningSigned,
    });
  }

  const query = (filters.search || '').trim().toLowerCase();
  const entryType = filters.entryType || 'All';
  const fromDate = filters.fromDate || '';
  const toDate = filters.toDate || '';

  const filteredRows = allRows.filter((row) => {
    if (entryType === 'Debit' && !(row.debit > 0)) return false;
    if (entryType === 'Credit' && !(row.credit > 0)) return false;
    if (fromDate && row.date < fromDate) return false;
    if (toDate && row.date > toDate) return false;
    if (query) {
      const hay = `${row.description} ${row.date}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const filteredMovementDebit = filteredRows
    .filter((r) => !r.isOpening)
    .reduce((sum, r) => sum + r.debit, 0);
  const filteredMovementCredit = filteredRows
    .filter((r) => !r.isOpening)
    .reduce((sum, r) => sum + r.credit, 0);

  const hasFilter =
    Boolean(query) || entryType !== 'All' || Boolean(fromDate) || Boolean(toDate);

  return {
    rows: filteredRows,
    allRowsCount: allRows.length,
    openingSigned,
    openingNum,
    openingNature,
    effectiveDate,
    totalDebit: hasFilter ? filteredMovementDebit : movementDebit,
    totalCredit: hasFilter ? filteredMovementCredit : movementCredit,
    closingSigned: runningSigned,
    hasFilter,
  };
}

/**
 * Recalculates a party's currentAmount and currentNature from opening + transactions.
 */
export function recalculatePartyClosing(party, transactions = []) {
  const { closingSigned } = buildPartyStatement(party, transactions);
  return {
    ...party,
    currentAmount: Math.abs(closingSigned),
    currentNature: closingSigned < 0 ? 'Cr' : 'Dr',
  };
}

export function loadVouchers() {
  try {
    const raw = localStorage.getItem(VOUCHERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVouchers(vouchers) {
  try {
    localStorage.setItem(VOUCHERS_STORAGE_KEY, JSON.stringify(vouchers));
  } catch {
    // Ignore storage quota errors
  }
}

export function generateNextVoucherNumber(voucherTypeId, vouchers = []) {
  const meta =
    VOUCHER_TYPES.find((v) => v.id === voucherTypeId) || VOUCHER_TYPES[0];
  let maxNum = 0;
  const regex = new RegExp(`^${meta.prefix}-(\\d+)$`, 'i');
  for (const v of vouchers) {
    const match = regex.exec(v.voucherNumber || '');
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${meta.prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}
