import {
  formatDisplayDate,
  formatSignedBalance,
  buildPartyStatement,
  PARTY_TYPES,
  PARTY_STATUSES,
  PAYMENT_MODES,
  VOUCHER_TYPES,
  LEDGER_ACCOUNTS,
} from './partyStorage';
import { buildTrialBalance } from './trialBalance';
import { buildAuditLog, formatAuditTimestamp } from './auditLog';

export const REPORT_TYPES = [
  { id: 'party-ledgers', label: 'Party Ledgers' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'vouchers', label: 'Vouchers' },
  { id: 'trial-balance', label: 'Trial Balance' },
  { id: 'audit-log', label: 'Audit Log' },
];

export const VOUCHER_STATUSES = ['Posted', 'Draft'];
export const DIRECTIONS = ['Dr', 'Cr'];

export const ANY = {
  partyType: 'All types',
  status: 'All statuses',
  party: 'All parties',
  voucherType: 'All voucher types',
  voucherStatus: 'All statuses',
  mode: 'All modes',
  account: 'All accounts',
  direction: 'All (Dr & Cr)',
};

/** Which filter controls apply to each report. */
export const REPORT_FILTERS = {
  'party-ledgers': ['partyType', 'status', 'amount', 'search'],
  transactions: ['dateRange', 'party', 'partyType', 'direction', 'amount', 'search'],
  vouchers: [
    'dateRange',
    'party',
    'voucherType',
    'voucherStatus',
    'mode',
    'account',
    'amount',
    'search',
  ],
  'trial-balance': ['asOnDate', 'search'],
  'audit-log': ['dateRange', 'auditUser', 'auditActivity', 'search'],
};

export const FILTER_OPTIONS = {
  partyType: [ANY.partyType, ...PARTY_TYPES],
  status: [ANY.status, ...PARTY_STATUSES],
  voucherType: [ANY.voucherType, ...VOUCHER_TYPES.map((v) => v.id)],
  voucherStatus: [ANY.voucherStatus, ...VOUCHER_STATUSES],
  mode: [ANY.mode, ...PAYMENT_MODES],
  account: [ANY.account, ...LEDGER_ACCOUNTS],
  direction: [ANY.direction, ...DIRECTIONS],
};

export const REPORT_COLUMNS = {
  'party-ledgers': [
    { key: 'partyCode', label: 'Party Code', width: 14 },
    { key: 'name', label: 'Party Name', width: 28 },
    { key: 'partyType', label: 'Type', width: 12 },
    { key: 'mobile', label: 'Mobile', width: 16 },
    { key: 'email', label: 'Email', width: 26 },
    { key: 'gstin', label: 'GSTIN', width: 20 },
    { key: 'city', label: 'City', width: 16 },
    { key: 'state', label: 'State', width: 16 },
    { key: 'openingLabel', label: 'Opening', width: 16 },
    { key: 'closingLabel', label: 'Closing', width: 16 },
    { key: 'status', label: 'Status', width: 12 },
  ],
  transactions: [
    { key: 'dateLabel', label: 'Date', width: 14 },
    { key: 'partyCode', label: 'Party Code', width: 14 },
    { key: 'partyName', label: 'Party', width: 26 },
    { key: 'description', label: 'Particulars', width: 40 },
    { key: 'debit', label: 'Debit (₹)', width: 14, numeric: true },
    { key: 'credit', label: 'Credit (₹)', width: 14, numeric: true },
  ],
  vouchers: [
    { key: 'dateLabel', label: 'Date', width: 14 },
    { key: 'voucherNumber', label: 'Voucher No', width: 16 },
    { key: 'voucherType', label: 'Type', width: 12 },
    { key: 'partyName', label: 'Party', width: 26 },
    { key: 'account', label: 'Account', width: 22 },
    { key: 'mode', label: 'Mode', width: 12 },
    { key: 'reference', label: 'Reference', width: 18 },
    { key: 'narration', label: 'Narration', width: 32 },
    { key: 'amount', label: 'Amount (₹)', width: 16, numeric: true },
    { key: 'status', label: 'Status', width: 12 },
  ],
  'trial-balance': [
    { key: 'accountCode', label: 'Account Code', width: 14 },
    { key: 'ledgerAccount', label: 'Ledger Account', width: 28 },
    { key: 'group', label: 'Group', width: 16 },
    { key: 'openingDebit', label: 'Opening Dr (₹)', width: 16, numeric: true },
    { key: 'openingCredit', label: 'Opening Cr (₹)', width: 16, numeric: true },
    { key: 'periodDebit', label: 'Period Dr (₹)', width: 16, numeric: true },
    { key: 'periodCredit', label: 'Period Cr (₹)', width: 16, numeric: true },
    { key: 'closingLabel', label: 'Closing', width: 18 },
  ],
  'audit-log': [
    { key: 'timestampLabel', label: 'Timestamp', width: 22 },
    { key: 'user', label: 'User', width: 20 },
    { key: 'event', label: 'Event', width: 28 },
    { key: 'activity', label: 'Activity', width: 18 },
    { key: 'recordId', label: 'Record', width: 16 },
    { key: 'recordLabel', label: 'Record Detail', width: 26 },
    { key: 'changeSummary', label: 'Change Summary', width: 46 },
    { key: 'ip', label: 'IP', width: 16 },
    { key: 'device', label: 'Device', width: 24 },
  ],
};

