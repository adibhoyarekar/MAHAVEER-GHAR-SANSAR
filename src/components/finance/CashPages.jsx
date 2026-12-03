/**
 * Company Cash in Hand: overview, cash book, denomination count and
 * verification, day closing and Admin-approved adjustments. A counted
 * difference is recorded but never changes the books by itself.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { cashForPeriod, dailyCashSummary } from '../../finance/engine.js';
import { CASH_ACCOUNT_NAME, DENOMINATIONS, PAYMENT_CATEGORIES, RECEIPT_CATEGORIES } from '../../finance/constants.js';
import { CATEGORY_LABELS, todayIso } from '../../finance/format.js';
import { parseAmount, sub, toPaise } from '../../finance/money.js';
import {
  ConfirmDialog,
  EmptyRow,
  ExportMenu,
  FigureCard,
  FigureGrid,
  FilterPanel,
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
  const lastVer = [...(state.verifications || [])].sort((a, b) => (a.verifiedAt < b.verifiedAt ? 1 : -1))[0];
  return (
    <PageStack>
      <Notice tone="info" title={`${CASH_ACCOUNT_NAME} is the only money account`}>
        Every receipt and payment goes through this one cash account. There are no bank, UPI or cheque accounts.
      </Notice>
      <FigureGrid>
        <FigureCard label="Opening cash" value={fmt.money(t.openingCash)} hint={state.config.openingCashDate ? `As on ${fmt.date(state.config.openingCashDate)}` : 'Set in Administration'} />
        <FigureCard label="Cash received" value={fmt.money(t.cashReceived)} tone="in" onClick={() => navigate('cash/received')} />
        <FigureCard label="Cash paid" value={fmt.money(t.cashPaid)} tone="out" onClick={() => navigate('cash/paid')} />
        <FigureCard label="Closing cash" value={fmt.money(t.currentCash)} onClick={() => navigate('cashmgmt/book')} />
        <FigureCard label="Today’s receipts" value={fmt.money(day.received)} tone="in" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Today’s payments" value={fmt.money(day.paid)} tone="out" onClick={() => navigate('cashmgmt/book', { from: today, to: today })} />
        <FigureCard label="Cash verification" value={lastVer ? lastVer.status : 'Not verified'} hint={lastVer ? `${fmt.date(lastVer.date)} · difference ${fmt.money(lastVer.difference)}` : 'Count the cash to verify'} tone={lastVer && toPaise(lastVer.difference) !== 0 ? 'out' : lastVer ? 'in' : undefined} onClick={() => navigate('cashmgmt/verify')} />
        <FigureCard label="Days closed" value={String((state.dayClosings || []).filter((d) => d.status === 'Closed').length)} onClick={() => navigate('cashmgmt/closing')} />
      </FigureGrid>
      <Panel>
        <PanelHeader title="Latest transactions" actions={<button type="button" className={buttonSecondary} onClick={() => navigate('cashmgmt/book')}>Open cash book</button>} />
        <Table head={<><Th>Date</Th><Th>Voucher</Th><Th mobile="wide">Party</Th><Th align="right">Cash in</Th><Th align="right">Cash out</Th><Th align="right">Balance</Th></>}>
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
  const set = (p) => setF((x) => ({ ...x, ...p }));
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
  const filterLine = [f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.partyId && parties.get(f.partyId)?.name, f.category && CATEGORY_LABELS[f.category], f.direction && (f.direction === 'in' ? 'Cash in' : 'Cash out'), f.voucher && `Voucher ${f.voucher}`, f.user && `Entered by ${f.user}`].filter(Boolean).join(' · ');
  const sumIn = rows.reduce((a, e) => a + toPaise(e.cashIn), 0) / 100;
  const sumOut = rows.reduce((a, e) => a + toPaise(e.cashOut), 0) / 100;
  const tables = () => [
    {
      title: 'Cash book',
      summary: [
        ['Opening cash', fmt.money(period.opening)],
        ['Cash received', fmt.money(period.received)],
        ['Cash paid', fmt.money(period.paid)],
        ['Closing cash', fmt.money(period.closing)],
      ],
      columns: [{ label: 'Date' }, { label: 'Voucher' }, { label: 'Transaction ID' }, { label: 'Party' }, { label: 'Description' }, { label: 'Cash in', align: 'right' }, { label: 'Cash out', align: 'right' }, { label: 'Running balance', align: 'right' }, { label: 'Entered by' }, { label: 'Status' }],
      rows: rows.map((e) => [fmt.date(e.tx.date), e.tx.voucherNo, e.tx.id, partyNames(e.tx, parties, groups), e.tx.description || CATEGORY_LABELS[e.tx.category], e.cashIn ? fmt.money(e.cashIn) : '', e.cashOut ? fmt.money(e.cashOut) : '', filtered ? '' : fmt.money(e.balance), e.tx.createdBy || '', txStatus(e.tx)]),
      totalRow: ['', '', '', '', 'Total', fmt.money(sumIn), fmt.money(sumOut), filtered ? '' : fmt.money(period.closing), '', ''],
    },
  ];
  const categories = [...RECEIPT_CATEGORIES, ...PAYMENT_CATEGORIES].filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i);
  return (
    <PageStack>
      <FilterPanel>
        <FormField label="From" htmlFor="cb-from">
          <input id="cb-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="To" htmlFor="cb-to">
          <input id="cb-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Party" htmlFor="cb-party">
          <select id="cb-party" value={f.partyId} onChange={(e) => set({ partyId: e.target.value })} className={controlClass}>
            <option value="">All</option>
            {[...state.parties].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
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
        <FormField label="Direction" htmlFor="cb-dir">
          <select id="cb-dir" value={f.direction} onChange={(e) => set({ direction: e.target.value })} className={controlClass}>
            <option value="">Both</option>
            <option value="in">Cash in</option>
            <option value="out">Cash out</option>
          </select>
        </FormField>
        <FormField label="Amount from" htmlFor="cb-min">
          <input id="cb-min" inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Amount to" htmlFor="cb-max">
          <input id="cb-max" inputMode="decimal" value={f.max} onChange={(e) => set({ max: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Voucher" htmlFor="cb-v">
          <input id="cb-v" value={f.voucher} onChange={(e) => set({ voucher: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Entered by" htmlFor="cb-u">
          <select id="cb-u" value={f.user} onChange={(e) => set({ user: e.target.value })} className={controlClass}>
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </FormField>
      </FilterPanel>
      <FigureGrid>
        <FigureCard label="Opening cash" value={fmt.money(period.opening)} />
        <FigureCard label="Cash received" value={fmt.money(period.received)} tone="in" />
        <FigureCard label="Cash paid" value={fmt.money(period.paid)} tone="out" />
        <FigureCard label="Closing cash" value={fmt.money(period.closing)} />
      </FigureGrid>
      <Panel>
        <PanelHeader title="Cash book" description={filtered ? 'Running balance is hidden while rows are filtered, because it only makes sense for the full book.' : 'Posted cash records in order. Reversals appear with their originals and net to zero.'} actions={<ExportMenu title="Cash book" getTables={tables} filterLine={filterLine} />} />
        <Table head={<><Th>Date</Th><Th>Voucher</Th><Th mobile="wide">Party</Th><Th mobile="wide">Description</Th><Th align="right">Cash in</Th><Th align="right">Cash out</Th><Th align="right">Balance</Th><Th mobile="hide">Entered by</Th><Th>Status</Th></>}>
          <tr className="bg-[#F9FAFB]">
            <Td>{f.from ? fmt.date(f.from) : 'Opening'}</Td>
            <Td />
            <Td />
            <Td>Opening cash</Td>
            <Td align="right" />
            <Td align="right" />
            <Td align="right">{fmt.money(period.opening)}</Td>
            <Td />
            <Td />
          </tr>
          {rows.length === 0 ? (
            <EmptyRow colSpan={9}>No cash records for these filters.</EmptyRow>
          ) : (
            rows.map((e) => (
              <tr key={e.tx.id} className={`cursor-pointer hover:bg-[#F9FAFB] ${e.tx.reversedBy || e.tx.reversalOf ? 'opacity-60' : ''}`} onClick={() => setOpen(e.tx.id)}>
                <Td className="whitespace-nowrap">{fmt.date(e.tx.date)}</Td>
                <Td className="whitespace-nowrap font-mono text-[12px]">{e.tx.voucherNo}</Td>
                <Td>{partyNames(e.tx, parties, groups)}</Td>
                <Td className="max-w-xs truncate">{e.tx.description || CATEGORY_LABELS[e.tx.category]}</Td>
                <Td align="right">{e.cashIn ? <Money value={e.cashIn} tone="in" /> : ''}</Td>
                <Td align="right">{e.cashOut ? <Money value={e.cashOut} tone="out" /> : ''}</Td>
                <Td align="right">{filtered ? '' : fmt.money(e.balance)}</Td>
                <Td className="text-[12px]">{e.tx.createdBy}</Td>
                <Td>
                  <StatusPill status={txStatus(e.tx)} />
                </Td>
              </tr>
            ))
          )}
          <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
            <Td>Closing</Td>
            <Td />
            <Td />
            <Td />
            <Td align="right">{fmt.money(sumIn)}</Td>
            <Td align="right">{fmt.money(sumOut)}</Td>
            <Td align="right">{fmt.money(period.closing)}</Td>
            <Td />
            <Td />
          </tr>
        </Table>
      </Panel>
      {open && <TxDetailDialog txId={open} onClose={() => setOpen(null)} />}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Denomination counter and verification                               */
