/**
 * The calculation engine. One pure function, `computeBooks`, replays every
 * posted record in date order and derives all balances from them: the
 * company cash book, each party's contribution, advance and credit ledgers,
 * group pools and the dashboard totals.
 *
 * Nothing here is stored. Every screen, chart, report and export reads from
 * this output, so they all agree by construction.
 */

import { add, sub, sum, minMoney, maxMoney, round2, toPaise } from './money.js';
import { OPEN_SETTLEMENT_STATUSES, TX_KIND, TX_STATUS } from './constants.js';

/* ------------------------------------------------------------------ */
/* Ordering and filters                                                */
/* ------------------------------------------------------------------ */

const pad = (n, width) => String(n).padStart(width, '0');

/**
 * Records are replayed by date, then in the order they were entered. Entry
 * order (not the typed time) decides within a day, so a refund entered after
 * the receipt that created the credit is always applied after it.
 */
export function txSortKey(t) {
  return `${t.date || ''}|${pad(t.seq || 0, 9)}|${t.id}`;
}

export function compareTx(a, b) {
  const ka = txSortKey(a);
  const kb = txSortKey(b);
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  return 0;
}

export const isPosted = (t) => t.status === TX_STATUS.POSTED;
export const isCash = (t) => t.direction === 'in' || t.direction === 'out';

/** Posted, and neither reversed nor itself a reversal: counts in party ledgers. */
export const isLedgerEffective = (t) =>
  isPosted(t) && !t.reversedBy && !t.reversalOf;

export const allocationsOf = (t) => (Array.isArray(t.allocations) ? t.allocations : []);
export const allocatedTotal = (t) => sum(allocationsOf(t), (a) => a.amount);
export const unallocatedOf = (t) => maxMoney(0, sub(t.amount, allocatedTotal(t)));

/* ------------------------------------------------------------------ */
/* Party accumulators                                                  */
/* ------------------------------------------------------------------ */

function openingCreditRecords(party) {
  const records = [];
  const date = party.effectiveDate || '';
  if (toPaise(party.openingContributionCredit) > 0) {
    records.push({
      id: `opening-cc-${party.id}`,
      partyId: party.id,
      type: 'excess_contribution',
      sourceTxId: null,
      sourceLabel: 'Opening balance',
      date,
      original: round2(party.openingContributionCredit),
      used: 0,
      refunded: 0,
    });
  }
  if (toPaise(party.openingAdvanceReturnCredit) > 0) {
    records.push({
      id: `opening-arc-${party.id}`,
      partyId: party.id,
      type: 'excess_advance_return',
      sourceTxId: null,
      sourceLabel: 'Opening balance',
      date,
      original: round2(party.openingAdvanceReturnCredit),
      used: 0,
      refunded: 0,
    });
  }
  if (toPaise(party.otherApprovedPayable) > 0) {
    records.push({
      id: `opening-oth-${party.id}`,
      partyId: party.id,
      type: 'other_approved',
      sourceTxId: null,
      sourceLabel: 'Opening other approved payable',
      date,
      original: round2(party.otherApprovedPayable),
      used: 0,
      refunded: 0,
    });
  }
  return records;
}

function newAccumulator(party) {
  const openingDue = round2(party.openingContributionDue || 0);
  const openingAdvance = round2(party.openingAdvanceReceivable || 0);
  const advances = [];
  if (toPaise(openingAdvance) > 0) {
    advances.push({
      id: `opening-adv-${party.id}`,
      partyId: party.id,
      txId: null,
      voucherNo: 'Opening',
      date: party.effectiveDate || '',
      purpose: 'Opening advance receivable',
      given: openingAdvance,
      returned: 0,
      expectedReturnDate: '',
    });
  }

  return {
    party,
    contribution: {
      opening: openingDue,
      charges: 0,
      received: 0,
      applied: 0,
      adjustments: 0,
      outstanding: openingDue,
      creditCreated: 0,
    },
    advance: {
      opening: openingAdvance,
      given: 0,
      returned: 0,
      applied: 0,
      writtenOff: 0,
      outstanding: openingAdvance,
      excessCredit: 0,
    },
    advances,
    credits: openingCreditRecords(party),
    entries: { contribution: [], advance: [], credit: [] },
    cashIn: 0,
    cashOut: 0,
    txIds: new Set(),
  };
}

