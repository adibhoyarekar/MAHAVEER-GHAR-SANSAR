export const LEDGER_GROUPS = [
  'All groups',
  'Assets',
  'Liabilities',
  'Equity',
  'Income',
  'Expenses',
  'Party Ledgers',
];

const BASE_GL_ACCOUNTS = [
  {
    accountCode: '1000',
    ledgerAccount: 'Cash in hand',
    group: 'Assets',
    openingDebit: 550000,
    openingCredit: 0,
  },
  {
    accountCode: '1010',
    ledgerAccount: 'HDFC Bank',
    group: 'Assets',
    openingDebit: 1200000,
    openingCredit: 0,
  },
  {
    accountCode: '1020',
    ledgerAccount: 'ICICI Bank',
    group: 'Assets',
    openingDebit: 1000000,
    openingCredit: 0,
  },
  {
    accountCode: '1030',
    ledgerAccount: 'SBI Bank',
    group: 'Assets',
    openingDebit: 0,
    openingCredit: 0,
  },
  {
    accountCode: '2000',
    ledgerAccount: 'Trade Payables (General)',
    group: 'Liabilities',
    openingDebit: 0,
    openingCredit: 245000,
  },
  {
    accountCode: '3000',
    ledgerAccount: 'Capital Account',
    group: 'Equity',
    openingDebit: 0,
    openingCredit: 2680000,
  },
  {
    accountCode: '4000',
    ledgerAccount: 'Sales Revenue',
    group: 'Income',
    openingDebit: 0,
    openingCredit: 0,
  },
  {
    accountCode: '5000',
    ledgerAccount: 'Purchases & Operating Expenses',
    group: 'Expenses',
    openingDebit: 0,
    openingCredit: 0,
  },
];

function mapAccountLabelToGlCode(accountLabel = '') {
  const lower = accountLabel.toLowerCase();
  if (lower.includes('hdfc')) return '1010';
  if (lower.includes('icici')) return '1020';
  if (lower.includes('sbi')) return '1030';
  return '1000';
}

/**
 * Builds Trial Balance rows, KPI totals, and filtered view from parties,
 * party transactions, and posted Quick Entry vouchers up to `asOnDate`.
 */
export function buildTrialBalance({
  parties = [],
  transactionsByParty = {},
  vouchers = [],
  filters = {},
}) {
  const asOnDate = filters.asOnDate || '';
  const groupFilter = filters.ledgerGroup || 'All groups';
  const showZero = Boolean(filters.showZero);
  const query = (filters.search || '').trim().toLowerCase();

  // Clone base GL map
  const glMap = new Map();
  for (const acc of BASE_GL_ACCOUNTS) {
    glMap.set(acc.accountCode, {
      ...acc,
      periodDebit: 0,
      periodCredit: 0,
    });
  }

  // Track posted Quick Entry voucher transaction IDs so we don't double-count GL legs
  const voucherByTxnId = new Map();
  for (const v of vouchers) {
    if (v.status === 'Posted') {
      voucherByTxnId.set(`tx-${v.id}`, v);
    }
  }

  const partyRows = [];

  for (const party of parties) {
    const openAmt = Number(party.openingAmount) || 0;
    const isOpenIncluded =
      !asOnDate || !party.effectiveDate || party.effectiveDate <= asOnDate;

    const openingDebit =
      isOpenIncluded && party.balanceNature !== 'Cr' ? openAmt : 0;
    const openingCredit =
      isOpenIncluded && party.balanceNature === 'Cr' ? openAmt : 0;

    let periodDebit = 0;
    let periodCredit = 0;

    const txns = transactionsByParty[party.id] || [];
    for (const tx of txns) {
      if (asOnDate && tx.date > asOnDate) continue;
      const d = Number(tx.debit) || 0;
      const c = Number(tx.credit) || 0;
      periodDebit += d;
      periodCredit += c;

      // Mirror offsetting GL leg so double-entry stays balanced
      const linkedVoucher = voucherByTxnId.get(tx.id);
      if (linkedVoucher) {
        const glCode = mapAccountLabelToGlCode(linkedVoucher.account);
        const glAcc = glMap.get(glCode);
        if (glAcc) {
          glAcc.periodDebit += c;
          glAcc.periodCredit += d;
        }
      } else {
        const desc = (tx.description || '').toLowerCase();
        if (desc.includes('sinv') || desc.includes('invoice')) {
          const sales = glMap.get('4000');
          sales.periodCredit += d;
        } else if (desc.includes('pinv') || desc.includes('purchase')) {
          const exp = glMap.get('5000');
          exp.periodDebit += c;
        } else {
          const hdfc = glMap.get('1010');
          hdfc.periodDebit += c;
          hdfc.periodCredit += d;
        }
      }
    }

    const closingSigned =
      openingDebit - openingCredit + (periodDebit - periodCredit);

    partyRows.push({
      accountCode: party.partyCode,
      ledgerAccount: party.name,
      group: 'Party Ledgers',
      openingDebit,
      openingCredit,
      periodDebit,
      periodCredit,
      closingSigned,
    });
  }

  const allAccounts = [
    ...Array.from(glMap.values()).map((acc) => ({
      ...acc,
      closingSigned:
        acc.openingDebit -
        acc.openingCredit +
        (acc.periodDebit - acc.periodCredit),
    })),
    ...partyRows,
  ];

  // Overall totals across all active accounts up to asOnDate
  let totalDebits = 0;
  let totalCredits = 0;
  let totalOpeningDebit = 0;
  let totalOpeningCredit = 0;
  let totalPeriodDebit = 0;
  let totalPeriodCredit = 0;

  for (const row of allAccounts) {
    totalOpeningDebit += row.openingDebit;
    totalOpeningCredit += row.openingCredit;
    totalPeriodDebit += row.periodDebit;
    totalPeriodCredit += row.periodCredit;
    if (row.closingSigned > 0) {
      totalDebits += row.closingSigned;
    } else if (row.closingSigned < 0) {
      totalCredits += Math.abs(row.closingSigned);
    }
  }

  const difference = Math.abs(totalDebits - totalCredits);

  const visibleRows = allAccounts.filter((row) => {
    if (groupFilter !== 'All groups' && row.group !== groupFilter) {
      return false;
    }

    const isAllZero =
      row.openingDebit === 0 &&
      row.openingCredit === 0 &&
      row.periodDebit === 0 &&
      row.periodCredit === 0 &&
      Math.abs(row.closingSigned) < 0.005;

    if (!showZero && isAllZero) {
      return false;
    }

    if (query) {
      const hay =
        `${row.accountCode} ${row.ledgerAccount} ${row.group}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  const nonZeroCount = allAccounts.filter(
    (row) =>
      row.openingDebit !== 0 ||
      row.openingCredit !== 0 ||
      row.periodDebit !== 0 ||
      row.periodCredit !== 0 ||
      Math.abs(row.closingSigned) >= 0.005
  ).length;

  return {
    rows: visibleRows,
    ledgersCount: nonZeroCount,
    totalDebits,
    totalCredits,
    difference,
    totalOpeningDebit,
    totalOpeningCredit,
    totalPeriodDebit,
    totalPeriodCredit,
  };
}
