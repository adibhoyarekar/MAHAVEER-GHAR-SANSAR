/**
 * Dashboard: clickable figures and charts, all computed from the
 * posted records for the selected period. Balances (receivables and credits)
 * are as on today; cash flows follow the date filter.
 */
import { useMemo, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { allocationsOf, cashForPeriod, computeBooks, dailyCashSummary } from '../../finance/engine.js';
import { cashBalanceSeries, cashPieces, monthlyCash } from '../../finance/viz.js';
import { monthLabel, monthStart, todayIso } from '../../finance/format.js';
import { SETTLEMENT_STATUSES } from '../../finance/constants.js';
import { buildDemoState } from '../../finance/sample.js';
import { add, maxMoney, sum } from '../../finance/money.js';
import { ConfirmDialog, FigureCard, FormField, Notice, PageStack, Panel, PanelBody, PanelHeader, buttonDanger, buttonPrimary, buttonSecondary, controlClass } from './kit.jsx';
import { BarChart, DonutChart, HBarChart, LineChart, SERIES, paletteColor } from './charts.jsx';

const chip = (on) =>
  `shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition max-sm:rounded-lg max-sm:px-1 max-sm:py-2 max-sm:text-[12px] ${on ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white' : 'border-[#D1D5DB] bg-white text-[#374151] hover:border-[#9CA3AF] max-sm:border-transparent max-sm:bg-transparent'}`;

export function Dashboard({ period: startPeriod }) {
  const { state, books, fmt, navigate, reload, isAdmin, actor, replaceState, can, run } = useFinance();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteMsg, setDeleteMsg] = useState('');
  const canDeleteData = isAdmin && can('resetData');
  const canEnterCash = ['createCashReceipt', 'createCashPayment', 'createCombinedReceipt', 'createCombinedPayment'].some((p) => can(p));
  const booksEmpty = state.parties.length === 0 && state.transactions.length === 0;
  const loadDemo = () => {
    const { state: demo } = buildDemoState(actor, { date: todayIso() });
    replaceState({ ...demo, audit: [...(state.audit || []), ...(demo.audit || [])] });
  };
  const today = todayIso();
  const [range, setRange] = useState(startPeriod === 'today' ? { from: today, to: today } : startPeriod === 'month' ? { from: monthStart(today), to: today } : { from: '', to: '' });
  const [refreshed, setRefreshed] = useState(null);
  const [custom, setCustom] = useState(false);
  const t = books.totals;
  const todayCash = cashForPeriod(books, today, today);
  const month = cashForPeriod(books, monthStart(today), today);
  const period = cashForPeriod(books, range.from, range.to);
  const txToday = state.transactions.filter((x) => x.date === today && x.status === 'Posted').length;
  // With a period chosen, the lower figures follow it: balances as at the end of the period, and what moved inside it.
  const picked = Boolean(range.from || range.to);
  const figures = useMemo(() => {
    if (!picked) {
      return { get: t.grossContributionReceivable, give: t.totalCredits, split: t.unallocatedReceipts, parties: t.activeParties, groups: t.totalGroups, entries: txToday };
    }
    const asAt = range.to || today;
    const at = computeBooks({ ...state, transactions: state.transactions.filter((x) => x.date <= asAt) }).totals;
    const inPeriod = state.transactions.filter((x) => x.status === 'Posted' && (!range.from || x.date >= range.from) && (!range.to || x.date <= range.to));
    const partyIds = new Set();
    const groupIds = new Set();
    for (const x of inPeriod) {
      for (const a of allocationsOf(x)) {
        partyIds.add(a.partyId);
        const g = state.parties.find((q) => q.id === a.partyId)?.groupId;
        if (g) groupIds.add(g);
      }
      if (x.groupId) groupIds.add(x.groupId);
    }
    const pieces = cashPieces(state, { from: range.from, to: range.to });
    return {
      get: at.grossContributionReceivable,
      give: at.totalCredits,
      split: at.unallocatedReceipts,
      parties: partyIds.size,
      groups: groupIds.size,
      entries: inPeriod.length,
      gotInPeriod: sum(pieces.filter((x) => x.flow === 'contribution'), (x) => x.amount),
      returnedInPeriod: sum(pieces.filter((x) => x.flow === 'refund'), (x) => x.amount),
      asAt,
    };
  }, [picked, range.from, range.to, state, t, today, txToday]);
  const filters = { from: range.from, to: range.to };

  const charts = useMemo(() => {
    const monthly = monthlyCash(state, filters);
    const balance = cashBalanceSeries(books, filters);
    const pieces = cashPieces(state, filters);
    const byParty = new Map();
    for (const p of pieces) {
      if (!p.partyId) continue;
      const r = byParty.get(p.partyId) || { key: p.partyId, label: p.nodeLabel, contribution: 0 };
      if (p.flow === 'contribution') r.contribution = add(r.contribution, p.amount);
      byParty.set(p.partyId, r);
    }
    const parties = [...books.parties.values()];
    const outstanding = parties
      .map((s) => ({ key: s.party.id, label: s.party.name, contribution: maxMoney(s.contribution.outstanding, 0) }))
      .filter((r) => r.contribution > 0)
      .sort((a, b) => b.contribution - a.contribution)
      .slice(0, 12);
    const credits = parties
      .filter((s) => s.totalCredit > 0)
      .map((s, i) => ({ key: s.party.id, label: s.party.name, value: s.totalCredit, color: paletteColor(i) }));
    const groups = [...books.groups.values()].map((g) => {
      const members = g.memberIds.map((id) => books.parties.get(id));
      const due = add(g.openingDue, g.charges, sum(members, (m) => add(m.contribution.opening, m.contribution.charges)));
      const received = add(sum(members, (m) => m.contribution.received), g.unallocatedPool);
      return { key: g.group.id, label: g.group.name, values: { due, received, outstanding: g.outstanding } };
    });
    const statusCounts = SETTLEMENT_STATUSES.map((st, i) => ({ label: st, value: (state.settlements || []).filter((s) => s.status === st).length, color: paletteColor(i) })).filter((s) => s.value > 0);
    return {
      monthly,
      balance,
      contributions: [...byParty.values()].filter((r) => r.contribution > 0).sort((a, b) => b.contribution - a.contribution).slice(0, 12).map((r) => ({ key: r.key, label: r.label, value: r.contribution, color: SERIES.in })),
      outstanding,
      credits,
      groups,
      statusCounts,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, books, range.from, range.to]);

  const refresh = () => {
    reload();
    setRefreshed(new Date());
  };

  const openParty = (r) => navigate('parties/details', { id: r.key });
  const days = dailyCashSummary(books, range.from, range.to);

  return (
    <PageStack>
      {canEnterCash && (
        <div className="flex justify-end max-sm:hidden">
          <button type="button" className={`${buttonPrimary} whitespace-nowrap`} onClick={() => navigate('cash/new')}>
            <Plus className="h-4 w-4" /> New cash entry
          </button>
        </div>
      )}
      {booksEmpty && isAdmin && (
        <Notice title="The books are empty">
          <p>Add your first party, or load dummy data with two parties to see every screen working. You can delete it later from Administration → Data Management.</p>
          <button type="button" className={`${buttonPrimary} mt-2`} onClick={loadDemo}>
            Load demo data (2 parties)
          </button>
        </Notice>
      )}
      <div className="flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1 rounded-xl bg-[#F3F4F6] p-1 sm:flex sm:flex-wrap sm:gap-1.5 sm:bg-transparent sm:p-0" role="group" aria-label="Period">
          {[
            ['all', 'Overall', { from: '', to: '' }],
            ['today', 'Today', { from: today, to: today }],
            ['month', 'This month', { from: monthStart(today), to: today }],
          ].map(([id, label, r]) => {
            const on = !custom && range.from === r.from && range.to === r.to;
            return (
              <button key={id} type="button" aria-pressed={on} className={chip(on)} onClick={() => { setCustom(false); setRange(r); }}>
                {label}
              </button>
            );
          })}
          <button type="button" aria-pressed={custom} className={chip(custom)} onClick={() => setCustom(true)}>
            <span className="sm:hidden">Custom</span>
            <span className="max-sm:hidden">Custom dates</span>
          </button>
        </div>
        <button type="button" className={`${buttonSecondary} !px-2.5 sm:!px-4`} onClick={refresh} aria-label="Refresh">
          <RefreshCw className="h-4 w-4" /> <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>
      {canEnterCash && (
        <div className="flex justify-end sm:hidden">
          <button type="button" className={`${buttonPrimary} whitespace-nowrap`} onClick={() => navigate('cash/new')}>
            <Plus className="h-4 w-4" /> New cash entry
          </button>
        </div>
      )}
      {custom && (
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
          <FormField label="From" htmlFor="db-from">
            <input id="db-from" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="To" htmlFor="db-to">
            <input id="db-to" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={controlClass} />
          </FormField>
        </div>
      )}
      {refreshed && <p className="text-[12px] text-[#6B7280]">Reloaded from this browser’s saved books at {refreshed.toLocaleTimeString()}.</p>}
      {books.warnings.length > 0 && (
        <Notice tone="warning" title={`${books.warnings.length} record(s) need attention`}>
          {books.warnings.slice(0, 3).join(' ')}
        </Notice>
      )}
      <section aria-label="Company cash with us" className="relative overflow-hidden rounded-3xl bg-[#0F3D2E] text-white">
        <button type="button" onClick={() => navigate('cashmgmt/book')} className="relative block w-full px-5 pb-4 pt-5 text-left sm:px-7 sm:pt-6">
          <span className="text-[13px] font-medium text-white/70">Cash with us</span>
          <span className="font-display mt-1 block text-[38px] font-extrabold leading-none tracking-tight tabular-nums sm:text-[46px]">{fmt.money(t.currentCash)}</span>
        </button>
        <div className="relative grid grid-cols-2 border-t border-white/12 sm:grid-cols-4">
          {[
            ['Received today', todayCash.received, 'in', { from: today, to: today }],
            ['Paid today', todayCash.paid, 'out', { from: today, to: today }],
            ['Received this month', month.received, 'in', 'month'],
            ['Paid this month', month.paid, 'out', 'month'],
          ].map(([label, v, dir, target], i) => (
            <button
              key={label}
              type="button"
              onClick={() => (target === 'month' ? navigate('cashmgmt/book', { from: monthStart(today), to: today }) : navigate('cashmgmt/book', target))}
              className={`px-5 py-3 text-left active:bg-white/5 sm:px-7 ${i % 2 ? 'border-l border-white/12' : ''} ${i >= 2 ? 'border-t border-white/12 sm:border-t-0' : ''} ${i === 2 ? 'sm:border-l' : ''}`}
            >
              <span className="block text-[11.5px] text-white/65">{label}</span>
              <span className={`mt-0.5 block text-[15px] font-semibold tabular-nums sm:text-[17px] ${dir === 'in' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}`}>
                {dir === 'in' ? '+' : '−'} {fmt.money(v)}
              </span>
            </button>
          ))}
        </div>
      </section>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        <FigureCard label="We have to get" value={fmt.money(figures.get)} tone="out" hint={picked ? `As at ${fmt.date(figures.asAt)} · received in period ${fmt.money(figures.gotInPeriod)}` : undefined} onClick={() => navigate('ledgers/contribution')} />
        <FigureCard label="We have to return" value={fmt.money(figures.give)} tone="credit" hint={picked ? `As at ${fmt.date(figures.asAt)} · returned in period ${fmt.money(figures.returnedInPeriod)}` : undefined} onClick={() => navigate('ledgers/credit')} />
        {figures.split > 0 && <FigureCard label="Older receipts not yet split" value={fmt.money(figures.split)} tone={figures.split ? 'pending' : undefined} hint={picked ? `As at ${fmt.date(figures.asAt)}` : undefined} onClick={() => navigate('settlement/unallocated')} />}
        <FigureCard label="Active parties" value={String(figures.parties)} hint={picked ? 'With entries in the period' : undefined} onClick={() => navigate('parties/all')} />
        <FigureCard label="Party groups" value={String(figures.groups)} hint={picked ? 'With entries in the period' : undefined} onClick={() => navigate('parties/groups')} />
        <FigureCard label={picked ? 'Entries in period' : 'Entries today'} value={String(figures.entries)} onClick={() => navigate('cash/all', picked ? { from: range.from, to: range.to } : { from: today, to: today })} />
      </div>
      {(range.from || range.to) && (
        <p className="text-[12px] text-[#6B7280]">
          Selected period: received {fmt.money(period.received)}, paid {fmt.money(period.paid)}, closing {fmt.money(period.closing)}. The figures and charts below follow this period; We have to get and We have to return are as at the end of it. Cash with us and the four received/paid figures above stay as they are.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-2">
        <ChartPanel title="Cash in vs cash out" description={range.from && range.from === range.to ? 'By day' : 'By month'}>
          {range.from && range.from === range.to ? (
            <BarChart data={days.map((d) => ({ key: d.date, label: fmt.date(d.date), values: { in: d.received, out: d.paid } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} onSelect={(d) => navigate('cashmgmt/book', { from: d.key, to: d.key })} />
          ) : (
            <BarChart data={charts.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), values: { in: m.cashIn, out: m.cashOut } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} onSelect={(d) => navigate('cashmgmt/book', { from: `${d.key}-01`, to: `${d.key}-31` })} />
          )}
        </ChartPanel>
        <ChartPanel title="Cash balance over time" description="Closing balance of each day with cash movement">
          <LineChart label="Cash with us at end of day" points={charts.balance.map((p) => ({ x: p.date, label: fmt.date(p.date), y: p.balance }))} onSelect={(p) => navigate('cashmgmt/book', { to: p.x })} />
        </ChartPanel>
        <ChartPanel title="Party cash received" description="Cash received in the period, by party">
          <HBarChart rows={charts.contributions} legend={[{ label: 'Party has given', color: SERIES.in }]} onSelect={openParty} />
        </ChartPanel>
        <ChartPanel title="Party outstanding balances" description="Still to come today">
          <HBarChart rows={charts.outstanding} parts={[{ key: 'contribution', label: 'We have to get', color: SERIES.out }]} onSelect={openParty} />
        </ChartPanel>
        <ChartPanel title="We have to return, by party" description="Money to return today">
          <DonutChart slices={charts.credits} centerLabel="We have to return" onSelect={(s) => navigate('ledgers/credit', { id: s.key })} />
        </ChartPanel>
        <ChartPanel title="Group-wise performance" description="Due, received (including any older unsplit group receipts) and outstanding">
          <BarChart data={charts.groups} series={[{ key: 'due', label: 'New amount (we gave)', color: SERIES.neutral }, { key: 'received', label: 'Received back', color: SERIES.in }, { key: 'outstanding', label: 'Still to come', color: SERIES.out }]} onSelect={(d) => navigate('visual/custom', { group: d.key })} />
        </ChartPanel>
      </div>
      {canDeleteData && (
        <Panel>
          <PanelHeader title="Delete data" description="Removes parties, groups, transactions, settle-ups, verifications and day closings. The audit log is kept and records the deletion. Export what you need first." />
          <PanelBody className="space-y-3">
            {deleteMsg && <Notice tone="success">{deleteMsg}</Notice>}
            <button type="button" className={buttonDanger} onClick={() => setConfirmDelete(true)}>
              Delete data
            </button>
          </PanelBody>
        </Panel>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete all financial data?"
          message="This cannot be undone from inside the app. Export what you need first."
          needReason
          danger
          typeToConfirm="DELETE DATA"
          confirmLabel="Delete everything"
          onClose={() => setConfirmDelete(false)}
          onConfirm={(reason) => {
            const r = run((s, input, a) => svc.resetFinancialData(s, a, { reason: input.reason }), { reason });
            setConfirmDelete(false);
            setDeleteMsg(r.ok ? 'All financial data deleted. The audit log records it.' : r.errors[0].message);
          }}
        />
      )}
    </PageStack>
  );
}

function ChartPanel({ title, description, children }) {
  return (
    <Panel>
      <PanelHeader title={title} description={description} />
      <PanelBody>{children}</PanelBody>
    </Panel>
  );
}