function creditAvailable(record) {
  return sub(record.original, add(record.used, record.refunded));
}

function creditTotals(acc) {
  const byType = { excess_contribution: 0, excess_advance_return: 0, other_approved: 0 };
  for (const record of acc.credits) {
    byType[record.type] = add(byType[record.type] || 0, creditAvailable(record));
  }
  return byType;
}

/** Applies `amount` against credits of one type, oldest first. Returns the amount applied. */
function consumeCredits(acc, type, amount, field) {
  let remaining = round2(amount);
  for (const record of acc.credits) {
    if (record.type !== type || toPaise(remaining) <= 0) continue;
    const available = creditAvailable(record);
    if (toPaise(available) <= 0) continue;
    const take = minMoney(available, remaining);
    record[field] = add(record[field], take);
    remaining = sub(remaining, take);
  }
  return sub(amount, remaining);
}

/** Applies a return to advances: the referenced one first, then oldest first. */
function applyAdvanceReturn(acc, amount, advanceRef) {
  let remaining = round2(amount);
  const ordered = [...acc.advances].sort((a, b) =>
    a.id === advanceRef ? -1 : b.id === advanceRef ? 1 : 0
  );
  for (const adv of ordered) {
    if (toPaise(remaining) <= 0) break;
    const open = sub(adv.given, adv.returned);
    if (toPaise(open) <= 0) continue;
    const take = minMoney(open, remaining);
    adv.returned = add(adv.returned, take);
    remaining = sub(remaining, take);
  }
  return sub(amount, remaining); // applied to advances; the rest is excess
}

function txLabel(t) {
  return t.voucherNo || t.id;
}

/* ------------------------------------------------------------------ */
/* The engine                                                          */
/* ------------------------------------------------------------------ */

/**
 * @param {object} state  finance state (parties, groups, transactions, settlements, config)
 * @param {object} [options]
 * @param {string} [options.asOn]  ISO date; ignore records dated after it
 */
