/**
 * The reference scenario used to check the engine. It is built only through
 * the service functions, exactly as the screens would build it, and can be
 * loaded from Administration into an empty book for training.
 */

import { emptyState, saveGroup, saveParty, createCombinedReceipt, createCombinedPayment, createCashReceipt, createCashPayment, createAdvance, createAdvanceReturn, createContributionDue, setOpeningCash } from './service.js';

export const SAMPLE_EXPECTED = {
  currentCash: 37,
  cashReceived: 51,
  cashPaid: 14,
  grossContributionReceivable: 30,
  contributionCredits: 2,
  netContributionReceivable: 28,
  outstandingAdvances: 4,
  advanceReturnCredits: 4,
  unallocatedReceipts: 15,
};

const OPENING_DUES = { A: 10, B: 10, C: 10, D: 25, E: 10, F: 0, G: 0, H: 0, I: 0, J: 0 };

export function buildSampleState(actor, { date = '2026-04-01' } = {}) {
  let state = emptyState();
  const step = (fn, input, opts) => {
    const out = fn(state, input, actor, opts);
    state = out.state;
    return out.record;
  };

  const group = step(saveGroup, { name: 'Sample group A-B-C', type: 'financial', openingDue: 0 });

  const ids = {};
  for (const [letter, due] of Object.entries(OPENING_DUES)) {
    const party = step(saveParty, {
      code: `SMP-${letter}`,
      name: `Sample Party ${letter}`,
      type: 'Individual',
      openingContributionDue: due,
      groupId: ['A', 'B', 'C'].includes(letter) ? group.id : null,
      effectiveDate: date,
    });
    ids[letter] = party.id;
  }

  // T1: A, B and C hand over ₹15 together, not yet split between them.
  step(createCombinedReceipt, { date, time: '10:00', amount: 15, category: 'contribution', groupId: group.id, allocations: [], description: 'T1 combined contribution from A, B and C' });

  // T2: advances to F, G, H, I and J in one payment.
  step(createCombinedPayment, {
    date,
    time: '10:10',
    amount: 14,
    category: 'advance',
    allocations: [
      { partyId: ids.F, amount: 1 },
      { partyId: ids.G, amount: 5 },
      { partyId: ids.H, amount: 6 },
      { partyId: ids.I, amount: 1 },
      { partyId: ids.J, amount: 1 },
    ],
    description: 'T2 advances',
  });

  // T3: D pays ₹10 contribution.
  step(createCashReceipt, { date, time: '10:20', partyId: ids.D, amount: 10, category: 'contribution', description: 'T3 contribution from D' });
  // T4: E pays ₹5 contribution.
  step(createCashReceipt, { date, time: '10:30', partyId: ids.E, amount: 5, category: 'contribution', description: 'T4 contribution from E' });
  // T5: G returns ₹4 of the ₹5 advance.
  step(createAdvanceReturn, { date, time: '10:40', partyId: ids.G, amount: 4, description: 'T5 advance return from G' });
  // T6: H returns ₹10 against a ₹6 advance; ₹4 becomes excess-advance-return credit.
  step(createAdvanceReturn, { date, time: '10:50', partyId: ids.H, amount: 10, description: 'T6 advance return from H' });
  // T7: E pays ₹7 against ₹5 still due; ₹2 becomes contribution credit.
  step(createCashReceipt, { date, time: '11:00', partyId: ids.E, amount: 7, category: 'contribution', description: 'T7 contribution from E' });

  return { state, ids, groupId: group.id };
}

/** ISO date `days` before `iso`. */
function daysBefore(iso, days) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() - days);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const DEMO_EXPECTED = {
  currentCash: 6950, // 5,000 opening + 1,200 + 1,500 + 300 − 800 − 250
  cashReceived: 3000,
  cashPaid: 1050,
  grossContributionReceivable: 1800, // party 1: 2,000 + 500 − 1,200 = 1,300; party 2: 1,500 + 500 − 1,500 = 500
  outstandingAdvances: 500,
};

/**
 * A small dummy book with two parties, for trying the screens. Every amount
 * is posted through the service functions, so all figures come from real
 * records. Dates run over the week before `date`.
 */
export function buildDemoState(actor, { date = '2026-04-08' } = {}) {
  let state = emptyState();
  const step = (fn, input, opts) => {
    const out = fn(state, input, actor, opts);
    state = out.state;
    return out.record;
  };
  const start = daysBefore(date, 6);

  step(setOpeningCash, { amount: 5000, date: start });
  const one = step(saveParty, { code: 'DEMO-1', name: 'Demo Party One', type: 'Business', mobile: '', openingContributionDue: 2000, effectiveDate: start });
  const two = step(saveParty, { code: 'DEMO-2', name: 'Demo Party Two', type: 'Individual', mobile: '', openingContributionDue: 1500, effectiveDate: start });

  step(createCashReceipt, { date: start, time: '10:00', partyId: one.id, amount: 1200, category: 'contribution', description: 'Demo: part contribution from Party One' });
  step(createCashReceipt, { date: daysBefore(date, 5), time: '11:00', partyId: two.id, amount: 1500, category: 'contribution', description: 'Demo: full contribution from Party Two' });
  step(createAdvance, { date: daysBefore(date, 4), time: '12:00', partyId: two.id, amount: 800, purpose: 'Demo advance', description: 'Demo: advance to Party Two' });
  step(createCashPayment, { date: daysBefore(date, 3), time: '15:00', amount: 250, category: 'expense', expenseCategory: 'Office expense', payeeName: 'Local stationery shop', description: 'Demo: tea and stationery' });
  step(createAdvanceReturn, { date: daysBefore(date, 2), time: '16:00', partyId: two.id, amount: 300, description: 'Demo: part advance return from Party Two' });
  step(createContributionDue, {
    date: daysBefore(date, 1),
    allocations: [
      { partyId: one.id, amount: 500 },
      { partyId: two.id, amount: 500 },
    ],
    description: 'Demo: monthly contribution due',
  });

  return { state, ids: { one: one.id, two: two.id } };
}