function withinAmount(value, { minAmount, maxAmount }) {
  const amount = Math.abs(Number(value) || 0);
  if (minAmount !== '' && amount < Number(minAmount)) return false;
  if (maxAmount !== '' && amount > Number(maxAmount)) return false;
  return true;
}

function matchesSearch(haystackParts, search) {
  const needle = (search || '').trim().toLowerCase();
  if (!needle) return true;
  return haystackParts.filter(Boolean).join(' ').toLowerCase().includes(needle);
}

function withinDates(date, { fromDate, toDate }) {
  if (fromDate && date < fromDate) return false;
  if (toDate && date > toDate) return false;
  return true;
}

function buildPartyLedgerRows({ parties, transactionsByParty, filters }) {
  return parties
    .filter((party) => {
      if (filters.partyType !== ANY.partyType && party.partyType !== filters.partyType)
        return false;
      if (filters.status !== ANY.status && party.status !== filters.status)
        return false;
      if (!withinAmount(party.currentAmount, filters)) return false;
      return matchesSearch(
        [party.name, party.partyCode, party.mobile, party.email, party.gstin, party.city],
        filters.search
      );
    })
    .map((party) => {
      const statement = buildPartyStatement(
        party,
        transactionsByParty[party.id] || []
      );
      return {
        id: party.id,
        partyCode: party.partyCode,
        name: party.name,
        partyType: party.partyType,
        mobile: party.mobile || '',
        email: party.email || '',
        gstin: party.gstin || '',
        city: party.city || '',
        state: party.state || '',
        openingLabel: formatSignedBalance(statement.openingSigned),
        closingLabel: formatSignedBalance(statement.closingSigned),
        status: party.status,
      };
    });
}