export function computeBooks(state, options = {}) {
  const asOn = options.asOn || null;
  const within = (t) => !asOn || (t.date || '') <= asOn;

  const parties = state.parties || [];
  const groups = state.groups || [];
  const transactions = (state.transactions || []).filter(within).sort(compareTx);
  const config = state.config || {};

  const accs = new Map(parties.map((p) => [p.id, newAccumulator(p)]));
  const groupCharges = new Map();
  const groupPools = new Map(); // groupId -> [{txId, amount}]
  const suspense = []; // contribution receipts with an unallocated remainder and no group
  const warnings = [];

  /* ---- Company cash book: every posted cash record, reversals included ---- */
  const openingCash = round2(config.openingCash || 0);
  let running = openingCash;
  const cashBook = [];
  for (const t of transactions) {
    if (!isPosted(t) || !isCash(t)) continue;
    const cashIn = t.direction === 'in' ? round2(t.amount) : 0;
    const cashOut = t.direction === 'out' ? round2(t.amount) : 0;
    running = sub(add(running, cashIn), cashOut);
    cashBook.push({ tx: t, cashIn, cashOut, balance: running });
  }
  const cashReceived = sum(cashBook, (e) => e.cashIn);
  const cashPaid = sum(cashBook, (e) => e.cashOut);

  /* ---- Party ledgers: posted records that were not reversed ---- */
  for (const t of transactions) {
    if (!isLedgerEffective(t)) continue;

    if (t.kind === TX_KIND.CONTRIBUTION_DUE && t.groupId && allocationsOf(t).length === 0) {
      groupCharges.set(t.groupId, add(groupCharges.get(t.groupId) || 0, t.amount));
      continue;
    }

    if (t.kind === TX_KIND.CASH_IN && t.category === 'contribution') {
      const remainder = unallocatedOf(t);
      if (toPaise(remainder) > 0) {
        const group = t.groupId ? groups.find((g) => g.id === t.groupId) : null;
        if (group && group.type === 'financial') {
          const list = groupPools.get(group.id) || [];
          list.push({ txId: t.id, voucherNo: t.voucherNo, date: t.date, amount: remainder });
          groupPools.set(group.id, list);
        } else {
          suspense.push({ txId: t.id, voucherNo: t.voucherNo, date: t.date, amount: remainder, groupId: t.groupId || null });
        }
      }
    }

    allocationsOf(t).forEach((a, index) => {
      const acc = accs.get(a.partyId);
      if (!acc) {
        warnings.push(`${txLabel(t)} refers to a missing party (${a.partyId}).`);
        return;
      }
      const amount = round2(a.amount);
      if (toPaise(amount) <= 0) return;
      acc.txIds.add(t.id);
      const base = {
        txId: t.id,
        voucherNo: t.voucherNo,
        date: t.date,
        time: t.time || '',
        description: t.description || '',
        status: t.status,
      };

      if (t.kind === TX_KIND.CASH_IN) acc.cashIn = add(acc.cashIn, amount);
      if (t.kind === TX_KIND.CASH_OUT) acc.cashOut = add(acc.cashOut, amount);

      if (t.kind === TX_KIND.CONTRIBUTION_DUE) {
        const c = acc.contribution;
        c.charges = add(c.charges, amount);
        // A new charge is first met from any excess-contribution credit only
        // when an Admin approves an adjustment, never automatically.
        c.outstanding = add(c.outstanding, amount);
        acc.entries.contribution.push({ ...base, kind: 'charge', charge: amount, received: 0, adjustment: 0, creditCreated: 0, remaining: c.outstanding });
        return;
      }

      if (t.kind === TX_KIND.CASH_IN && t.category === 'contribution') {
        const c = acc.contribution;
        const applied = minMoney(maxMoney(c.outstanding, 0), amount);
        const excess = sub(amount, applied);
        c.received = add(c.received, amount);
        c.applied = add(c.applied, applied);
        c.outstanding = sub(c.outstanding, applied);
        if (toPaise(excess) > 0) {
          c.creditCreated = add(c.creditCreated, excess);
          acc.credits.push({
            id: `cc-${t.id}-${index}`,
            partyId: acc.party.id,
            type: 'excess_contribution',
            sourceTxId: t.id,
            sourceLabel: t.voucherNo,
            date: t.date,
            original: excess,
            used: 0,
            refunded: 0,
          });
          acc.entries.credit.push({ ...base, kind: 'created', type: 'excess_contribution', amount: excess });
        }
        acc.entries.contribution.push({ ...base, kind: 'received', charge: 0, received: amount, adjustment: 0, creditCreated: excess, remaining: c.outstanding });
        return;
      }

      if (t.kind === TX_KIND.CASH_IN && t.category === 'advance_return') {
        const adv = acc.advance;
        const applied = applyAdvanceReturn(acc, amount, a.advanceRef);
        const excess = sub(amount, applied);
        adv.returned = add(adv.returned, amount);
        adv.applied = add(adv.applied, applied);
        adv.outstanding = sub(adv.outstanding, applied);
        if (toPaise(excess) > 0) {
          adv.excessCredit = add(adv.excessCredit, excess);
          acc.credits.push({
            id: `arc-${t.id}-${index}`,
            partyId: acc.party.id,
            type: 'excess_advance_return',
            sourceTxId: t.id,
            sourceLabel: t.voucherNo,
            date: t.date,
            original: excess,
            used: 0,
            refunded: 0,
          });
          acc.entries.credit.push({ ...base, kind: 'created', type: 'excess_advance_return', amount: excess });
        }
        acc.entries.advance.push({ ...base, kind: 'return', given: 0, returned: amount, applied, excessCredit: excess, outstanding: adv.outstanding });
        return;
      }

      if (t.kind === TX_KIND.CASH_OUT && t.category === 'advance') {
        const adv = acc.advance;
        adv.given = add(adv.given, amount);
        adv.outstanding = add(adv.outstanding, amount);
        acc.advances.push({
          id: `${t.id}:${index}`,
          partyId: acc.party.id,
          txId: t.id,
          voucherNo: t.voucherNo,
          date: t.date,
          purpose: a.purpose || t.purpose || '',
          given: amount,
          returned: 0,
          expectedReturnDate: a.expectedReturnDate || t.expectedReturnDate || '',
        });
        acc.entries.advance.push({ ...base, kind: 'given', given: amount, returned: 0, applied: 0, excessCredit: 0, outstanding: adv.outstanding });
        return;
      }

      if (t.kind === TX_KIND.CASH_OUT && (t.category === 'refund' || t.category === 'settlement')) {
        const type = a.creditType || t.creditType || 'excess_contribution';
        const applied = consumeCredits(acc, type, amount, 'refunded');
        if (toPaise(applied) < toPaise(amount)) {
          warnings.push(`${txLabel(t)} refunds more ${type.replace(/_/g, ' ')} credit than ${acc.party.name} had available.`);
        }
        acc.entries.credit.push({ ...base, kind: 'refunded', type, amount });
        return;
      }

      if (t.kind === TX_KIND.ADJUSTMENT) {
        if (t.category === 'other_credit') {
          acc.credits.push({
            id: `oc-${t.id}-${index}`,
            partyId: acc.party.id,
            type: 'other_approved',
            sourceTxId: t.id,
            sourceLabel: t.voucherNo,
            date: t.date,
            original: amount,
            used: 0,
            refunded: 0,
          });
          acc.entries.credit.push({ ...base, kind: 'created', type: 'other_approved', amount });
          return;
        }
        if (t.category === 'credit_use') {
          // Same-party only: a credit of this party settles this party's balance.
          const fromType = a.fromCredit || 'excess_contribution';
          const used = consumeCredits(acc, fromType, amount, 'used');
          acc.entries.credit.push({ ...base, kind: 'used', type: fromType, amount: used });
          if (a.toLedger === 'advance') {
            const adv = acc.advance;
            const applied = applyAdvanceReturn(acc, used, null);
            adv.applied = add(adv.applied, applied);
            adv.outstanding = sub(adv.outstanding, applied);
            acc.entries.advance.push({ ...base, kind: 'adjustment', given: 0, returned: 0, applied, excessCredit: 0, outstanding: adv.outstanding });
          } else {
            const c = acc.contribution;
            const applied = minMoney(maxMoney(c.outstanding, 0), used);
            c.adjustments = add(c.adjustments, applied);
            c.outstanding = sub(c.outstanding, applied);
            acc.entries.contribution.push({ ...base, kind: 'adjustment', charge: 0, received: 0, adjustment: applied, creditCreated: 0, remaining: c.outstanding });
          }
          return;
        }
        if (t.category === 'advance_writeoff') {
          const adv = acc.advance;
          const applied = applyAdvanceReturn(acc, amount, a.advanceRef);
          adv.writtenOff = add(adv.writtenOff, applied);
          adv.outstanding = sub(adv.outstanding, applied);
          acc.entries.advance.push({ ...base, kind: 'writeoff', given: 0, returned: 0, applied, excessCredit: 0, outstanding: adv.outstanding });
          return;
        }
      }
    });
  }

  /* ---- Per-party summaries ---- */
  const partySummaries = new Map();
  for (const [id, acc] of accs) {
    const credits = creditTotals(acc);
    const advances = acc.advances.map((adv) => ({
      ...adv,
      outstanding: sub(adv.given, adv.returned),
      status: toPaise(sub(adv.given, adv.returned)) <= 0 ? 'Recovered' : toPaise(adv.returned) > 0 ? 'Partly recovered' : 'Outstanding',
    }));
    const creditRecords = acc.credits.map((record) => {
      const available = creditAvailable(record);
      return {
        ...record,
        available,
        status: toPaise(available) <= 0 ? (toPaise(record.refunded) > 0 ? 'Refunded' : 'Used') : 'Available',
      };
    });
    partySummaries.set(id, {
      party: acc.party,
      contribution: { ...acc.contribution },
      advance: { ...acc.advance },
      advances,
      credits: creditRecords,
      creditTotals: credits,
      totalCredit: add(credits.excess_contribution, credits.excess_advance_return, credits.other_approved),
      entries: acc.entries,
      cashIn: acc.cashIn,
      cashOut: acc.cashOut,
      txIds: [...acc.txIds],
      groupId: acc.party.groupId || null,
    });
  }

  /* ---- Groups ---- */
  const groupSummaries = new Map();
  for (const group of groups) {
    const members = parties.filter((p) => p.groupId === group.id);
    const memberOutstanding = sum(members, (p) => partySummaries.get(p.id)?.contribution.outstanding || 0);
    const pools = groupPools.get(group.id) || [];
    const poolTotal = sum(pools, (x) => x.amount);
    const charges = groupCharges.get(group.id) || 0;
    const openingDue = group.type === 'financial' ? round2(group.openingDue || 0) : 0;
    const before = add(memberOutstanding, openingDue, charges);
    const outstanding = group.type === 'financial' ? maxMoney(0, sub(before, poolTotal)) : memberOutstanding;
    groupSummaries.set(group.id, {
      group,
      memberIds: members.map((p) => p.id),
      openingDue,
      charges,
      memberOutstanding,
      unallocatedPool: poolTotal,
      pools,
      excessPool: group.type === 'financial' ? maxMoney(0, sub(poolTotal, before)) : 0,
      outstanding,
    });
  }

  /* ---- Totals ---- */
  const financialGroupIds = new Set(groups.filter((g) => g.type === 'financial').map((g) => g.id));
  let grossContributionReceivable = 0;
  for (const summary of partySummaries.values()) {
    if (summary.groupId && financialGroupIds.has(summary.groupId)) continue;
    grossContributionReceivable = add(grossContributionReceivable, maxMoney(summary.contribution.outstanding, 0));
  }
  for (const summary of groupSummaries.values()) {
    if (summary.group.type === 'financial') {
      grossContributionReceivable = add(grossContributionReceivable, summary.outstanding);
    }
  }

  const allSummaries = [...partySummaries.values()];
  const contributionCredits = sum(allSummaries, (s) => s.creditTotals.excess_contribution);
  const advanceReturnCredits = sum(allSummaries, (s) => s.creditTotals.excess_advance_return);
  const otherCredits = sum(allSummaries, (s) => s.creditTotals.other_approved);
  const outstandingAdvances = sum(allSummaries, (s) => maxMoney(s.advance.outstanding, 0));
  const groupPoolTotal = sum([...groupSummaries.values()], (g) => g.unallocatedPool);
  const suspenseTotal = sum(suspense, (x) => x.amount);

  const settlements = state.settlements || [];

  const totals = {
    openingCash,
    cashReceived,
    cashPaid,
    currentCash: sub(add(openingCash, cashReceived), cashPaid),
    grossContributionReceivable,
    contributionCredits,
    netContributionReceivable: sub(grossContributionReceivable, contributionCredits),
    outstandingAdvances,
    advanceReturnCredits,
    otherCredits,
    totalCredits: add(contributionCredits, advanceReturnCredits, otherCredits),
    unallocatedReceipts: add(groupPoolTotal, suspenseTotal),
    groupPoolTotal,
    suspenseTotal,
    pendingSettlements: settlements.filter((s) => OPEN_SETTLEMENT_STATUSES.includes(s.status)).length,
    activeParties: parties.filter((p) => p.status !== 'Inactive').length,
    totalGroups: groups.length,
  };

  return {
    asOn,
    totals,
    cashBook,
    parties: partySummaries,
    groups: groupSummaries,
    suspense,
    warnings,
    transactions,
  };
}

