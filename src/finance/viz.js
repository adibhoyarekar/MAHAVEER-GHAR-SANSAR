/**
 * Turns the books into data for diagrams and charts. Everything here is
 * derived from posted records and the engine's balances; no value is typed
 * in or estimated. Reversed records and their reversals are left out of
 * flows because together they net to zero.
 */

import { add, sub, sum, maxMoney, toPaise } from './money.js';
import { allocationsOf, calculateSettlement, isLedgerEffective, unallocatedOf } from './engine.js';
import { CATEGORY_LABELS, monthKey } from './format.js';

export const FLOW_STYLES = {
  // Money in is always "Received" and money out is always "We give them".
  contribution: { label: 'Received', color: '#047857', dash: '' },
  advance_return: { label: 'Received', color: '#047857', dash: '' },
  other_in: { label: 'Received', color: '#047857', dash: '' },
  advance: { label: 'We give them', color: '#B91C1C', dash: '' },
  expense: { label: 'We give them', color: '#B91C1C', dash: '' },
  refund: { label: 'We give them', color: '#B91C1C', dash: '' },
  settlement: { label: 'We give them', color: '#B91C1C', dash: '' },
  other_out: { label: 'We give them', color: '#B91C1C', dash: '' },
};
export const FLOWS_IN = ['contribution', 'advance_return', 'other_in'];
export const FLOWS_OUT = ['advance', 'expense', 'refund', 'settlement', 'other_out'];

export function flowKey(t) {
  if (t.direction === 'in') {
    if (t.category === 'contribution') return 'contribution';
    if (t.category === 'advance_return') return 'advance_return';
    return 'other_in';
  }
  if (t.category === 'advance') return 'advance';
  if (t.category === 'expense') return 'expense';
  if (t.category === 'refund') return 'refund';
  if (t.category === 'settlement') return 'settlement';
  return 'other_out';
}

export function inRange(t, filters = {}) {
  if (filters.from && t.date < filters.from) return false;
  if (filters.to && t.date > filters.to) return false;
  return true;
}

/** Posted, unreversed cash records within the filters. */
export function cashRecords(state, filters = {}) {
  return (state.transactions || []).filter(
    (t) => isLedgerEffective(t) && (t.direction === 'in' || t.direction === 'out') && inRange(t, filters)
  );
}

/**
 * Splits each cash record into the pieces that touch a counterparty: one
 * piece per party allocation, a group-pool piece for an unallocated group
 * receipt, or a company piece (expense, other). Pieces of one record always
 * add up to the record amount, so totals reconcile with the cash book.
 */
export function cashPieces(state, filters = {}) {
  const parties = new Map((state.parties || []).map((p) => [p.id, p]));
  const groups = new Map((state.groups || []).map((g) => [g.id, g]));
  const partyFilter = filters.partyIds && filters.partyIds.length ? new Set(filters.partyIds) : null;
  const categoryFilter = filters.categories && filters.categories.length ? new Set(filters.categories) : null;
  const pieces = [];
  for (const t of cashRecords(state, filters)) {
    const key = flowKey(t);
    if (categoryFilter && !categoryFilter.has(key)) continue;
    const base = { txId: t.id, voucherNo: t.voucherNo, date: t.date, time: t.time, direction: t.direction, flow: key, description: t.description };
    for (const a of allocationsOf(t)) {
      const party = parties.get(a.partyId);
      if (partyFilter && !partyFilter.has(a.partyId)) continue;
      pieces.push({ ...base, nodeId: `party:${a.partyId}`, nodeLabel: party ? party.name : 'Unknown party', partyId: a.partyId, amount: a.amount });
    }
    const rest = t.direction === 'in' ? unallocatedOf(t) : sub(t.amount, sum(allocationsOf(t), (a) => a.amount));
    if (toPaise(rest) > 0) {
      if (t.groupId && groups.get(t.groupId)) {
        const g = groups.get(t.groupId);
        const members = (state.parties || []).filter((p) => p.groupId === g.id).map((p) => p.id);
        if (partyFilter && !members.some((id) => partyFilter.has(id))) continue;
        pieces.push({ ...base, nodeId: `group:${g.id}`, nodeLabel: `${g.name} (unallocated)`, groupId: g.id, amount: rest, pending: true });
      } else {
        if (partyFilter) continue;
        const label = t.direction === 'in' ? (t.category === 'contribution' ? 'Unallocated receipts' : 'Other receipts') : t.expenseCategory || t.payeeName || CATEGORY_LABELS[t.category] || 'Company payment';
        pieces.push({ ...base, nodeId: `${t.direction === 'in' ? 'src' : 'dst'}:${label}`, nodeLabel: label, amount: rest });
      }
    }
  }
  return pieces;
}

