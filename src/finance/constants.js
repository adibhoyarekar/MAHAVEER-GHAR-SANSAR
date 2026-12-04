/** Shared vocabulary for the cash-only financial model. */

export const CASH_ACCOUNT_NAME = 'Company Cash in Hand';

export const TX_STATUS = {
  DRAFT: 'Draft',
  POSTED: 'Posted',
};

/** What a record does to the books. */
export const TX_KIND = {
  CASH_IN: 'cash_in',
  CASH_OUT: 'cash_out',
  CONTRIBUTION_DUE: 'contribution_due', // non-cash: raises what a party owes
  ADJUSTMENT: 'adjustment', // non-cash: Admin-approved same-party credit use / credit creation
};

export const RECEIPT_CATEGORIES = [
  { id: 'contribution', label: 'Contribution' },
  { id: 'advance_return', label: 'Advance return' },
  { id: 'other', label: 'Other receipt' },
];

export const PAYMENT_CATEGORIES = [
  { id: 'advance', label: 'Advance' },
  { id: 'expense', label: 'Expense' },
  { id: 'refund', label: 'Refund of party credit' },
  { id: 'settlement', label: 'Settlement payment' },
  { id: 'other', label: 'Other payment' },
];

export const CREDIT_TYPES = [
  { id: 'excess_contribution', label: 'Excess contribution' },
  { id: 'excess_advance_return', label: 'Excess advance return' },
  { id: 'other_approved', label: 'Other approved credit' },
];

/**
 * What the screens offer. The company does not give advances, so advance
 * choices are not shown in any form. The full lists above stay as they are
 * because the accounting engine and old records still use them.
 */
export const FORM_RECEIPT_CATEGORIES = RECEIPT_CATEGORIES.filter((c) => c.id !== 'advance_return');
export const FORM_PAYMENT_CATEGORIES = PAYMENT_CATEGORIES.filter((c) => c.id !== 'advance').map((c) =>
  c.id === 'refund' ? { ...c, label: 'Pay back money owed to party' } : c.id === 'settlement' ? { ...c, label: 'Settle-up payment' } : c,
);
export const FORM_CREDIT_TYPES = CREDIT_TYPES.filter((c) => c.id !== 'excess_advance_return');

export const SETTLEMENT_STATUSES = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Partially Settled',
  'Settled',
  'Rejected',
  'Cancelled',
];

export const OPEN_SETTLEMENT_STATUSES = [
  'Draft',
  'Pending Approval',
  'Approved',
  'Partially Settled',
];

export const PARTY_TYPES = ['Individual', 'Business', 'Group', 'Other'];
export const PARTY_STATUSES = ['Active', 'Inactive'];
export const GROUP_TYPES = [
  { id: 'reporting', label: 'Reporting group' },
  { id: 'financial', label: 'Financial contribution group' },
];

export const DEFAULT_PREFIXES = {
  cashReceived: 'CR',
  cashPaid: 'CP',
  contributionDue: 'CD',
  adjustment: 'ADJ',
  reversal: 'REV',
  settlement: 'STL',
};

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Office expense',
  'Travel',
  'Refreshments',
  'Transport',
  'Miscellaneous',
];

export const DEFAULT_ADVANCE_PURPOSES = [
  'Working advance',
  'Personal advance',
  'Event advance',
  'Other',
];

export const DENOMINATIONS = [500, 200, 100, 50, 20, 10, 5, 2, 1];
