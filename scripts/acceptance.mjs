/**
 * Accounting acceptance test. Run with: npm run test:accounting
 * Builds the reference scenario through the service and checks every
 * expected figure, then checks the safety rules (no double counting on
 * allocation, reversal nets to zero, no cross-party credit use, etc.).
 */
import assert from 'node:assert/strict';
import { computeBooks, calculateSettlement } from '../src/finance/engine.js';
import { buildDemoState, buildSampleState, DEMO_EXPECTED, SAMPLE_EXPECTED } from '../src/finance/sample.js';
import * as svc from '../src/finance/service.js';

const actor = { name: 'Acceptance Test', email: 'test@example.invalid' };
let passed = 0;
const check = (label, fn) => {
  try { fn(); passed += 1; console.log(`  ok  ${label}`); }
  catch (e) { console.error(`  FAIL ${label}\n       ${e.message}`); process.exitCode = 1; }
};

const { state, ids, groupId } = buildSampleState(actor);
const books = computeBooks(state);
const t = books.totals;

console.log('Sample scenario totals');
for (const [key, value] of Object.entries(SAMPLE_EXPECTED)) {
  check(`${key} = ₹${value}`, () => assert.equal(t[key], value, `got ${t[key]}`));
}

console.log('Per-party checks');
const p = (l) => books.parties.get(ids[l]);
check('F, G, I, J each owe ₹1 advance; H owes nothing', () => {
  for (const l of ['F', 'G', 'I', 'J']) assert.equal(p(l).advance.outstanding, 1, l);
  assert.equal(p('H').advance.outstanding, 0);
});
check('H has ₹4 excess-advance-return credit', () => assert.equal(p('H').creditTotals.excess_advance_return, 4));
check('E has ₹2 contribution credit and ₹0 due', () => {
  assert.equal(p('E').creditTotals.excess_contribution, 2);
  assert.equal(p('E').contribution.outstanding, 0);
});
check('D owes ₹15', () => assert.equal(p('D').contribution.outstanding, 15));
check('Group A-B-C outstanding ₹15 with ₹15 pool', () => {
  const g = books.groups.get(groupId);
  assert.equal(g.unallocatedPool, 15);
  assert.equal(g.outstanding, 15);
});
check('Cash book running balance ends at ₹37', () => assert.equal(books.cashBook.at(-1).balance, 37));

console.log('Safety rules');
const tx1 = state.transactions.find((x) => x.description.startsWith('T1'));
const alloc = svc.allocateGroupReceipt(state, { txId: tx1.id, allocations: [{ partyId: ids.A, amount: 5 }, { partyId: ids.B, amount: 5 }, { partyId: ids.C, amount: 5 }] }, actor);
const after = computeBooks(alloc.state).totals;
check('Allocating the group receipt adds no cash', () => assert.equal(after.currentCash, 37));
check('Allocating keeps gross receivable at ₹30 and clears the pool', () => {
  assert.equal(after.grossContributionReceivable, 30);
  assert.equal(after.unallocatedReceipts, 0);
});
check('A new group/several receipt must be fully split when entered', () => assert.throws(() => svc.createCombinedReceipt(state, { date: '2026-04-01', amount: 10, category: 'contribution', groupId, allocations: [{ partyId: ids.A, amount: 4 }] }, actor)));
check('Over-allocating is refused', () => assert.throws(() => svc.allocateGroupReceipt(alloc.state, { txId: tx1.id, allocations: [{ partyId: ids.A, amount: 1 }] }, actor)));
check('Allocating to a non-member is refused', () => assert.throws(() => svc.allocateGroupReceipt(state, { txId: tx1.id, allocations: [{ partyId: ids.D, amount: 1 }] }, actor)));

