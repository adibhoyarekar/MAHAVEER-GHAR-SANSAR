/**
 * The complete statement of one party, or of every party in a group, drawn as a
 * flow: each entry is a box in date order. A period filter narrows it (today,
 * this month, one date, a date range). At the end it shows what we have to get
 * and what we have to return.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { calculateSettlement, ledgerForPeriod } from '../../finance/engine.js';
import { todayIso } from '../../finance/format.js';
import { maxMoney, sum } from '../../finance/money.js';
import { StepFlowDiagram } from './diagrams.jsx';
import { EmptyState, FigureCard, FigureGrid, FormField, Money, PageStack, Panel, PanelBody, PanelHeader, Table, Td, Th, controlClass } from './kit.jsx';

const MAX_ENTRIES = 150;

const PERIODS = [
  { id: 'all', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: 'month', label: 'This month' },
  { id: 'date', label: 'One date' },
  { id: 'range', label: 'Date range' },
];

/** Period choice and its dates. */
export function usePeriod() {
  const [period, setPeriod] = useState('all');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const today = todayIso();
  let from = '';
  let to = '';
  if (period === 'today') from = to = today;
  else if (period === 'month') {
    from = `${today.slice(0, 7)}-01`;
    to = today;
  } else if (period === 'date') from = to = a;
  else if (period === 'range') {
    from = a;
    to = b;
  }
  const control = (
    <div className="flex flex-wrap items-end gap-3">
      <FormField label="Period" htmlFor="sf-period">
        <select id="sf-period" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${controlClass} w-40`}>
          {PERIODS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </FormField>
      {(period === 'date' || period === 'range') && (
        <FormField label={period === 'date' ? 'Date' : 'From'} htmlFor="sf-a">
          <input id="sf-a" type="date" value={a} onChange={(e) => setA(e.target.value)} className={controlClass} />
        </FormField>
      )}
      {period === 'range' && (
        <FormField label="To" htmlFor="sf-b">
          <input id="sf-b" type="date" value={b} onChange={(e) => setB(e.target.value)} className={controlClass} />
        </FormField>
      )}
    </div>
  );
  return { from, to, control };
}

export function StatementFlow({ title, partyIds, from, to, onOpenEntries, onParty }) {
  const { state, books, fmt } = useFinance();
  const ids = useMemo(() => new Set(partyIds), [partyIds]);
  const several = partyIds.length > 1;
  const view = useMemo(() => {
    const names = new Map(state.parties.map((p) => [p.id, p.name]));
    const after = new Map();
    for (const id of partyIds) for (const e of books.parties.get(id)?.entries.contribution || []) after.set(e.txId, e.remaining);
    const all = state.transactions
      .filter((t) => t.status === 'Posted' && t.allocations.some((a) => ids.has(a.partyId)) && (!from || t.date >= from) && (!to || t.date <= to))
      .sort((x, y) => (x.date === y.date ? x.seq - y.seq : x.date < y.date ? -1 : 1));
    const shown = all.length > MAX_ENTRIES ? all.slice(all.length - MAX_ENTRIES) : all;
    const periods = partyIds.map((id) => ledgerForPeriod(books.parties.get(id), 'contribution', from, to));
    const steps = [{ label: 'Old balance', amount: sum(periods, (p) => p.opening), op: 'start', tone: 'neutral', note: 'We had to get this before' }];
    for (const t of shown) {
      const mine = t.allocations.filter((a) => ids.has(a.partyId));
      const amount = sum(mine, (a) => a.amount);
      const who = [...new Set(mine.map((a) => names.get(a.partyId)).filter(Boolean))].join(', ');
      const remaining = after.get(t.id);
      const kind = t.kind === 'contribution_due' ? { word: 'New amount (we gave)', tone: 'info' } : t.direction === 'in' ? { word: 'Received back', tone: 'in' } : t.direction === 'out' ? { word: 'Paid out', tone: 'out' } : { word: 'Adjusted', tone: 'neutral' };
      const note = [t.voucherNo, several ? who : '', remaining !== undefined && !several ? `Still to come ${fmt.money(maxMoney(remaining, 0))}` : ''].filter(Boolean).join(' · ');
      steps.push({ label: `${kind.word} · ${fmt.date(t.date)}`, amount, tone: kind.tone, note, txIds: [t.id] });
    }
    steps.push({ label: 'Still to come', amount: sum(periods, (p) => maxMoney(p.closing, 0)), op: 'total', tone: 'out', note: 'Left to get at the end of this period' });
    return { steps, count: all.length, shown: shown.length };
  }, [state, books, fmt, ids, partyIds, several, from, to]);
  const when = [from && `From ${fmt.date(from)}`, to && from !== to && `To ${fmt.date(to)}`].filter(Boolean).join(' ') || 'From the start to today';
  return (
    <PageStack>
      <Panel>
        <PanelHeader title={`Statement flow — ${title}`} description={`${when} · ${view.count} entr${view.count === 1 ? 'y' : 'ies'}`} />
        <PanelBody>
          {view.count === 0 ? (
            <EmptyState title="No entries in this period">Change the period above to see more.</EmptyState>
          ) : (
            <>
              {view.count > view.shown && <p className="mb-3 text-[13px] text-[#B45309]">Showing the latest {view.shown} of {view.count} entries. Pick a shorter period to see the rest.</p>}
              <StepFlowDiagram title={`Statement — ${title}`} steps={view.steps} onStepClick={(st) => st.txIds && onOpenEntries?.(st.txIds)} caption="Every entry in date order. Click a box to open the entry." />
            </>
          )}
        </PanelBody>
      </Panel>
      <LeftSummary partyIds={partyIds} onParty={onParty} />
    </PageStack>
  );
}

/** What is left today: how much we have to get and how much we have to return. */
function LeftSummary({ partyIds, onParty }) {
  const { books, fmt } = useFinance();
  const rows = partyIds.map((id) => ({ s: books.parties.get(id), pos: calculateSettlement(books, id) })).filter((x) => x.s);
  const get = sum(rows, (x) => x.pos.amountToCollect);
  const give = sum(rows, (x) => x.pos.amountToPay);
  return (
    <Panel>
      <PanelHeader title="What is left" description="Today, after every entry." />
      <PanelBody className="space-y-4">
        <FigureGrid>
          <FigureCard label="We have to get" value={fmt.money(get)} tone="out" />
          <FigureCard label="We have to return" value={fmt.money(give)} tone="credit" />
        </FigureGrid>
        {rows.length > 1 && (
          <Table head={<><Th mobile="wide">Party</Th><Th align="right">We have to get</Th><Th align="right">We have to return</Th></>}>
            {rows.map((x) => (
              <tr key={x.s.party.id} className={onParty ? 'cursor-pointer hover:bg-[#F9FAFB]' : ''} onClick={() => onParty?.(x.s.party.id)}>
                <Td>{x.s.party.name}</Td>
                <Td align="right">
                  <Money value={x.pos.amountToCollect} tone={x.pos.amountToCollect ? 'out' : undefined} />
                </Td>
                <Td align="right">
                  <Money value={x.pos.amountToPay} tone={x.pos.amountToPay ? 'credit' : undefined} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </PanelBody>
    </Panel>
  );
}
