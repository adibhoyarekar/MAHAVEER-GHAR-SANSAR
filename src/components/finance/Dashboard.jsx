/**
 * Dashboard: 14 clickable figures and 8 charts, all computed from the
 * posted records for the selected period. Balances (receivables, credits,
 * advances) are as on today; cash flows follow the date filter.
 */
import { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { cashForPeriod, dailyCashSummary } from '../../finance/engine.js';
import { cashBalanceSeries, cashPieces, monthlyCash } from '../../finance/viz.js';
import { monthLabel, monthStart, todayIso } from '../../finance/format.js';
import { SETTLEMENT_STATUSES } from '../../finance/constants.js';
import { buildDemoState } from '../../finance/sample.js';
import { add, maxMoney, sum } from '../../finance/money.js';
import { FigureCard, FormField, Notice, PageStack, Panel, PanelBody, PanelHeader, buttonPrimary, buttonSecondary, controlClass } from './kit.jsx';
import { BarChart, DonutChart, HBarChart, LineChart, SERIES, paletteColor } from './charts.jsx';

export function Dashboard({ view = 'overview' }) {
  const { state, books, fmt, navigate, reload, isAdmin, actor, replaceState } = useFinance();
  const booksEmpty = state.parties.length === 0 && state.transactions.length === 0;
  const loadDemo = () => {
    const { state: demo } = buildDemoState(actor, { date: todayIso() });
    replaceState({ ...demo, audit: [...(state.audit || []), ...(demo.audit || [])] });
  };
  const today = todayIso();
  const [range, setRange] = useState(view === 'today' ? { from: today, to: today } : { from: '', to: '' });
  const [refreshed, setRefreshed] = useState(null);
  const t = books.totals;
  const todayCash = cashForPeriod(books, today, today);
  const month = cashForPeriod(books, monthStart(today), today);
  const period = cashForPeriod(books, range.from, range.to);
  const txToday = state.transactions.filter((x) => x.date === today && x.status === 'Posted').length;
  const filters = { from: range.from, to: range.to };

  const charts = useMemo(() => {
    const monthly = monthlyCash(state, filters);
    const balance = cashBalanceSeries(books, filters);
    const pieces = cashPieces(state, filters);
    const byParty = new Map();
    for (const p of pieces) {
      if (!p.partyId) continue;
      const r = byParty.get(p.partyId) || { key: p.partyId, label: p.nodeLabel, contribution: 0, given: 0, returned: 0 };
      if (p.flow === 'contribution') r.contribution = add(r.contribution, p.amount);
      if (p.flow === 'advance') r.given = add(r.given, p.amount);
      if (p.flow === 'advance_return') r.returned = add(r.returned, p.amount);
      byParty.set(p.partyId, r);
    }
    const parties = [...books.parties.values()];
    const outstanding = parties
      .map((s) => ({ key: s.party.id, label: s.party.name, contribution: maxMoney(s.contribution.outstanding, 0), advance: maxMoney(s.advance.outstanding, 0) }))
      .filter((r) => r.contribution > 0 || r.advance > 0)
      .sort((a, b) => b.contribution + b.advance - (a.contribution + a.advance))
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
      advances: [...byParty.values()].filter((r) => r.given > 0 || r.returned > 0).map((r) => ({ key: r.key, label: r.label, values: { given: r.given, returned: r.returned } })),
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
      {booksEmpty && isAdmin && (
        <Notice title="The books are empty">
          <p>Add your first party, or load dummy data with two parties to see every screen working. You can delete it later from Administration → Data Management.</p>
          <button type="button" className={`${buttonPrimary} mt-2`} onClick={loadDemo}>
            Load demo data (2 parties)
          </button>
        </Notice>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="From" htmlFor="db-from">
            <input id="db-from" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="To" htmlFor="db-to">
            <input id="db-to" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={controlClass} />
          </FormField>
          <div className="flex gap-1 pb-0.5">
            {[
              ['All time', { from: '', to: '' }],
              ['Today', { from: today, to: today }],
              ['This month', { from: monthStart(today), to: today }],
            ].map(([label, r]) => (
              <button key={label} type="button" className={`${buttonSecondary} !px-3 !py-2 text-[12px]`} onClick={() => setRange(r)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className={buttonSecondary} onClick={refresh}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>
      {refreshed && <p className="text-[12px] text-[#6B7280]">Reloaded from this browser’s saved books at {refreshed.toLocaleTimeString()}.</p>}
      {books.warnings.length > 0 && (
        <Notice tone="warning" title={`${books.warnings.length} record(s) need attention`}>
          {books.warnings.slice(0, 3).join(' ')}
        </Notice>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-7">
        <FigureCard label="Current cash in hand" value={fmt.money(t.currentCash)} onClick={() => navigate('cashmgmt/book')} />
        <FigureCard label="Today’s cash received" value={fmt.money(todayCash.received)} tone="in" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Today’s cash paid" value={fmt.money(todayCash.paid)} tone="out" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Monthly cash received" value={fmt.money(month.received)} tone="in" onClick={() => navigate('reports/monthly')} />
        <FigureCard label="Monthly cash paid" value={fmt.money(month.paid)} tone="out" onClick={() => navigate('reports/monthly')} />
        <FigureCard label="Gross contribution receivable" value={fmt.money(t.grossContributionReceivable)} tone="out" hint={`Net ${fmt.money(t.netContributionReceivable)} after credits`} onClick={() => navigate('ledgers/contribution')} />
        <FigureCard label="Contribution credits" value={fmt.money(t.contributionCredits)} tone="credit" onClick={() => navigate('ledgers/credit')} />
        <FigureCard label="Outstanding advances" value={fmt.money(t.outstandingAdvances)} tone="pending" onClick={() => navigate('advances/pending')} />
        <FigureCard label="Excess advance return credits" value={fmt.money(t.advanceReturnCredits)} tone="credit" onClick={() => navigate('ledgers/credit')} />
        <FigureCard label="Pending settlements" value={String(t.pendingSettlements)} tone={t.pendingSettlements ? 'pending' : undefined} onClick={() => navigate('settlement/history', { status: 'open' })} />
        <FigureCard label="Unallocated receipts" value={fmt.money(t.unallocatedReceipts)} tone={t.unallocatedReceipts ? 'pending' : undefined} onClick={() => navigate('settlement/unallocated')} />
        <FigureCard label="Total active parties" value={String(t.activeParties)} onClick={() => navigate('parties/all')} />
        <FigureCard label="Total party groups" value={String(t.totalGroups)} onClick={() => navigate('parties/groups')} />
        <FigureCard label="Transactions today" value={String(txToday)} onClick={() => navigate('cash/all', { from: today, to: today })} />
      </div>
      {(range.from || range.to) && (
        <p className="text-[12px] text-[#6B7280]">
          Selected period: received {fmt.money(period.received)}, paid {fmt.money(period.paid)}, closing {fmt.money(period.closing)}. Charts below follow this period; receivable, advance and credit balances are as on today.
        </p>
      )}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ChartPanel title="Cash in vs cash out" description={view === 'today' ? 'By day' : 'By month'}>
          {view === 'today' || (range.from && range.from === range.to) ? (
            <BarChart data={days.map((d) => ({ key: d.date, label: fmt.date(d.date), values: { in: d.received, out: d.paid } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} onSelect={(d) => navigate('cashmgmt/book', { from: d.key, to: d.key })} />
          ) : (
            <BarChart data={charts.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), values: { in: m.cashIn, out: m.cashOut } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} onSelect={(d) => navigate('cashmgmt/book', { from: `${d.key}-01`, to: `${d.key}-31` })} />
          )}
        </ChartPanel>
        <ChartPanel title="Cash balance over time" description="Closing balance of each day with cash movement">
          <LineChart points={charts.balance.map((p) => ({ x: p.date, label: fmt.date(p.date), y: p.balance }))} onSelect={(p) => navigate('cashmgmt/book', { to: p.x })} />
        </ChartPanel>
        <ChartPanel title="Party contributions" description="Contribution cash received in the period, by party">
          <HBarChart rows={charts.contributions} onSelect={openParty} />
        </ChartPanel>
        <ChartPanel title="Party outstanding balances" description="Contribution due and advance outstanding today">
          <HBarChart rows={charts.outstanding} parts={[{ key: 'contribution', label: 'Contribution due', color: SERIES.out }, { key: 'advance', label: 'Advance outstanding', color: SERIES.pending }]} onSelect={openParty} />
        </ChartPanel>
        <ChartPanel title="Advances given vs returned" description="Cash in the period">
          <BarChart data={charts.advances} series={[{ key: 'given', label: 'Given', color: SERIES.out }, { key: 'returned', label: 'Returned', color: SERIES.in }]} onSelect={(d) => navigate('ledgers/advance', { id: d.key })} />
        </ChartPanel>
        <ChartPanel title="Party credit distribution" description="Credits payable to parties today">
          <DonutChart slices={charts.credits} centerLabel="Credits" onSelect={(s) => navigate('ledgers/credit', { id: s.key })} />
        </ChartPanel>
        <ChartPanel title="Group-wise contribution performance" description="Due, received (including unallocated group receipts) and outstanding">
          <BarChart data={charts.groups} series={[{ key: 'due', label: 'Due', color: SERIES.neutral }, { key: 'received', label: 'Received', color: SERIES.in }, { key: 'outstanding', label: 'Outstanding', color: SERIES.out }]} onSelect={(d) => navigate('visual/custom', { group: d.key })} />
        </ChartPanel>
        <ChartPanel title="Settlement status" description="Settlements by status">
          <DonutChart slices={charts.statusCounts} centerLabel="Settlements" onSelect={(s) => navigate('settlement/history', { status: s.label })} count />
        </ChartPanel>
      </div>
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