/**
 * Money-flow diagram data: Company Cash in the centre, one node per
 * counterparty, one edge per counterparty + category + direction.
 */
export function generateCashFlowData(state, books, filters = {}) {
  const pieces = cashPieces(state, filters);
  const nodes = new Map();
  const edges = new Map();
  for (const p of pieces) {
    if (!nodes.has(p.nodeId)) {
      nodes.set(p.nodeId, { id: p.nodeId, label: p.nodeLabel, partyId: p.partyId || null, groupId: p.groupId || null, cashIn: 0, cashOut: 0, pending: Boolean(p.pending) });
    }
    const n = nodes.get(p.nodeId);
    if (p.direction === 'in') n.cashIn = add(n.cashIn, p.amount);
    else n.cashOut = add(n.cashOut, p.amount);
    const ek = `${p.nodeId}|${p.flow}`;
    if (!edges.has(ek)) edges.set(ek, { id: ek, nodeId: p.nodeId, flow: p.flow, direction: p.direction, amount: 0, txIds: [] });
    const e = edges.get(ek);
    e.amount = add(e.amount, p.amount);
    if (!e.txIds.includes(p.txId)) e.txIds.push(p.txId);
  }
  for (const n of nodes.values()) {
    if (n.partyId) {
      const s = books.parties.get(n.partyId);
      if (s) {
        n.contributionOutstanding = maxMoney(s.contribution.outstanding, 0);
        n.advanceOutstanding = maxMoney(s.advance.outstanding, 0);
        n.credit = s.totalCredit;
      }
    }
    if (n.groupId) {
      const g = books.groups.get(n.groupId);
      if (g) n.groupOutstanding = g.outstanding;
    }
  }
  const totalIn = sum(pieces.filter((p) => p.direction === 'in'), (p) => p.amount);
  const totalOut = sum(pieces.filter((p) => p.direction === 'out'), (p) => p.amount);
  return { nodes: [...nodes.values()], edges: [...edges.values()], totalIn, totalOut, pieces };
}

/**
 * Sankey data: sources → Company Cash → destinations. Opening cash is a
 * source and closing cash a destination, so both sides balance.
 */
export function generateSankeyData(state, books, filters = {}) {
  const flow = generateCashFlowData(state, books, filters);
  const partyFiltered = filters.partyIds && filters.partyIds.length;
  let opening = 0;
  if (!partyFiltered && !(filters.categories && filters.categories.length)) {
    const before = books.cashBook.filter((e) => filters.from && e.tx.date < filters.from);
    opening = before.length ? before[before.length - 1].balance : books.totals.openingCash;
  }
  const sources = flow.edges
    .filter((e) => e.direction === 'in')
    .map((e) => ({ id: e.id, label: flow.nodes.find((n) => n.id === e.nodeId).label, flow: e.flow, amount: e.amount, txIds: e.txIds, nodeId: e.nodeId }));
  const targets = flow.edges
    .filter((e) => e.direction === 'out')
    .map((e) => ({ id: e.id, label: flow.nodes.find((n) => n.id === e.nodeId).label, flow: e.flow, amount: e.amount, txIds: e.txIds, nodeId: e.nodeId }));
  if (toPaise(opening) > 0) sources.unshift({ id: 'opening', label: 'Opening cash', flow: 'opening', amount: opening, txIds: [] });
  const inTotal = sum(sources, (s) => s.amount);
  const outTotal = sum(targets, (t) => t.amount);
  const closing = sub(inTotal, outTotal);
  if (!partyFiltered && toPaise(closing) > 0) targets.push({ id: 'closing', label: 'Cash still in hand', flow: 'closing', amount: closing, txIds: [] });
  sources.sort((a, b) => b.amount - a.amount);
  targets.sort((a, b) => b.amount - a.amount);
  return { sources, targets, totalIn: flow.totalIn, totalOut: flow.totalOut, opening, closing };
}

