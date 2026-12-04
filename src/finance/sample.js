/**
 * The reference scenario used to check the engine. It is built only through
 * the service functions, exactly as the screens would build it, and can be
 * loaded from Administration into an empty book for training.
 */

import { emptyState, saveGroup, saveParty, createCombinedReceipt, createCombinedPayment, createCashReceipt, createCashPayment, createAdvance, createAdvanceReturn, createContributionDue, setOpeningCash } from './service.js';

export const SAMPLE_EXPECTED = {
  currentCash: 59500,
  cashReceived: 83000,
  cashPaid: 7500,
  grossContributionReceivable: 79000,
  contributionCredits: 0,
  netContributionReceivable: 79000,
  outstandingAdvances: 31000,
  advanceReturnCredits: 10000,
  unallocatedReceipts: 25000,
};

const PARTY_DATA = [
  { code: 'RAJ', name: 'Raj Kumar Traders', type: 'Business', due: 15000 },
  { code: 'PRIYA', name: 'Priya Singh', type: 'Individual', due: 8000 },
  { code: 'AMIT', name: 'Amit & Co', type: 'Business', due: 12000 },
  { code: 'DEEPA', name: 'Deepa Patel', type: 'Individual', due: 5000 },
  { code: 'VIKRAM', name: 'Vikram Enterprises', type: 'Business', due: 20000 },
  { code: 'NEHA', name: 'Neha Sharma', type: 'Individual', due: 6000 },
  { code: 'ROHAN', name: 'Rohan & Associates', type: 'Business', due: 10000 },
  { code: 'MAYA', name: 'Maya Reddy', type: 'Individual', due: 3000 },
  { code: 'ARJUN', name: 'Arjun Trading Co', type: 'Business', due: 18000 },
  { code: 'ZARA', name: 'Zara Imports', type: 'Business', due: 25000 },
];

export function buildSampleState(actor, { date = '2026-04-01' } = {}) {
  let state = emptyState();
  const step = (fn, input, opts) => {
    const out = fn(state, input, actor, opts);
    state = out.state;
    return out.record;
  };

  const group = step(saveGroup, { name: 'Core Members', type: 'financial', openingDue: 0 });

  const ids = {};
  for (const p of PARTY_DATA) {
    const party = step(saveParty, {
      code: p.code,
      name: p.name,
      type: p.type,
      openingContributionDue: p.due,
      groupId: p.due >= 15000 ? group.id : null,
      effectiveDate: date,
    });
    ids[p.code] = party.id;
  }

  // Shared payment from first three parties
  step(createCombinedReceipt, { date, time: '10:00', amount: 25000, category: 'contribution', groupId: group.id, allocations: [], description: 'Combined contribution from RAJ, PRIYA and AMIT' });

  // Advances to several parties
  step(createCombinedPayment, {
    date,
    time: '10:30',
    amount: 45000,
    category: 'advance',
    allocations: [
      { partyId: ids.DEEPA, amount: 5000 },
      { partyId: ids.NEHA, amount: 8000 },
      { partyId: ids.MAYA, amount: 12000 },
      { partyId: ids.ZARA, amount: 20000 },
    ],
    description: 'Advances distributed',
  });

  // Individual payments
  step(createCashReceipt, { date: daysBefore(date, 1), time: '11:00', partyId: ids.VIKRAM, amount: 18000, category: 'contribution', description: 'Contribution from Vikram Enterprises' });
  step(createCashReceipt, { date: daysBefore(date, 1), time: '11:30', partyId: ids.ROHAN, amount: 10000, category: 'contribution', description: 'Contribution from Rohan & Associates' });
  step(createCashReceipt, { date: daysBefore(date, 1), time: '14:00', partyId: ids.ARJUN, amount: 15000, category: 'contribution', description: 'Partial contribution from Arjun Trading' });

  // Advance returns
  step(createAdvanceReturn, { date: daysBefore(date, 2), time: '15:00', partyId: ids.NEHA, amount: 4000, description: 'Partial advance return from Neha Sharma' });
  step(createAdvanceReturn, { date: daysBefore(date, 2), time: '15:30', partyId: ids.MAYA, amount: 10000, description: 'Advance return from Maya Reddy' });

  // Expense payment
  step(createCashPayment, { date: daysBefore(date, 3), time: '09:00', amount: 2500, category: 'expense', expenseCategory: 'Office expense', payeeName: 'Office Supplies Ltd', description: 'Monthly office supplies' });
  step(createCashPayment, { date: daysBefore(date, 3), time: '14:00', amount: 5000, category: 'expense', expenseCategory: 'Utilities', payeeName: 'Electric Supply', description: 'Electricity bill' });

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