/* ------------------------------------------------------------------ */
/* Period helpers                                                      */
/* ------------------------------------------------------------------ */

/** Cash totals for posted cash records dated within [from, to]. */
export function cashForPeriod(books, from, to) {
  const inside = books.cashBook.filter((e) => (!from || e.tx.date >= from) && (!to || e.tx.date <= to));
  const before = books.cashBook.filter((e) => from && e.tx.date < from);
  const opening = before.length ? before[before.length - 1].balance : books.totals.openingCash;
  const received = sum(inside, (e) => e.cashIn);
  const paid = sum(inside, (e) => e.cashOut);
  return { opening, received, paid, closing: sub(add(opening, received), paid), entries: inside, count: inside.length };
}

/** One row per calendar day with opening, receipts, payments and closing. */
export function dailyCashSummary(books, from, to) {
  const days = new Map();
  let balance = books.totals.openingCash;
  for (const e of books.cashBook) {
    const day = e.tx.date;
    if (!days.has(day)) days.set(day, { date: day, opening: balance, received: 0, paid: 0, closing: balance, count: 0 });
    const row = days.get(day);
    row.received = add(row.received, e.cashIn);
    row.paid = add(row.paid, e.cashOut);
    row.closing = e.balance;
    row.count += 1;
    balance = e.balance;
  }
  return [...days.values()].filter((d) => (!from || d.date >= from) && (!to || d.date <= to));
}