/* ------------------------------------------------------------------ */

export function DenominationCounter({ record = true }) {
  const { books, fmt, run, actor, can } = useFinance();
  const [date, setDate] = useState(todayIso());
  const [counts, setCounts] = useState({});
  const [remarks, setRemarks] = useState('');
  const [errors, setErrors] = useState([]);
  const [saved, setSaved] = useState(null);
  const physical = svc.denominationTotal(counts);
  const system = useMemo(() => {
    const p = cashForPeriod(books, '', date);
    return p.closing;
  }, [books, date]);
  const diff = sub(physical, system);
  const save = () => {
    const r = run(svc.recordCashVerification, { date, counts, reason: remarks });
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    setSaved(r.record);
    setCounts({});
    setRemarks('');
  };
  return (
    <Panel>
      <PanelHeader title="Cash denomination count" description="Count the notes and coins. The physical total is compared with the cash book. A difference is recorded but does not change the books." />
      <PanelBody className="space-y-5">
        <FormErrors errors={errors} />
        {saved && <Notice tone={saved.status === 'Matched' ? 'success' : 'warning'} title={`Verification saved: ${saved.status}`} onClose={() => setSaved(null)}>{saved.status !== 'Matched' && 'The difference waits for Admin approval in Cash adjustments. The cash book is unchanged.'}</Notice>}
        <div className="grid max-w-xs grid-cols-1">
          <FormField label="Date" htmlFor="dn-date" required>
            <input id="dn-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={controlClass} />
          </FormField>
        </div>
        <Table head={<><Th>Denomination</Th><Th align="right">Quantity</Th><Th align="right">Total</Th></>}>
          {DENOMINATIONS.map((d) => (
            <tr key={d}>
              <Td className="font-semibold">₹{d}</Td>
              <Td align="right">
                <input aria-label={`Quantity of ₹${d}`} inputMode="numeric" value={counts[d] ?? ''} onChange={(e) => setCounts({ ...counts, [d]: e.target.value.replace(/[^\d]/g, '') })} className={`${controlClass} ml-auto w-24 text-right`} />
              </Td>
              <Td align="right">{fmt.money(d * (Number(counts[d]) || 0))}</Td>
            </tr>
          ))}
        </Table>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <ReadOnlyField label="System cash" value={fmt.money(system)} />
          <ReadOnlyField label="Physical cash" value={fmt.money(physical)} />
          <ReadOnlyField label="Difference" value={fmt.money(diff)} />
          <ReadOnlyField label={diff < 0 ? 'Shortage' : 'Excess'} value={toPaise(diff) === 0 ? 'None' : fmt.money(Math.abs(diff))} />
          <ReadOnlyField label="Verified by" value={actor.name} />
          <ReadOnlyField label="Approval status" value={toPaise(diff) === 0 ? 'Not needed' : 'Admin approval needed to adjust'} />
        </div>
        {record && (
          <>
            <FormField label={toPaise(diff) === 0 ? 'Remarks' : 'Remarks (required: explain the difference)'} htmlFor="dn-rem">
              <textarea id="dn-rem" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={controlClass} />
            </FormField>
            {can('cashVerification') && (
              <div className="flex justify-end">
                <button type="button" className={buttonPrimary} onClick={save}>
                  Save verification
                </button>
              </div>
            )}
          </>
        )}
      </PanelBody>
    </Panel>
  );
}