/** Bucket start for daily / weekly / monthly waterfalls. */
function bucketOf(date, period) {
  if (period === 'monthly') return date.slice(0, 7);
  if (period === 'weekly') {
    const d = new Date(`${date}T00:00:00`);
    const day = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - day);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  return date;
}

/**
 * Waterfall: opening, then receipts and payments per period, then closing.
 * `period` = 'voucher' gives one bar per record.
 */
export function generateWaterfallData(books, filters = {}, period = 'daily') {
  const before = books.cashBook.filter((e) => filters.from && e.tx.date < filters.from);
  const opening = before.length ? before[before.length - 1].balance : books.totals.openingCash;
  const inside = books.cashBook.filter((e) => inRange(e.tx, filters));
  const bars = [{ id: 'opening', label: 'Opening', kind: 'total', amount: opening, start: 0, end: opening, txIds: [] }];
  let running = opening;
  if (period === 'voucher') {
    for (const e of inside) {
      const delta = e.cashIn ? e.cashIn : -e.cashOut;
      bars.push({ id: e.tx.id, label: e.tx.voucherNo, kind: e.cashIn ? 'in' : 'out', amount: Math.abs(delta), start: running, end: add(running, delta), txIds: [e.tx.id], date: e.tx.date });
      running = add(running, delta);
    }
  } else {
    const buckets = new Map();
    for (const e of inside) {
      const key = bucketOf(e.tx.date, period);
      if (!buckets.has(key)) buckets.set(key, { in: 0, out: 0, inIds: [], outIds: [] });
      const b = buckets.get(key);
      if (e.cashIn) {
        b.in = add(b.in, e.cashIn);
        b.inIds.push(e.tx.id);
      } else {
        b.out = add(b.out, e.cashOut);
        b.outIds.push(e.tx.id);
      }
    }
    for (const [key, b] of buckets) {
      if (toPaise(b.in) > 0) {
        bars.push({ id: `${key}-in`, label: key, kind: 'in', amount: b.in, start: running, end: add(running, b.in), txIds: b.inIds, date: key });
        running = add(running, b.in);
      }
      if (toPaise(b.out) > 0) {
        bars.push({ id: `${key}-out`, label: key, kind: 'out', amount: b.out, start: running, end: sub(running, b.out), txIds: b.outIds, date: key });
        running = sub(running, b.out);
      }
    }
  }
  bars.push({ id: 'closing', label: 'Closing', kind: 'total', amount: running, start: 0, end: running, txIds: [] });
  return { opening, closing: running, bars };
}

/** Chronological events for the timeline. */
export function generateTimeline(state, filters = {}) {
  const parties = new Map((state.parties || []).map((p) => [p.id, p]));
  const groups = new Map((state.groups || []).map((g) => [g.id, g]));
  const partyFilter = filters.partyIds && filters.partyIds.length ? new Set(filters.partyIds) : null;
  const includeNonCash = filters.includeNonCash !== false;
  const events = [];
  for (const t of state.transactions || []) {
    if (t.status !== 'Posted' || !inRange(t, filters)) continue;
    if (!includeNonCash && !t.direction) continue;
    const ids = allocationsOf(t).map((a) => a.partyId);
    if (partyFilter && !ids.some((id) => partyFilter.has(id)) && !(t.groupId && [...partyFilter].some((id) => parties.get(id)?.groupId === t.groupId))) continue;
    const who = ids.length
      ? ids.map((id) => parties.get(id)?.name || 'Unknown').join(', ')
      : t.groupId
        ? `${groups.get(t.groupId)?.name || 'Group'} (unallocated)`
        : t.payeeName || t.expenseCategory || 'Company';
    events.push({
      id: t.id,
      date: t.date,
      time: t.time || '',
      seq: t.seq,
      party: who,
      category: CATEGORY_LABELS[t.category] || t.category,
      direction: t.direction,
      kind: t.kind,
      amount: t.amount,
      description: t.description,
      voucherNo: t.voucherNo,
      reversed: Boolean(t.reversedBy),
      reversal: Boolean(t.reversalOf),
    });
  }
  events.sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1));
  return events;
}