/**
 * A ledger's entries within a date range, with the balance carried in from
 * before the range as an opening row.
 */
export function ledgerForPeriod(summary, ledger, from, to) {
  const all = summary.entries[ledger] || [];
  const balanceOf = (e) => (ledger === 'contribution' ? e.remaining : ledger === 'advance' ? e.outstanding : null);
  const opening =
    ledger === 'contribution' ? summary.contribution.opening : ledger === 'advance' ? summary.advance.opening : 0;
  let carried = opening;
  const rows = [];
  for (const e of all) {
    if (from && e.date < from) {
      const b = balanceOf(e);
      if (b !== null) carried = b;
      continue;
    }
    if (to && e.date > to) continue;
    rows.push(e);
  }
  const closing = rows.length && balanceOf(rows[rows.length - 1]) !== null ? balanceOf(rows[rows.length - 1]) : carried;
  return { opening: carried, rows, closing };
}

/* ------------------------------------------------------------------ */
/* Settlement                                                          */
/* ------------------------------------------------------------------ */

/**
 * A party's settlement position. Every category stays separate; the net
 * figure is shown only as information, with the formula, and nothing is
 * offset automatically.
 */
export function calculateSettlement(books, partyId) {
  const s = books.parties.get(partyId);
  if (!s) return null;
  const contributionReceivable = maxMoney(s.contribution.outstanding, 0);
  const advanceReceivable = maxMoney(s.advance.outstanding, 0);
  const contributionCredit = s.creditTotals.excess_contribution;
  const advanceReturnCredit = s.creditTotals.excess_advance_return;
  const otherCredit = s.creditTotals.other_approved;
  const amountToCollect = add(contributionReceivable, advanceReceivable);
  const amountToPay = add(contributionCredit, advanceReturnCredit, otherCredit);
  return {
    partyId,
    contributionReceivable,
    advanceReceivable,
    contributionCredit,
    advanceReturnCredit,
    otherCredit,
    amountToCollect,
    amountToPay,
    informationalNet: sub(amountToCollect, amountToPay),
    netFormula:
      'Contribution receivable + Advance receivable − Contribution credit − Advance return credit − Other credit',
    isSettled: toPaise(amountToCollect) === 0 && toPaise(amountToPay) === 0,
  };
}

/** Cash collected and paid against a settlement, from its linked records. */
export function settlementProgress(state, settlement) {
  const linked = (state.transactions || []).filter(
    (t) => t.settlementId === settlement.id && isLedgerEffective(t)
  );
  const collected = sum(linked.filter((t) => t.direction === 'in'), (t) => t.amount);
  const paid = sum(linked.filter((t) => t.direction === 'out'), (t) => t.amount);
  return { linked, collected, paid };
}
