/**
 * Period filter (today, this month, one date, a date range) and the closing
 * summary of what we have to get and what we have to return.
 */
import { useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { calculateSettlement } from '../../finance/engine.js';
import { todayIso } from '../../finance/format.js';
import { sum } from '../../finance/money.js';
import { FigureCard, FigureGrid, FormField, Money, Panel, PanelBody, PanelHeader, Table, Td, Th, controlClass } from './kit.jsx';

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

/** What is left today: how much we have to get and how much we have to return. */
export function LeftSummary({ partyIds, onParty }) {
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
