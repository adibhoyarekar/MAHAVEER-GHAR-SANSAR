/**
 * Company Cash with us: overview, cash book and day closing.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { cashForPeriod, dailyCashSummary } from '../../finance/engine.js';
import { CASH_ACCOUNT_NAME, FORM_PAYMENT_CATEGORIES, FORM_RECEIPT_CATEGORIES } from '../../finance/constants.js';
import { CATEGORY_LABELS, monthStart, todayIso } from '../../finance/format.js';
import { parseAmount, toPaise } from '../../finance/money.js';
import {
  ConfirmDialog,
  EmptyRow,
  ExportMenu,
  FigureCard,
  FigureGrid,
  FormErrors,
  FormField,
  Money,
  Notice,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  ReadOnlyField,
  StatusPill,
  Table,
  Td,
  Th,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  partyNames,
  txStatus,
  usePartyMaps,
} from './kit.jsx';
import { TxDetailDialog } from './TransactionsPage.jsx';

export function CompanyCashPage() {
  const { state, books, fmt, navigate } = useFinance();
  const { parties, groups } = usePartyMaps();
  const today = todayIso();
  const t = books.totals;
  const day = cashForPeriod(books, today, today);
  const latest = [...books.cashBook].slice(-8).reverse();
  return (
    <PageStack>
      <Notice tone="info" title={`${CASH_ACCOUNT_NAME} is the only money account`}>
        Every receipt and payment goes through this one cash account. There are no bank, UPI or cheque accounts.
      </Notice>
      <FigureGrid>
        <FigureCard label="Cash at start" value={fmt.money(t.openingCash)} hint={state.config.openingCashDate ? `As on ${fmt.date(state.config.openingCashDate)}` : 'Set in Import & Export'} />
        <FigureCard label="Cash received" value={fmt.money(t.cashReceived)} tone="in" onClick={() => navigate('cash/received')} />
        <FigureCard label="Cash paid" value={fmt.money(t.cashPaid)} tone="out" onClick={() => navigate('cash/paid')} />
        <FigureCard label="Cash at end" value={fmt.money(t.currentCash)} onClick={() => navigate('cashmgmt/book')} />
        <FigureCard label="Today’s receipts" value={fmt.money(day.received)} tone="in" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Today’s payments" value={fmt.money(day.paid)} tone="out" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Days closed" value={String((state.dayClosings || []).filter((d) => d.status === 'Closed').length)} onClick={() => navigate('cashmgmt/closing')} />
      </FigureGrid>
      <Panel>
        <PanelHeader title="Latest transactions" actions={<button type="button" className={buttonSecondary} onClick={() => navigate('cashmgmt/book')}>Open cash register</button>} />
        <Table head={<><Th>Date</Th><Th>Entry</Th><Th mobile="wide">Party</Th><Th align="right">Cash in</Th><Th align="right">Cash out</Th><Th align="right">Balance</Th></>}>
          {latest.length === 0 ? (
            <EmptyRow colSpan={6}>No cash records yet.</EmptyRow>
          ) : (
            latest.map((e) => (
              <tr key={e.tx.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('cash/all', { tx: e.tx.id })}>
                <Td>{fmt.date(e.tx.date)}</Td>
                <Td className="font-mono text-[12px]">{e.tx.voucherNo}</Td>
                <Td>{partyNames(e.tx, parties, groups)}</Td>
                <Td align="right">{e.cashIn ? <Money value={e.cashIn} tone="in" /> : ''}</Td>
                <Td align="right">{e.cashOut ? <Money value={e.cashOut} tone="out" /> : ''}</Td>
                <Td align="right">{fmt.money(e.balance)}</Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
    </PageStack>
  );
}

export function CashBookPage() {
  const { state, books, fmt, route } = useFinance();
  const { parties, groups } = usePartyMaps();
  const [f, setF] = useState({ from: route.params.from || '', to: route.params.to || '', partyId: '', category: '', direction: '', min: '', max: '', voucher: '', user: '' });
  const [open, setOpen] = useState(null);
  const today = todayIso();
  const [custom, setCustom] = useState(false);
  const [more, setMore] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const activeExtra = ['partyId', 'category', 'direction', 'min', 'max', 'voucher', 'user'].filter((k) => f[k]).length;
  const users = useMemo(() => [...new Set(state.transactions.map((t) => t.createdBy).filter(Boolean))].sort(), [state.transactions]);
  const period = cashForPeriod(books, f.from, f.to);
  const min = parseAmount(f.min);
  const max = parseAmount(f.max);
  const rows = period.entries.filter((e) => {
    const t = e.tx;
    const amt = e.cashIn || e.cashOut;
    if (f.partyId && !t.allocations.some((a) => a.partyId === f.partyId)) return false;
    if (f.category && t.category !== f.category) return false;
    if (f.direction === 'in' && !e.cashIn) return false;
    if (f.direction === 'out' && !e.cashOut) return false;
    if (f.min !== '' && !Number.isNaN(min) && amt < min) return false;
    if (f.max !== '' && !Number.isNaN(max) && amt > max) return false;
    if (f.voucher && !t.voucherNo.toLowerCase().includes(f.voucher.toLowerCase())) return false;
    if (f.user && t.createdBy !== f.user) return false;
    return true;
  });
  const filtered = rows.length !== period.entries.length;
  const filterLine = [f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.partyId && parties.get(f.partyId)?.name, f.category && CATEGORY_LABELS[f.category], f.direction && (f.direction === 'in' ? 'Cash in' : 'Cash out'), f.voucher && `Entry ${f.voucher}`, f.user && `Entered by ${f.user}`].filter(Boolean).join(' · ');
  const sumIn = rows.reduce((a, e) => a + toPaise(e.cashIn), 0) / 100;
  const sumOut = rows.reduce((a, e) => a + toPaise(e.cashOut), 0) / 100;
  const tables = () => [
    {
      title: 'Cash register',
      summary: [
        ['Cash at start', fmt.money(period.opening)],
        ['Cash received', fmt.money(period.received)],
        ['Cash paid', fmt.money(period.paid)],
        ['Cash at end', fmt.money(period.closing)],
      ],
      columns: [{ label: 'Date' }, { label: 'Entry' }, { label: 'Transaction ID' }, { label: 'Party' }, { label: 'Description' }, { label: 'Cash in', align: 'right' }, { label: 'Cash out', align: 'right' }, { label: 'Running balance', align: 'right' }, { label: 'Entered by' }, { label: 'Status' }],
      rows: rows.map((e) => [fmt.date(e.tx.date), e.tx.voucherNo, e.tx.id, partyNames(e.tx, parties, groups), e.tx.description || CATEGORY_LABELS[e.tx.category], e.cashIn ? fmt.money(e.cashIn) : '', e.cashOut ? fmt.money(e.cashOut) : '', filtered ? '' : fmt.money(e.balance), e.tx.createdBy || '', txStatus(e.tx)]),
      totalRow: ['', '', '', '', 'Total', fmt.money(sumIn), fmt.money(sumOut), filtered ? '' : fmt.money(period.closing), '', ''],
    },
  ];
  const categories = [...FORM_RECEIPT_CATEGORIES, ...FORM_PAYMENT_CATEGORIES].filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i);
  return (
    <PageStack>
      <Panel>
        <PanelHeader title="Cash register" description="Every cash entry in date order, with the cash with us after each one." actions={<ExportMenu title="Cash register" getTables={tables} filterLine={filterLine} />} />
        <PanelBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
            {[
              ['all', 'All time', { from: '', to: '' }],
              ['today', 'Today', { from: today, to: today }],
              ['month', 'This month', { from: monthStart(today), to: today }],
            ].map(([id, label, r]) => {
              const on = !custom && f.from === r.from && f.to === r.to;
              return (
                <button key={id} type="button" aria-pressed={on} className={chip(on)} onClick={() => { setCustom(false); set(r); }}>
                  {label}
                </button>
              );
            })}
            <button type="button" aria-pressed={custom} className={chip(custom)} onClick={() => setCustom(true)}>
              Pick dates
            </button>
            <button type="button" aria-expanded={more} className="ml-auto text-[12.5px] font-semibold text-[#0F3D2E] underline-offset-2 hover:underline" onClick={() => setMore((v) => !v)}>
              {more ? 'Hide more filters' : `More filters${activeExtra ? ` (${activeExtra})` : ''}`}
            </button>
          </div>
          {custom && (
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <FormField label="From" htmlFor="cb-from">
                <input id="cb-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="To" htmlFor="cb-to">
                <input id="cb-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
              </FormField>
            </div>
          )}
          {more && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <FormField label="Party" htmlFor="cb-party">
                <select id="cb-party" value={f.partyId} onChange={(e) => set({ partyId: e.target.value })} className={controlClass}>
                  <option value="">All</option>
                  {[...state.parties].sort((x, y) => x.name.localeCompare(y.name)).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Category" htmlFor="cb-cat">
                <select id="cb-cat" value={f.category} onChange={(e) => set({ category: e.target.value })} className={controlClass}>
                  <option value="">All</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Received or paid" htmlFor="cb-dir">
                <select id="cb-dir" value={f.direction} onChange={(e) => set({ direction: e.target.value })} className={controlClass}>
                  <option value="">Both</option>
                  <option value="in">Received</option>
                  <option value="out">Paid</option>
                </select>
              </FormField>
              <FormField label="Entered by" htmlFor="cb-u">
                <select id="cb-u" value={f.user} onChange={(e) => set({ user: e.target.value })} className={controlClass}>
                  <option value="">Anyone</option>
                  {users.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Amount from" htmlFor="cb-min">
                <input id="cb-min" inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="Amount to" htmlFor="cb-max">
                <input id="cb-max" inputMode="decimal" value={f.max} onChange={(e) => set({ max: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="Entry number" htmlFor="cb-v">
                <input id="cb-v" value={f.voucher} onChange={(e) => set({ voucher: e.target.value })} className={controlClass} />
              </FormField>
              <div className="flex items-end">
                <button type="button" className={buttonSecondary} onClick={() => { setCustom(false); setF({ from: '', to: '', partyId: '', category: '', direction: '', min: '', max: '', voucher: '', user: '' }); }}>
                  Clear all filters
                </button>
              </div>
            </div>
          )}
        </PanelBody>
      </Panel>
      <section aria-label="Cash summary" className="grid grid-cols-2 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white lg:grid-cols-4">
        {[
          ['Cash at start', period.opening, '', f.from ? `On ${fmt.date(f.from)}, before entries` : 'Start of book'],
          ['+ Received', period.received, 'text-[#047857]', 'Cash that came in'],
          ['− Paid', period.paid, 'text-[#B91C1C]', 'Cash that went out'],
          ['= Cash at end', period.closing, '', f.to ? `At the end of ${fmt.date(f.to)}` : 'Cash with us today'],
        ].map(([label, v, tone, hint], i) => (
          <div key={label} className={`px-5 py-4 ${i % 2 ? 'border-l border-[#E5E7EB]' : ''} ${i >= 2 ? 'border-t border-[#E5E7EB] lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''} ${i === 3 ? 'bg-[#F3F7F5]' : ''}`}>
            <div className="text-[12.5px] font-medium text-[#4B5563]">{label}</div>
            <div className={`font-display mt-1 text-[22px] font-bold tabular-nums sm:text-[24px] ${tone || 'text-[#111827]'}`}>{fmt.money(v)}</div>
            <div className="mt-0.5 text-[11.5px] text-[#6B7280]">{hint}</div>
          </div>
        ))}
      </section>
      <Panel>
        <PanelHeader title="Entries" description={filtered ? `${rows.length} of ${period.entries.length} entries match. The balance column is hidden because it only makes sense for the full register.` : `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}. Click an entry to see its details.`} />
        <CashBookLedger rows={rows} opening={period.opening} closing={period.closing} openingLabel={f.from ? `Before ${fmt.date(f.from)}` : 'Start of book'} sumIn={sumIn} sumOut={sumOut} filtered={filtered} parties={parties} groups={groups} onOpen={setOpen} />
      </Panel>
      {open && <TxDetailDialog txId={open} onClose={() => setOpen(null)} />}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Day closing                                                         */