function buildTransactionRows({ parties, transactionsByParty, filters }) {
  const partyById = new Map(parties.map((party) => [party.id, party]));

  return Object.entries(transactionsByParty)
    .flatMap(([partyId, txns]) => {
      const party = partyById.get(partyId);
      return (txns || []).map((tx) => {
        const debit = Number(tx.debit) || 0;
        const credit = Number(tx.credit) || 0;
        return {
          id: tx.id,
          date: tx.date,
          dateLabel: formatDisplayDate(tx.date),
          partyId,
          partyCode: party?.partyCode || '—',
          partyName: party?.name || 'Unlinked ledger',
          partyType: party?.partyType || '',
          description: tx.description || '',
          debit,
          credit,
          direction: debit ? 'Dr' : 'Cr',
        };
      });
    })
    .filter((row) => {
      if (!withinDates(row.date, filters)) return false;
      if (filters.party !== ANY.party && row.partyId !== filters.party) return false;
      if (filters.partyType !== ANY.partyType && row.partyType !== filters.partyType)
        return false;
      if (filters.direction !== ANY.direction && row.direction !== filters.direction)
        return false;
      if (!withinAmount(row.debit || row.credit, filters)) return false;
      return matchesSearch(
        [row.partyName, row.partyCode, row.description],
        filters.search
      );
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function buildVoucherRows({ vouchers, filters }) {
  return vouchers
    .map((voucher) => ({
      ...voucher,
      dateLabel: formatDisplayDate(voucher.date),
      amount: Number(voucher.amount) || 0,
    }))
    .filter((row) => {
      if (!withinDates(row.date, filters)) return false;
      if (filters.party !== ANY.party && row.partyId !== filters.party) return false;
      if (
        filters.voucherType !== ANY.voucherType &&
        row.voucherType !== filters.voucherType
      )
        return false;
      if (
        filters.voucherStatus !== ANY.voucherStatus &&
        row.status !== filters.voucherStatus
      )
        return false;
      if (filters.mode !== ANY.mode && row.mode !== filters.mode) return false;
      if (filters.account !== ANY.account && row.account !== filters.account)
        return false;
      if (!withinAmount(row.amount, filters)) return false;
      return matchesSearch(
        [
          row.voucherNumber,
          row.partyName,
          row.reference,
          row.narration,
          row.receiverName,
        ],
        filters.search
      );
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function buildTrialBalanceRows({ parties, transactionsByParty, vouchers, filters }) {
  const trialBalance = buildTrialBalance({
    parties,
    transactionsByParty,
    vouchers,
    filters: {
      asOnDate: filters.asOnDate,
      showZero: true,
      ledgerGroup: 'All groups',
      search: filters.search,
    },
  });

  return trialBalance.rows.map((row) => ({
    ...row,
    id: `${row.accountCode}-${row.ledgerAccount}`,
    closingLabel: formatSignedBalance(row.closingSigned),
  }));
}

function buildAuditRows({ parties, vouchers, teamMembers, accessRequests, adminName, filters }) {
  const log = buildAuditLog({
    parties,
    vouchers,
    teamMembers,
    accessRequests,
    adminName,
    filters: {
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      user: filters.auditUser,
      activity: filters.auditActivity,
      search: filters.search,
    },
  });

  return log.events.map((event) => ({
    ...event,
    timestampLabel: formatAuditTimestamp(event.timestamp),
  }));
}

/** Returns the filtered rows for the selected report, ready to render or export. */
export function buildReportRows(reportId, context) {
  switch (reportId) {
    case 'party-ledgers':
      return buildPartyLedgerRows(context);
    case 'transactions':
      return buildTransactionRows(context);
    case 'vouchers':
      return buildVoucherRows(context);
    case 'trial-balance':
      return buildTrialBalanceRows(context);
    case 'audit-log':
      return buildAuditRows(context);
    default:
      return [];
  }
}

/** Human-readable summary of the active filters, written into the export header. */
export function describeFilters(reportId, filters, parties) {
  const applies = REPORT_FILTERS[reportId] || [];
  const parts = [];

  if (applies.includes('dateRange') && (filters.fromDate || filters.toDate)) {
    parts.push(
      `Dates ${filters.fromDate || 'start'} to ${filters.toDate || 'today'}`
    );
  }
  if (applies.includes('asOnDate') && filters.asOnDate) {
    parts.push(`As on ${filters.asOnDate}`);
  }
  if (applies.includes('party') && filters.party !== ANY.party) {
    const party = parties.find((p) => p.id === filters.party);
    parts.push(`Party ${party ? party.name : filters.party}`);
  }
  [
    ['partyType', 'Type'],
    ['status', 'Status'],
    ['voucherType', 'Voucher'],
    ['voucherStatus', 'Status'],
    ['mode', 'Mode'],
    ['account', 'Account'],
    ['direction', 'Direction'],
    ['auditUser', 'User'],
    ['auditActivity', 'Activity'],
  ].forEach(([key, label]) => {
    const value = filters[key];
    if (!applies.includes(key)) return;
    if (!value || value.startsWith('All')) return;
    parts.push(`${label} ${value}`);
  });

  if (applies.includes('amount') && (filters.minAmount || filters.maxAmount)) {
    parts.push(
      `Amount ${filters.minAmount || '0'} to ${filters.maxAmount || 'any'}`
    );
  }
  if (filters.search) parts.push(`Search "${filters.search}"`);

  return parts.length ? parts.join(' · ') : 'No filters applied';
}