const tx3 = state.transactions.find((x) => x.description.startsWith('T3'));
const rev = svc.reverseTransaction(state, { txId: tx3.id, reason: 'Entered twice', date: '2026-04-01' }, actor);
const rb = computeBooks(rev.state);
check('Reversal takes the cash back out (₹27) and keeps both records', () => {
  assert.equal(rb.totals.currentCash, 27);
  assert.equal(rev.state.transactions.length, state.transactions.length + 1);
});
check('Reversal restores D to ₹25 due', () => assert.equal(rb.parties.get(ids.D).contribution.outstanding, 25));
check('A reversed record cannot be reversed again', () => assert.throws(() => svc.reverseTransaction(rev.state, { txId: tx3.id, reason: 'x' }, actor)));
check('Drafts can be discarded but posted records cannot', () => assert.throws(() => svc.discardDraft(state, tx3.id, actor)));

check('Cross-party credit use is refused', () => assert.throws(() => svc.adjustPartyCredit(state, { partyId: ids.E, targetPartyId: ids.D, amount: 1, date: '2026-04-01', reason: 'x' }, actor)));
check('Refund above available credit is refused', () => assert.throws(() => svc.refundPartyCredit(state, { partyId: ids.E, amount: 3, date: '2026-04-01' }, actor)));
const refund = svc.refundPartyCredit(state, { partyId: ids.E, amount: 2, date: '2026-04-01', creditType: 'excess_contribution' }, actor);
check('Refunding E ₹2 leaves cash ₹35 and E credit ₹0', () => {
  const b = computeBooks(refund.state);
  assert.equal(b.totals.currentCash, 35);
  assert.equal(b.parties.get(ids.E).creditTotals.excess_contribution, 0);
});
check('Payment that would make cash negative is refused', () => assert.throws(() => svc.createCashPayment(state, { date: '2026-04-01', amount: 38, category: 'expense', payeeName: 'Shop' }, actor)));
check('Same submission key does not post twice', () => {
  const a = svc.createCashReceipt(state, { date: '2026-04-02', partyId: ids.D, amount: 1, submissionKey: 'k1' }, actor);
  const b = svc.createCashReceipt(a.state, { date: '2026-04-02', partyId: ids.D, amount: 1, submissionKey: 'k1' }, actor);
  assert.equal(b.state.transactions.length, a.state.transactions.length);
});
check('Duplicate party code is refused', () => assert.throws(() => svc.saveParty(state, { code: 'smp-a', name: 'Other' }, actor)));
check('Amounts with three decimals are refused', () => assert.throws(() => svc.createCashReceipt(state, { date: '2026-04-02', partyId: ids.D, amount: '1.005' }, actor)));
check('0.1 + 0.2 style sums stay exact', () => {
  let s = state;
  s = svc.createCashReceipt(s, { date: '2026-04-02', partyId: ids.D, amount: '0.10' }, actor).state;
  s = svc.createCashReceipt(s, { date: '2026-04-02', partyId: ids.D, amount: '0.20' }, actor).state;
  assert.equal(computeBooks(s).totals.currentCash, 37.3);
});

console.log('Settlement');
const sH = calculateSettlement(books, ids.H);
check('H settlement: collect ₹0, pay ₹4, categories separate', () => {
  assert.equal(sH.amountToCollect, 0);
  assert.equal(sH.amountToPay, 4);
  assert.equal(sH.advanceReturnCredit, 4);
});
let ss = svc.createSettlement(state, { partyId: ids.H, date: '2026-04-02' }, actor);
check('Preparing a settlement moves no cash', () => assert.equal(computeBooks(ss.state).totals.currentCash, 37));
check('Paying before approval is refused', () => assert.throws(() => svc.postSettlementPayment(ss.state, { settlementId: ss.record.id, amount: 4, date: '2026-04-02', creditType: 'excess_advance_return' }, actor)));
let st = svc.updateSettlementStatus(ss.state, { settlementId: ss.record.id, status: 'Pending Approval' }, actor).state;
st = svc.updateSettlementStatus(st, { settlementId: ss.record.id, status: 'Approved' }, actor).state;
const paid = svc.postSettlementPayment(st, { settlementId: ss.record.id, amount: 4, date: '2026-04-02', creditType: 'excess_advance_return' }, actor);
check('Settlement payment posts linked cash and marks Settled', () => {
  assert.equal(computeBooks(paid.state).totals.currentCash, 33);
  assert.equal(paid.state.settlements[0].status, 'Settled');
  assert.equal(paid.record.settlementId, ss.record.id);
});