/* ------------------------------------------------------------------ */

export function DayClosingPage() {
  const { state, books, fmt, run, actor, can } = useFinance();
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const [reopen, setReopen] = useState(null);
  const day = cashForPeriod(books, date, date);
  const closed = (state.dayClosings || []).find((d) => d.date === date && d.status === 'Closed');
  const history = [...(state.dayClosings || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  const days = dailyCashSummary(books);
  const close = () => {
    const r = run(svc.closeCashDay, { date, notes });
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    setMsg(`${fmt.date(date)} closed at ${fmt.money(r.record.closing)}.`);
  };
  return (
    <PageStack>
      <Panel>
        <PanelHeader title="End-of-day closing" description="Closing a day locks it: nobody can add, change or cancel a cash entry dated that day until it is reopened here. If it is not reopened, the next date opens by itself as usual." />
        <PanelBody className="space-y-5">
          <FormErrors errors={errors} />
          {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
          {closed && (
            <Notice tone="warning" title={`${fmt.date(date)} is closed`}>
              Closed by {closed.closedBy}. Nobody can add, change or cancel a cash entry dated {fmt.date(date)} until you reopen it. Entries for the next date are not affected.
            </Notice>
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <FormField label="Date" htmlFor="dc-date" required>
              <input id="dc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={controlClass} />
            </FormField>
            <ReadOnlyField label="Cash at start" value={fmt.money(day.opening)} />
            <ReadOnlyField label="Total received" value={fmt.money(day.received)} />
            <ReadOnlyField label="Total paid" value={fmt.money(day.paid)} />
            <ReadOnlyField label="Cash expected at end" value={fmt.money(day.closing)} />
            <ReadOnlyField label="Status" value={closed ? `Closed by ${closed.closedBy}` : 'Open'} />
          </div>
          <FormField label="Notes" htmlFor="dc-notes">
            <textarea id="dc-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={controlClass} />
          </FormField>
          <div className="flex justify-end gap-2">
            {closed ? (
              can('cashVerification') && (
                <button type="button" className={buttonSecondary} onClick={() => setReopen(date)}>
                  Reopen day
                </button>
              )
            ) : (
              can('cashVerification') && (
                <button type="button" className={buttonPrimary} onClick={close}>
                  Close day
                </button>
              )
            )}
          </div>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader
          title="Daily cash summary"
          actions={<ExportMenu title="End-of-day closing" getTables={() => [{ title: 'Daily cash', columns: [{ label: 'Date' }, { label: 'At start', align: 'right' }, { label: 'Received', align: 'right' }, { label: 'Paid', align: 'right' }, { label: 'At end', align: 'right' }, { label: 'Status' }], rows: days.map((d) => [fmt.date(d.date), fmt.money(d.opening), fmt.money(d.received), fmt.money(d.paid), fmt.money(d.closing), history.find((h) => h.date === d.date)?.status || 'Open']) }]} />}
        />
        <Table head={<><Th>Date</Th><Th align="right">At start</Th><Th align="right">Received</Th><Th align="right">Paid</Th><Th align="right">At end</Th><Th>Status</Th></>}>
          {days.length === 0 ? (
            <EmptyRow colSpan={6}>No cash days yet.</EmptyRow>
          ) : (
            [...days].reverse().map((d) => {
              const h = history.find((x) => x.date === d.date);
              return (
                <tr key={d.date} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => setDate(d.date)}>
                  <Td>{fmt.date(d.date)}</Td>
                  <Td align="right">{fmt.money(d.opening)}</Td>
                  <Td align="right">
                    <Money value={d.received} tone="in" />
                  </Td>
                  <Td align="right">
                    <Money value={d.paid} tone="out" />
                  </Td>
                  <Td align="right">{fmt.money(d.closing)}</Td>
                  <Td>
                    <StatusPill status={h?.status || 'Open'} />
                  </Td>
                </tr>
              );
            })
          )}
        </Table>
      </Panel>
      {reopen && (
        <ConfirmDialog
          title={`Reopen ${fmt.date(reopen)}?`}
          message="Records can be added on this date again. The reopening is kept in the audit log."
          needReason
          confirmLabel="Reopen"
          onClose={() => setReopen(null)}
          onConfirm={(reason) => {
            const r = run(svc.reopenCashDay, { date: reopen, reason });
            setReopen(null);
            if (!r.ok) return setErrors(r.errors);
            setMsg(`${fmt.date(reopen)} reopened.`);
          }}
        />
      )}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Cash register ledger: one block per day, one separated row per entry    */
/* ------------------------------------------------------------------ */

function dayHeading(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

const chip = (on) =>
  `rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition ${on ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white' : 'border-[#D1D5DB] bg-white text-[#374151] hover:border-[#9CA3AF]'}`;

const ROW = 'grid grid-cols-[80px_minmax(0,1fr)_104px_104px_116px] items-center gap-x-3';

/** One table: a plain date row for each day, then one row per entry. Received is green, paid is red. */
function CashBookLedger({ rows, opening, closing, openingLabel, sumIn, sumOut, filtered, parties, groups, onOpen }) {
  const { fmt } = useFinance();
  const days = [];
  for (const e of rows) {
    const last = days[days.length - 1];
    if (last && last.date === e.tx.date) last.items.push(e);
    else days.push({ date: e.tx.date, items: [e] });
  }
  const paise = (list, key) => list.reduce((a, e) => a + toPaise(e[key]), 0) / 100;
  if (days.length === 0) return <p className="px-5 py-10 text-center text-[14px] text-[#4B5563]">No cash entries for these filters.</p>;
  const phone = (
    <div className="sm:hidden">
      {!filtered && (
        <div className="flex items-center justify-between border-b border-[#EEF0F2] px-4 py-3 text-[13px]">
          <span className="font-semibold text-[#111827]">Cash at start <span className="font-normal text-[#6B7280]">· {openingLabel}</span></span>
          <span className="font-semibold tabular-nums text-[#111827]">{fmt.money(opening)}</span>
        </div>
      )}
      {days.map((d) => {
        const din = paise(d.items, 'cashIn');
        const dout = paise(d.items, 'cashOut');
        return (
          <section key={d.date} aria-label={dayHeading(d.date)}>
            <div className="sticky top-[57px] z-10 flex items-baseline justify-between gap-3 border-y border-[#E5E7EB] bg-[#F3F4F6] px-4 py-2">
              <h3 className="text-[12.5px] font-semibold text-[#111827]">{dayHeading(d.date)}</h3>
              <p className="text-[11.5px] tabular-nums">
                {din > 0 && <span className="text-[#047857]">+{fmt.money(din)}</span>}
                {din > 0 && dout > 0 && <span className="text-[#9CA3AF]"> · </span>}
                {dout > 0 && <span className="text-[#B91C1C]">−{fmt.money(dout)}</span>}
              </p>
            </div>
            <ol>
              {d.items.map((e) => {
                const isIn = Boolean(e.cashIn);
                const status = txStatus(e.tx);
                return (
                  <li key={e.tx.id} className={`border-b border-[#EEF0F2] ${e.tx.reversedBy || e.tx.reversalOf ? 'opacity-60' : ''}`}>
                    <button type="button" onClick={() => onOpen(e.tx.id)} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-[#F3F4F6]">
                      <span aria-hidden="true" className={`mt-1 h-9 w-1 shrink-0 rounded-full ${isIn ? 'bg-[#10B981]' : 'bg-[#F87171]'}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-[#111827]">{partyNames(e.tx, parties, groups)}</span>
                        <span className="block truncate text-[12px] text-[#4B5563]">{e.tx.description || CATEGORY_LABELS[e.tx.category]}</span>
                        <span className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#6B7280]">
                          <span className="font-mono">{e.tx.voucherNo}</span>
                          {status !== 'Posted' && <StatusPill status={status} />}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className={`block text-[15px] font-bold tabular-nums ${isIn ? 'text-[#047857]' : 'text-[#B91C1C]'}`}>{isIn ? '+' : '−'} {fmt.money(isIn ? e.cashIn : e.cashOut)}</span>
                        {!filtered && <span className="block text-[11px] tabular-nums text-[#6B7280]">cash after {fmt.money(e.balance)}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <div className="grid grid-cols-3 gap-2 border-t-2 border-[#D1D5DB] bg-[#F9FAFB] px-4 py-3 text-[12px]">
        <div>
          <div className="text-[#6B7280]">{filtered ? 'Shown in' : 'Received'}</div>
          <div className="font-semibold tabular-nums text-[#047857]">{fmt.money(sumIn)}</div>
        </div>
        <div>
          <div className="text-[#6B7280]">{filtered ? 'Shown out' : 'Paid'}</div>
          <div className="font-semibold tabular-nums text-[#B91C1C]">{fmt.money(sumOut)}</div>
        </div>
        {!filtered && (
          <div className="text-right">
            <div className="text-[#6B7280]">Cash at end</div>
            <div className="font-semibold tabular-nums text-[#111827]">{fmt.money(closing)}</div>
          </div>
        )}
      </div>
    </div>
  );
  return (
    <>
      {phone}
    <div className="overflow-x-auto max-sm:hidden">
      <div className="min-w-[640px]">
        <div className={`${ROW} border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2 text-[12px] font-semibold text-[#4B5563]`}>
          <span>Entry</span>
          <span>Party and details</span>
          <span className="text-right">Received</span>
          <span className="text-right">Paid</span>
          <span className="text-right">{filtered ? '' : 'Cash after'}</span>
        </div>
        {!filtered && (
          <div className={`${ROW} border-b border-[#E5E7EB] px-5 py-2.5 text-[13px]`}>
            <span />
            <span className="font-semibold text-[#111827]">Cash at start <span className="font-normal text-[#6B7280]">· {openingLabel}</span></span>
            <span />
            <span />
            <span className="text-right font-semibold tabular-nums text-[#111827]">{fmt.money(opening)}</span>
          </div>
        )}
        {days.map((d) => {
          const din = paise(d.items, 'cashIn');
          const dout = paise(d.items, 'cashOut');
          return (
            <section key={d.date} aria-label={dayHeading(d.date)}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-y border-[#E5E7EB] bg-[#F3F4F6] px-5 py-2">
                <h3 className="text-[13px] font-semibold text-[#111827]">{dayHeading(d.date)}</h3>
                <p className="text-[12px] tabular-nums text-[#4B5563]">
                  {din > 0 && <span className="text-[#047857]">Received {fmt.money(din)}</span>}
                  {din > 0 && dout > 0 && ' · '}
                  {dout > 0 && <span className="text-[#B91C1C]">Paid {fmt.money(dout)}</span>}
                </p>
              </div>
              <ol>
                {d.items.map((e) => {
                  const isIn = Boolean(e.cashIn);
                  const reversed = e.tx.reversedBy || e.tx.reversalOf;
                  const status = txStatus(e.tx);
                  return (
                    <li key={e.tx.id} className={`border-b border-[#EEF0F2] ${reversed ? 'opacity-60' : ''}`}>
                      <button type="button" onClick={() => onOpen(e.tx.id)} className={`${ROW} w-full px-5 py-3 text-left transition hover:bg-[#F9FAFB] focus:outline-none focus-visible:bg-[#F3F4F6]`}>
                        <span className="font-mono text-[12px] text-[#4B5563]">{e.tx.voucherNo}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[14px] font-semibold text-[#111827]">{partyNames(e.tx, parties, groups)}</span>
                          <span className="block truncate text-[12px] text-[#6B7280]">
                            {e.tx.description || CATEGORY_LABELS[e.tx.category]}
                            {status !== 'Posted' && <span className="ml-2 align-middle"><StatusPill status={status} /></span>}
                          </span>
                        </span>
                        <span className="text-right text-[14px] font-semibold tabular-nums text-[#047857]">{isIn ? fmt.money(e.cashIn) : ''}</span>
                        <span className="text-right text-[14px] font-semibold tabular-nums text-[#B91C1C]">{!isIn ? fmt.money(e.cashOut) : ''}</span>
                        <span className="text-right text-[13px] tabular-nums text-[#374151]">{filtered ? '' : fmt.money(e.balance)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
        <div className={`${ROW} border-t-2 border-[#D1D5DB] bg-[#F9FAFB] px-5 py-3 text-[13.5px] font-semibold`}>
          <span />
          <span className="text-[#111827]">{filtered ? 'Total of the entries shown' : 'Total'}</span>
          <span className="text-right tabular-nums text-[#047857]">{fmt.money(sumIn)}</span>
          <span className="text-right tabular-nums text-[#B91C1C]">{fmt.money(sumOut)}</span>
          <span className="text-right tabular-nums text-[#111827]">{filtered ? '' : fmt.money(closing)}</span>
        </div>
      </div>
    </div>
    </>
  );
}