/** Monthly cash in and out, optionally for some parties only. */
export function monthlyCash(state, filters = {}) {
  const months = new Map();
  for (const p of cashPieces(state, filters)) {
    const key = monthKey(p.date);
    if (!months.has(key)) months.set(key, { month: key, cashIn: 0, cashOut: 0 });
    const m = months.get(key);
    if (p.direction === 'in') m.cashIn = add(m.cashIn, p.amount);
    else m.cashOut = add(m.cashOut, p.amount);
  }
  return [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
}

/** Running cash balance by day. */
export function cashBalanceSeries(books, filters = {}) {
  const byDay = new Map();
  for (const e of books.cashBook) {
    if (!inRange(e.tx, filters)) continue;
    byDay.set(e.tx.date, e.balance);
  }
  return [...byDay.entries()].map(([date, balance]) => ({ date, balance }));
}

/** Everything a single party's visual dashboard needs. */
export function generatePartyVisualizationData(state, books, partyId, filters = {}) {
  const s = books.parties.get(partyId);
  if (!s) return null;
  const f = { ...filters, partyIds: [partyId] };
  const pieces = cashPieces(state, f);
  const sumFlow = (flow) => sum(pieces.filter((p) => p.flow === flow), (p) => p.amount);
  return {
    summary: {
      openingContributionDue: s.contribution.opening,
      contributionCharges: s.contribution.charges,
      contributionPaid: s.contribution.received,
      contributionApplied: s.contribution.applied,
      contributionAdjusted: s.contribution.adjustments,
      contributionOutstanding: maxMoney(s.contribution.outstanding, 0),
      openingAdvance: s.advance.opening,
      advanceReceived: s.advance.given,
      advanceReturned: s.advance.returned,
      advanceApplied: s.advance.applied,
      advanceWrittenOff: s.advance.writtenOff,
      advanceOutstanding: maxMoney(s.advance.outstanding, 0),
      contributionCredit: s.creditTotals.excess_contribution,
      advanceReturnCredit: s.creditTotals.excess_advance_return,
      otherCredit: s.creditTotals.other_approved,
      totalCredit: s.totalCredit,
    },
    flows: {
      contributionIn: sumFlow('contribution'),
      advanceOut: sumFlow('advance'),
      advanceReturnIn: sumFlow('advance_return'),
      refundsOut: add(sumFlow('refund'), sumFlow('settlement')),
      otherIn: sumFlow('other_in'),
      otherOut: add(sumFlow('expense'), sumFlow('other_out')),
    },
    settlement: calculateSettlement(books, partyId),
    advances: s.advances,
    credits: s.credits,
    monthly: monthlyCash(state, f),
    timeline: generateTimeline(state, f),
    flow: generateCashFlowData(state, books, f),
  };
}

/**
 * A combined view of any set of parties. Each record is counted once: a
 * combined receipt split between two selected parties appears as two
 * pieces that add up to the one receipt. A financial group's unallocated
 * pool is included once when the selection is that group.
 */
export function generateGroupVisualizationData(state, books, partyIds, filters = {}, { groupId = null } = {}) {
  const ids = partyIds.filter((id) => books.parties.has(id));
  const members = ids.map((id) => {
    const s = books.parties.get(id);
    return {
      partyId: id,
      name: s.party.name,
      code: s.party.code,
      contributionDue: add(s.contribution.opening, s.contribution.charges),
      paid: s.contribution.received,
      outstanding: maxMoney(s.contribution.outstanding, 0),
      advanceGiven: add(s.advance.opening, s.advance.given),
      returned: s.advance.returned,
      advanceOutstanding: maxMoney(s.advance.outstanding, 0),
      credit: s.totalCredit,
      settlement: calculateSettlement(books, id),
    };
  });
  const f = { ...filters, partyIds: ids };
  // A group's unallocated pool belongs to the selection only when the
  // selection is that group, or covers every one of its members.
  const selected = new Set(ids);
  const coveredGroups = new Set(
    (state.groups || [])
      .filter((grp) => {
        if (grp.id === groupId) return true;
        const memberIds = (state.parties || []).filter((p) => p.groupId === grp.id).map((p) => p.id);
        return memberIds.length > 0 && memberIds.every((id) => selected.has(id));
      })
      .map((grp) => grp.id)
  );
  const allPieces = cashPieces(state, f);
  const pieces = allPieces.filter((p) => !p.groupId || coveredGroups.has(p.groupId));
  const excludedPools = allPieces.filter((p) => p.groupId && !coveredGroups.has(p.groupId));
  const pools = [...coveredGroups].map((id) => books.groups.get(id)).filter(Boolean);
  const memberOutstanding = sum(members, (m) => m.outstanding);
  const summary = {
    count: members.length,
    openingContribution: sum(ids, (id) => books.parties.get(id).contribution.opening),
    contributionCharges: sum(ids, (id) => books.parties.get(id).contribution.charges),
    contributionsReceived: sum(members, (m) => m.paid),
    grossOutstanding: pools.length
      ? add(
          sum(members.filter((m) => !pools.some((pg) => pg.memberIds.includes(m.partyId))), (m) => m.outstanding),
          sum(pools.filter((pg) => pg.group.type === 'financial'), (pg) => pg.outstanding),
          sum(pools.filter((pg) => pg.group.type !== 'financial'), (pg) => pg.memberOutstanding)
        )
      : memberOutstanding,
    memberOutstanding,
    groupPool: sum(pools, (pg) => pg.unallocatedPool),
    excludedPool: sum(excludedPools, (p) => p.amount),
    advancesGiven: sum(members, (m) => m.advanceGiven),
    advancesReturned: sum(members, (m) => m.returned),
    outstandingAdvances: sum(members, (m) => m.advanceOutstanding),
    totalCredits: sum(members, (m) => m.credit),
    cashReceived: sum(pieces.filter((p) => p.direction === 'in'), (p) => p.amount),
    cashPaid: sum(pieces.filter((p) => p.direction === 'out'), (p) => p.amount),
  };
  const nodes = new Map();
  const edges = new Map();
  for (const p of pieces) {
    if (!nodes.has(p.nodeId)) nodes.set(p.nodeId, { id: p.nodeId, label: p.nodeLabel, partyId: p.partyId || null, groupId: p.groupId || null, cashIn: 0, cashOut: 0, pending: Boolean(p.pending) });
    const n = nodes.get(p.nodeId);
    if (p.direction === 'in') n.cashIn = add(n.cashIn, p.amount);
    else n.cashOut = add(n.cashOut, p.amount);
    const ek = `${p.nodeId}|${p.flow}`;
    if (!edges.has(ek)) edges.set(ek, { id: ek, nodeId: p.nodeId, flow: p.flow, direction: p.direction, amount: 0, txIds: [] });
    const e = edges.get(ek);
    e.amount = add(e.amount, p.amount);
    if (!e.txIds.includes(p.txId)) e.txIds.push(p.txId);
  }
  for (const n of nodes.values()) {
    const m = members.find((x) => x.partyId === n.partyId);
    if (m) {
      n.contributionOutstanding = m.outstanding;
      n.advanceOutstanding = m.advanceOutstanding;
      n.credit = m.credit;
    }
    if (n.groupId) n.groupOutstanding = books.groups.get(n.groupId)?.outstanding;
  }
  return {
    members,
    summary,
    flow: { nodes: [...nodes.values()], edges: [...edges.values()], totalIn: summary.cashReceived, totalOut: summary.cashPaid, pieces },
    monthly: monthlyCash(state, f),
    timeline: generateTimeline(state, f),
  };
}
