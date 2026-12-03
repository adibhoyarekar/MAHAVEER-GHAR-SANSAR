import { buildTrialBalance } from './trialBalance';

const BANK_CODES = ['1010', '1020', '1030'];
const CASH_CODE = '1000';

/**
 * Rolls the ledger up into the figures the Admin overview leads with:
 * cash, bank, receivables, payables and the latest ledger movements.
 */
export function buildDashboardMetrics({
  parties = [],
  transactionsByParty = {},
  vouchers = [],
  recentLimit = 8,
} = {}) {
  const trialBalance = buildTrialBalance({
    parties,
    transactionsByParty,
    vouchers,
    filters: { showZero: true, ledgerGroup: 'All groups' },
  });

  const byCode = new Map(trialBalance.rows.map((row) => [row.accountCode, row]));

  const cashInHand = byCode.get(CASH_CODE)?.closingSigned || 0;
  const bankBalance = BANK_CODES.reduce(
    (sum, code) => sum + (byCode.get(code)?.closingSigned || 0),
    0
  );

  let receivables = 0;
  let payables = 0;
  trialBalance.rows.forEach((row) => {
    if (row.group !== 'Party Ledgers') return;
    if (row.closingSigned > 0) receivables += row.closingSigned;
    else if (row.closingSigned < 0) payables += Math.abs(row.closingSigned);
  });

  const partyNameById = new Map(parties.map((party) => [party.id, party]));

  const recentTransactions = Object.entries(transactionsByParty)
    .flatMap(([partyId, txns]) =>
      (txns || []).map((tx) => {
        const party = partyNameById.get(partyId);
        const debit = Number(tx.debit) || 0;
        const credit = Number(tx.credit) || 0;
        return {
          id: tx.id,
          date: tx.date,
          partyId,
          partyName: party?.name || 'Unlinked ledger',
          partyCode: party?.partyCode || '—',
          description: tx.description || '—',
          amount: debit || credit,
          direction: debit ? 'Dr' : 'Cr',
        };
      })
    )
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, recentLimit);

  const pendingVouchers = vouchers.filter((v) => v.status !== 'Posted').length;
  const activeParties = parties.filter((p) => p.status !== 'Inactive').length;

  return {
    cashInHand,
    bankBalance,
    receivables,
    payables,
    netPosition: receivables - payables,
    recentTransactions,
    pendingVouchers,
    activeParties,
    totalParties: parties.length,
    totalVouchers: vouchers.length,
    totalTransactions: Object.values(transactionsByParty).reduce(
      (sum, list) => sum + (list?.length || 0),
      0
    ),
    isBalanced: trialBalance.difference < 0.01,
  };
}
