/**
 * Display formatting driven by Company Settings (date format, decimals).
 * Every screen and export formats through these, so changing a setting
 * changes the whole app.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function makeFormatters(settings = {}) {
  const decimals = settings.decimals === '0' ? 0 : 2;
  const dateFormat = settings.dateFormat || 'DD/MM/YYYY';
  const nf = new Intl.NumberFormat('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  const number = (value) => nf.format(Number(value || 0));
  const money = (value) => {
    const n = Number(value || 0);
    return `${n < 0 ? '−' : ''}₹${nf.format(Math.abs(n))}`;
  };
  /** Rupee amounts for PDF output, where the ₹ glyph is not available. */
  const moneyPlain = (value) => {
    const n = Number(value || 0);
    return `${n < 0 ? '-' : ''}Rs. ${nf.format(Math.abs(n))}`;
  };
  const date = (iso) => {
    if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '—';
    const [y, m, d] = iso.slice(0, 10).split('-');
    if (dateFormat === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
    if (dateFormat === 'DD-MMM-YYYY') return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
    return `${d}/${m}/${y}`;
  };
  const dateTime = (iso) => {
    if (!iso) return '—';
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    const pad = (n) => String(n).padStart(2, '0');
    const local = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    return `${date(local)} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };
  return { money, moneyPlain, number, date, dateTime, decimals, dateFormat };
}

export function todayIso() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function nowTime() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function monthStart(iso = todayIso()) {
  return `${iso.slice(0, 7)}-01`;
}

export function monthKey(iso) {
  return (iso || '').slice(0, 7);
}

export function monthLabel(key) {
  if (!key) return '';
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

export const CATEGORY_LABELS = {
  contribution: 'Contribution',
  advance_return: 'Advance return',
  other: 'Other',
  advance: 'Advance',
  expense: 'Expense',
  refund: 'Money paid back to party',
  settlement: 'Settle-up payment',
  other_credit: 'Other amount approved',
  credit_use: 'Adjusted against dues',
  advance_writeoff: 'Advance given up',
};

/** Category choices shown in filters. Advances are not used, so they are not offered. */
export const VISIBLE_CATEGORY_LABELS = Object.fromEntries(Object.entries(CATEGORY_LABELS).filter(([id]) => !id.startsWith('advance')));

export const KIND_LABELS = {
  cash_in: 'Cash received',
  cash_out: 'Cash paid',
  contribution_due: 'Contribution charged',
  adjustment: 'Correction',
};

export const CREDIT_LABELS = {
  excess_contribution: 'Extra contribution paid',
  excess_advance_return: 'Extra advance returned',
  other_approved: 'Other approved amount',
};

export function categoryLabel(t) {
  return CATEGORY_LABELS[t.category] || t.category || '';
}