console.log('Cash verification');
const v = svc.recordCashVerification(state, { date: '2026-04-01', counts: { 20: 1, 10: 1, 5: 1, 1: 1 }, reason: 'Short by ₹1' }, actor);
check('A ₹1 shortfall is recorded but does not change cash', () => {
  assert.equal(v.record.difference, -1);
  assert.equal(computeBooks(v.state).totals.currentCash, 37);
});
const adj = svc.approveCashAdjustment(v.state, { verificationId: v.record.id, reason: 'Approved write-down' }, actor);
check('Approved adjustment brings cash to ₹36', () => assert.equal(computeBooks(adj.state).totals.currentCash, 36));
const closed = svc.closeCashDay(state, { date: '2026-04-01' }, actor);
check('Posting on a closed day is refused', () => assert.throws(() => svc.createCashReceipt(closed.state, { date: '2026-04-01', partyId: ids.D, amount: 1 }, actor)));

check('Every operation wrote an audit event with the acting user', () => {
  assert.ok(state.audit.length >= 18);
  assert.ok(state.audit.every((e) => e.user === 'Acceptance Test'));
});


console.log('\nVisualization data');
const viz = await import('../src/finance/viz.js');
const flow = viz.generateCashFlowData(state, books);
check('Whole-company flow: in ₹51, out ₹14', () => { assert.equal(flow.totalIn, 51); assert.equal(flow.totalOut, 14); });
check('A+B+C receipt is one group node of ₹15, no invented party flows', () => {
  const g = flow.nodes.find((n) => n.groupId === groupId);
  assert.equal(g.cashIn, 15);
  for (const l of ['A', 'B', 'C']) assert.ok(!flow.nodes.some((n) => n.partyId === ids[l]), l);
});
const sk = viz.generateSankeyData(state, books);
check('Sankey balances: sources ₹51 = payments ₹14 + cash with us ₹37', () => {
  assert.equal(sk.sources.reduce((a, s) => a + s.amount, 0), 51);
  assert.equal(sk.targets.find((x) => x.id === 'closing').amount, 37);
});
const wf = viz.generateWaterfallData(books, {}, 'voucher');
check('Waterfall: opening ₹0, 7 voucher bars, closing ₹37', () => {
  assert.equal(wf.opening, 0); assert.equal(wf.closing, 37); assert.equal(wf.bars.length, 9);
});
const tl = viz.generateTimeline(state);
check('Timeline lists the 7 cash records in order', () => {
  assert.equal(tl.length, 7);
  assert.deepEqual(tl.map((e) => e.description.slice(0, 2)), ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']);
});
const pg = viz.generatePartyVisualizationData(state, books, ids.G);
check('Party G: ₹5 given, ₹4 returned, ₹1 remaining', () => {
  assert.equal(pg.flows.advanceOut, 5); assert.equal(pg.flows.advanceReturnIn, 4); assert.equal(pg.summary.advanceOutstanding, 1);
});
const abc = viz.generateGroupVisualizationData(state, books, [ids.A, ids.B, ids.C]);
check('Custom A+B+C: due ₹30, received ₹15 (pool), outstanding ₹15', () => {
  assert.equal(abc.summary.openingContribution, 30);
  assert.equal(abc.summary.groupPool, 15);
  assert.equal(abc.summary.cashReceived, 15);
  assert.equal(abc.summary.grossOutstanding, 15);
});
const ab = viz.generateGroupVisualizationData(state, books, [ids.A, ids.B]);
check('Custom A+B (part of group) does not claim the ₹15 pool', () => {
  assert.equal(ab.summary.cashReceived, 0);
  assert.equal(ab.summary.excludedPool, 15);
});
const fj = viz.generateGroupVisualizationData(state, books, ['F', 'G', 'H', 'I', 'J'].map((l) => ids[l]));
check('Custom F–J: advances ₹14 given, ₹14 returned, ₹4 outstanding, ₹4 credit', () => {
  assert.equal(fj.summary.advancesGiven, 14);
  assert.equal(fj.summary.advancesReturned, 14);
  assert.equal(fj.summary.outstandingAdvances, 4);
  assert.equal(fj.summary.totalCredits, 4);
  assert.equal(fj.summary.cashPaid, 14);
  assert.equal(fj.summary.cashReceived, 14);
});
const allocViz = viz.generateCashFlowData(alloc.state, computeBooks(alloc.state));
check('After allocating T1, A/B/C nodes appear at ₹5 each and total stays ₹51', () => {
  assert.equal(allocViz.totalIn, 51);
  for (const l of ['A', 'B', 'C']) assert.equal(allocViz.nodes.find((n) => n.partyId === ids[l]).cashIn, 5);
  assert.ok(!allocViz.nodes.some((n) => n.groupId));
});
const revViz = viz.generateCashFlowData(rev.state, rb);
check('Reversed record drops out of the flow (in ₹41)', () => assert.equal(revViz.totalIn, 41));

console.log('Import safety');
{
  const imp = await import('../src/finance/importer.js');
  const rows = [
    { Voucher: 'OLD-1', Date: '01/04/2026', 'Party code': 'SMP-D', Amount: '3', Category: 'Contribution' },
    { Voucher: 'OLD-1', Date: '01/04/2026', 'Party code': 'SMP-D', Amount: '3', Category: 'Contribution' },
    { Voucher: 'OLD-2', Date: '2026-04-01', 'Party code': 'NOPE', Amount: '3', Category: 'Contribution' },
  ];
  const target = imp.IMPORT_TARGETS.find((x) => x.id === 'receipts');
  const mapping = imp.autoMap(target, Object.keys(rows[0]));
  const v1 = imp.validateImport(state, 'receipts', rows, mapping);
  check('Import: 1 valid, 1 duplicate in file, 1 invalid party', () => {
    assert.equal(v1.valid.length, 1);
    assert.equal(v1.duplicates.length, 1);
    assert.equal(v1.invalid.length, 1);
  });
  const a1 = imp.applyImport(state, 'receipts', v1.valid, actor);
  check('Import posts the receipt once (cash ₹40)', () => assert.equal(computeBooks(a1.state).totals.currentCash, 40));
  const v2 = imp.validateImport(a1.state, 'receipts', rows, mapping);
  check('Re-importing the same file posts nothing', () => assert.equal(v2.valid.length, 0));
  let threw = false;
  try { imp.applyImport(a1.state, 'receipts', v1.valid, actor).failed.length && (threw = true); } catch { threw = true; }
  check('Service refuses a repeated importKey', () => assert.ok(threw));
  const pTarget = imp.IMPORT_TARGETS.find((x) => x.id === 'parties');
  const pRows = [{ 'Party code': 'SMP-A', 'Party name': 'Dup' }, { 'Party code': 'NEW-1', 'Party name': 'New one' }];
  const pv = imp.validateImport(state, 'parties', pRows, imp.autoMap(pTarget, Object.keys(pRows[0])));
  check('Party import rejects an existing code', () => { assert.equal(pv.duplicates.length, 1); assert.equal(pv.valid.length, 1); });
  const oTarget = imp.IMPORT_TARGETS.find((x) => x.id === 'openings');
  const oRows = [{ 'Party code': 'SMP-A', 'Opening contribution due': '99' }];
  const ov = imp.validateImport(state, 'openings', oRows, imp.autoMap(oTarget, Object.keys(oRows[0])));
  check('Opening balances are never overwritten by import', () => { assert.equal(ov.valid.length, 0); assert.equal(ov.duplicates.length, 1); });
}
{
  // Two-party demo data
  const { state: demo } = buildDemoState(actor, { date: '2026-12-03' });
  const dt = computeBooks(demo).totals;
  check('Demo data has 2 parties and 6 transactions', () => { assert.equal(demo.parties.length, 2); assert.equal(demo.transactions.length, 6); });
  for (const [k, v] of Object.entries(DEMO_EXPECTED)) check(`Demo ${k} = ₹${v}`, () => assert.equal(dt[k], v));
}
console.log(`\n${passed} checks passed${process.exitCode ? ', some FAILED' : ''}.`);
