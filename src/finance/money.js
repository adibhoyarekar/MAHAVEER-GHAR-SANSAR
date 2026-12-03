/**
 * Decimal-safe money helpers.
 *
 * Amounts are stored as rupee numbers with at most two decimals, but every
 * operation runs on whole paise so sums never pick up floating-point drift
 * (0.1 + 0.2 style errors).
 */

export const toPaise = (value) => Math.round(Number(value || 0) * 100);
export const fromPaise = (paise) => paise / 100;

export const add = (...values) =>
  fromPaise(values.reduce((total, v) => total + toPaise(v), 0));
export const sub = (a, b) => fromPaise(toPaise(a) - toPaise(b));
export const sum = (list, pick = (x) => x) =>
  fromPaise(list.reduce((total, item) => total + toPaise(pick(item)), 0));
export const minMoney = (a, b) => fromPaise(Math.min(toPaise(a), toPaise(b)));
export const maxMoney = (a, b) => fromPaise(Math.max(toPaise(a), toPaise(b)));
export const round2 = (v) => fromPaise(toPaise(v));
export const isZero = (v) => toPaise(v) === 0;

/**
 * Strict amount parser for form input. Accepts "1,250.50" and "10"; rejects
 * blanks, negatives, exponent notation and more than two decimals.
 * Returns NaN when the text is not a valid amount.
 */
export function parseAmount(input) {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? round2(input) : NaN;
  }
  const text = String(input ?? '').replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return NaN;
  return Number(text);
}