export function VerificationPage() {
  const { state, fmt } = useFinance();
  const list = [...(state.verifications || [])].sort((a, b) => (a.verifiedAt < b.verifiedAt ? 1 : -1));
  return (
    <PageStack>
      <DenominationCounter />
      <Panel>
        <PanelHeader title="Verification history" actions={<ExportMenu title="Cash verifications" getTables={() => [{ title: 'Cash verifications', columns: [{ label: 'Date' }, { label: 'System cash', align: 'right' }, { label: 'Physical cash', align: 'right' }, { label: 'Difference', align: 'right' }, { label: 'Status' }, { label: 'Verified by' }, { label: 'Remarks' }, { label: 'Adjustment' }], rows: list.map((v) => [fmt.date(v.date), fmt.money(v.expected), fmt.money(v.counted), fmt.money(v.difference), v.status, v.verifiedBy, v.reason, v.adjustmentStatus || '']) }]} />} />
        <VerificationTable list={list} />
      </Panel>
    </PageStack>
  );
}

function VerificationTable({ list, actions }) {
  const { fmt } = useFinance();
  return (
    <Table head={<><Th>Date</Th><Th align="right">System</Th><Th align="right">Physical</Th><Th align="right">Difference</Th><Th>Status</Th><Th mobile="hide">Verified by</Th><Th mobile="wide">Remarks</Th><Th>Adjustment</Th>{actions && <Th />}</>}>
      {list.length === 0 ? (
        <EmptyRow colSpan={actions ? 9 : 8}>No verifications.</EmptyRow>
      ) : (
        list.map((v) => (
          <tr key={v.id}>
            <Td>{fmt.date(v.date)}</Td>
            <Td align="right">{fmt.money(v.expected)}</Td>
            <Td align="right">{fmt.money(v.counted)}</Td>
            <Td align="right">
              <Money value={v.difference} tone={toPaise(v.difference) === 0 ? undefined : v.difference < 0 ? 'out' : 'in'} />
            </Td>
            <Td>
              <StatusPill status={v.status} />
            </Td>
            <Td>{v.verifiedBy}</Td>
            <Td className="max-w-xs truncate">{v.reason || '—'}</Td>
            <Td>{v.adjustmentStatus ? <StatusPill status={v.adjustmentStatus} /> : '—'}</Td>
            {actions && <Td align="right">{actions(v)}</Td>}
          </tr>
        ))
      )}
    </Table>
  );
}

