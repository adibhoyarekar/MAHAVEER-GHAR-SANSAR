import {
  PARTY_TYPES,
  PARTY_STATUSES,
  PAYMENT_MODES,
  VOUCHER_TYPES,
  LEDGER_ACCOUNTS,
  generateNextPartyCode,
  generateNextVoucherNumber,
} from './partyStorage';

const PARTY_HEADERS = [
  'Party Code',
  'Party Name',
  'Type',
  'Mobile',
  'Email',
  'PAN',
  'GSTIN',
  'Address',
  'City',
  'State',
  'PIN',
  'Opening Amount',
  'Dr/Cr',
  'Effective Date',
  'Status',
];

const VOUCHER_HEADERS = [
  'Date',
  'Voucher Type',
  'Party Code',
  'Receiver Name',
  'Account',
  'Amount',
  'Mode',
  'Reference',
  'Narration',
  'Status',
];

export const IMPORT_TARGETS = [
  { id: 'parties', label: 'Party Ledgers', headers: PARTY_HEADERS },
  { id: 'vouchers', label: 'Vouchers', headers: VOUCHER_HEADERS },
];

/** Reads a column case- and spacing-insensitively, so hand-edited sheets still import. */
function field(record, header) {
  const direct = record[header];
  if (direct !== undefined) return String(direct).trim();
  const wanted = header.toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = Object.keys(record).find(
    (key) => key.toLowerCase().replace(/[^a-z0-9]/g, '') === wanted
  );
  return match ? String(record[match]).trim() : '';
}

function normalizeDate(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const dmy = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const [, d, m, y] = dmy;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? ''
    : parsed.toISOString().slice(0, 10);
}

function pickOption(value, options, fallback) {
  const match = options.find(
    (option) => option.toLowerCase() === (value || '').toLowerCase()
  );
  return match || fallback;
}

function mapPartyRow(record, index, context) {
  const errors = [];
  const name = field(record, 'Party Name');
  if (!name) errors.push('Party Name is required');

  const typeRaw = field(record, 'Type');
  const partyType = typeRaw ? pickOption(typeRaw, PARTY_TYPES, '') : 'Customer';
  if (typeRaw && !partyType) errors.push(`Type "${typeRaw}" is not valid`);

  // Accept either the template's split columns or an exported report's
  // single formatted "Opening" label such as "₹ 1,20,000 Dr".
  const openingLabel = field(record, 'Opening');
  const labelled = openingLabel.match(/^[₹\s]*([\d,.]+)\s*(Dr|Cr)?$/i);

  const openingRaw = (
    field(record, 'Opening Amount') || (labelled ? labelled[1] : '')
  ).replace(/[,₹\s]/g, '');
  if (openingRaw && Number.isNaN(Number(openingRaw))) {
    errors.push(`Opening Amount "${openingRaw}" is not a number`);
  }

  const natureRaw = field(record, 'Dr/Cr') || (labelled ? labelled[2] || '' : '');
  const balanceNature = natureRaw
    ? pickOption(natureRaw, ['Dr', 'Cr'], '')
    : 'Dr';
  if (natureRaw && !balanceNature) errors.push(`Dr/Cr "${natureRaw}" is not valid`);

  const existing = context.parties.find(
    (party) =>
      party.partyCode.toLowerCase() ===
      field(record, 'Party Code').toLowerCase()
  );

  const openingAmount = openingRaw || '0';

  return {
    rowNumber: index + 2,
    errors,
    isUpdate: Boolean(existing),
    record: {
      id: existing ? existing.id : `pty-import-${Date.now()}-${index}`,
      partyCode: field(record, 'Party Code') || '',
      name,
      partyType: partyType || 'Customer',
      mobile: field(record, 'Mobile'),
      email: field(record, 'Email'),
      pan: field(record, 'PAN'),
      gstin: field(record, 'GSTIN'),
      address: field(record, 'Address'),
      city: field(record, 'City'),
      state: field(record, 'State'),
      pin: field(record, 'PIN'),
      notes: '',
      openingAmount,
      balanceNature: balanceNature || 'Dr',
      effectiveDate:
        normalizeDate(field(record, 'Effective Date')) ||
        new Date().toISOString().slice(0, 10),
      currentAmount: Number(openingAmount) || 0,
      currentNature: balanceNature || 'Dr',
      status: pickOption(field(record, 'Status'), PARTY_STATUSES, 'Active'),
    },
  };
}

function mapVoucherRow(record, index, context) {
  const errors = [];

  const date = normalizeDate(field(record, 'Date'));
  if (!date) errors.push('Date is missing or unreadable');

  const typeRaw = field(record, 'Voucher Type');
  const voucherType = pickOption(
    typeRaw,
    VOUCHER_TYPES.map((v) => v.id),
    ''
  );
  if (!voucherType) errors.push(`Voucher Type "${typeRaw || '(blank)'}" is not valid`);

  const partyCode = field(record, 'Party Code');
  const party = context.parties.find(
    (item) => item.partyCode.toLowerCase() === partyCode.toLowerCase()
  );
  if (!party) errors.push(`No party with code "${partyCode || '(blank)'}"`);

  const amountRaw = field(record, 'Amount').replace(/[,₹\s]/g, '');
  const amount = Number(amountRaw);
  if (!amountRaw || Number.isNaN(amount) || amount <= 0) {
    errors.push(`Amount "${amountRaw || '(blank)'}" must be greater than 0`);
  }

  return {
    rowNumber: index + 2,
    errors,
    isUpdate: false,
    record: {
      id: `vch-import-${Date.now()}-${index}`,
      voucherNumber: voucherType
        ? generateNextVoucherNumber(voucherType, [
            ...context.vouchers,
            ...context.pending,
          ])
        : '',
      voucherType: voucherType || 'Receipt',
      date,
      partyId: party?.id || '',
      partyName: party?.name || '',
      partyCode: party?.partyCode || partyCode,
      receiverName: field(record, 'Receiver Name'),
      account: pickOption(
        field(record, 'Account'),
        LEDGER_ACCOUNTS,
        LEDGER_ACCOUNTS[0]
      ),
      amount: Number.isNaN(amount) ? 0 : amount,
      mode: pickOption(field(record, 'Mode'), PAYMENT_MODES, 'Cash'),
      reference: field(record, 'Reference'),
      narration: field(record, 'Narration'),
      status: pickOption(field(record, 'Status'), ['Posted', 'Draft'], 'Draft'),
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Turns parsed spreadsheet rows into app records, reporting per-row problems
 * instead of failing the whole file, so a user can fix and re-import.
 */
export function mapImportRows(targetId, rows, { parties = [], vouchers = [] }) {
  const context = { parties, vouchers, pending: [] };

  const mapped = rows.map((record, index) => {
    const result =
      targetId === 'parties'
        ? mapPartyRow(record, index, context)
        : mapVoucherRow(record, index, context);
    if (targetId === 'vouchers' && result.errors.length === 0) {
      context.pending.push(result.record);
    }
    return result;
  });

  // Assign codes to new parties only once the full set is known.
  if (targetId === 'parties') {
    const running = [...parties];
    mapped.forEach((item) => {
      if (item.errors.length || item.record.partyCode) return;
      item.record.partyCode = generateNextPartyCode(running);
      running.push(item.record);
    });
  }

  return {
    valid: mapped.filter((item) => item.errors.length === 0),
    invalid: mapped.filter((item) => item.errors.length > 0),
  };
}