export function CashAdjustmentsPage() {
  const { state, isAdmin, run } = useFinance();
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const list = (state.verifications || []).filter((v) => toPaise(v.difference) !== 0).sort((a, b) => (a.verifiedAt < b.verifiedAt ? 1 : -1));
  const adjTx = state.transactions.filter((t) => t.voucherNo?.startsWith(state.config.prefixes.adjustment) && t.direction);
  return (
    <PageStack>
      <Notice tone="info" title="Counted differences never change the books on their own">
        An Admin can approve an adjustment for a recorded difference. The adjustment is posted as a normal cash record with its own voucher, so it shows in the cash book and can be reversed.
      </Notice>
      <FormErrors errors={errors} />
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
        <PanelHeader title="Differences awaiting a decision" />
        <VerificationTable
          list={list}
          actions={(v) =>
            isAdmin && v.adjustmentStatus !== 'Approved' ? (
              <button type="button" className="text-[12px] font-semibold text-[#0F3D2E] hover:underline" onClick={() => setConfirm(v)}>
                Approve adjustment
              </button>
            ) : null
          }
        />
      </Panel>
      <p className="text-[12px] text-[#6B7280]">{adjTx.length} adjustment record(s) posted so far.</p>
      {confirm && (
        <ConfirmDialog
          title={`Post a cash adjustment for ${confirm.date}?`}
          message={`This posts a ${confirm.difference > 0 ? 'cash-in' : 'cash-out'} adjustment of ₹${Math.abs(confirm.difference)} so the books match the count.`}
          needReason
          confirmLabel="Approve and post"
          onClose={() => setConfirm(null)}
          onConfirm={(reason) => {
            const r = run(svc.approveCashAdjustment, { verificationId: confirm.id, reason });
            setConfirm(null);
            if (!r.ok) return setErrors(r.errors);
            setErrors([]);
            setMsg(`${r.record.voucherNo} posted.`);
          }}
        />
      )}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Day closing                                                         */
/* ------------------------------------------------------------------ */

export function DayClosingPage() {
  const { state, books, fmt, run, actor, can, isAdmin } = useFinance();
  const [date, setDate] = useState(todayIso());
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const [reopen, setReopen] = useState(null);
  const day = cashForPeriod(books, date, date);
  const verification = [...(state.verifications || [])].reverse().find((v) => v.date === date);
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
        <PanelHeader title="Day closing" description="Closing a day locks it: no cash record can be posted or reversed on a closed date until an Admin reopens it." />
        <PanelBody className="space-y-5">
          <FormErrors errors={errors} />
          {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <FormField label="Date" htmlFor="dc-date" required>
              <input id="dc-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={controlClass} />
            </FormField>
            <ReadOnlyField label="Opening cash" value={fmt.money(day.opening)} />
            <ReadOnlyField label="Total received" value={fmt.money(day.received)} />
            <ReadOnlyField label="Total paid" value={fmt.money(day.paid)} />
            <ReadOnlyField label="Expected closing cash" value={fmt.money(day.closing)} />
            <ReadOnlyField label="Physical cash" value={verification ? fmt.money(verification.counted) : 'Not counted'} hint={verification ? undefined : 'Count it in Cash verification first (optional).'} />
            <ReadOnlyField label="Difference" value={verification ? fmt.money(verification.difference) : '—'} />
            <ReadOnlyField label="Verified by" value={verification ? verification.verifiedBy : actor.name} />
            <ReadOnlyField label="Status" value={closed ? `Closed by ${closed.closedBy}` : 'Open'} />
          </div>
          <FormField label="Notes" htmlFor="dc-notes">
            <textarea id="dc-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={controlClass} />
          </FormField>
          {verification && toPaise(verification.difference) !== 0 && <Notice tone="warning" title="The count differs from the books">The day closes at the book figure. The difference stays recorded until an Admin approves an adjustment.</Notice>}
          <div className="flex justify-end gap-2">
            {closed ? (
              isAdmin && (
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
          actions={<ExportMenu title="Day closing" getTables={() => [{ title: 'Daily cash', columns: [{ label: 'Date' }, { label: 'Opening', align: 'right' }, { label: 'Received', align: 'right' }, { label: 'Paid', align: 'right' }, { label: 'Closing', align: 'right' }, { label: 'Status' }], rows: days.map((d) => [fmt.date(d.date), fmt.money(d.opening), fmt.money(d.received), fmt.money(d.paid), fmt.money(d.closing), history.find((h) => h.date === d.date)?.status || 'Open']) }]} />}
        />
        <Table head={<><Th>Date</Th><Th align="right">Opening</Th><Th align="right">Received</Th><Th align="right">Paid</Th><Th align="right">Closing</Th><Th>Status</Th></>}>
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
          message="Records can be posted on this date again. The reopening is kept in the audit log."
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
