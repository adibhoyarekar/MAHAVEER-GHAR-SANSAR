import { useMemo, useState } from 'react';
import { Undo2, Send, Trash2, X } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { unallocatedOf } from '../../finance/engine.js';
import { CATEGORY_LABELS, VISIBLE_CATEGORY_LABELS, KIND_LABELS, CREDIT_LABELS } from '../../finance/format.js';
import { sum, toPaise, parseAmount } from '../../finance/money.js';
import {
  ConfirmDialog,
  Dialog,
  EmptyRow,
  ExportMenu,
  FilterPanel,
  FormErrors,
  FormField,
  Money,
  Notice,
  PageStack,
  Panel,
  PanelHeader,
  PartySelect,
  StatusPill,
  Table,
  Td,
  Th,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  partyNames,
  txStatus,
  usePartyMaps,
} from './kit.jsx';

/** Full details of one record, with reverse / post / discard actions. */
export function TxDetailDialog({ txId, onClose }) {
  const { state, fmt, run, can, isAdmin, navigate } = useFinance();
  const { parties, groups } = usePartyMaps();
  const [confirm, setConfirm] = useState(null);
  const [errors, setErrors] = useState([]);
  const [done, setDone] = useState('');
  const t = state.transactions.find((x) => x.id === txId);
  if (!t) return null;
  const reversal = t.reversedBy ? state.transactions.find((x) => x.id === t.reversedBy) : null;
  const original = t.reversalOf ? state.transactions.find((x) => x.id === t.reversalOf) : null;
  const settlement = t.settlementId ? state.settlements.find((s) => s.id === t.settlementId) : null;
  const pending = t.kind === 'cash_in' && t.category === 'contribution' && t.status === 'Posted' && !t.reversedBy && !t.reversalOf ? unallocatedOf(t) : 0;
  const createPerm = t.direction === 'in' ? 'createCashReceipt' : t.direction === 'out' ? 'createCashPayment' : 'createContributionDue';

  const act = (op, input, message) => {
    const result = run(op, input);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setDone(message(result.record));
    setConfirm(null);
  };

  const rows = [
    ['Transaction ID', <span className="font-mono text-[12px]">{t.id}</span>],
    ['Entry', t.voucherNo],
    ['Type', KIND_LABELS[t.kind]],
    ['Category', CATEGORY_LABELS[t.category] || t.category],
    ['Date and time', `${fmt.date(t.date)}${t.time ? ` ${t.time}` : ''}`],
    ['Amount', <Money value={t.amount} tone={t.direction === 'in' ? 'in' : t.direction === 'out' ? 'out' : undefined} strong />],
    ['Cash effect', t.direction === 'in' ? 'Cash in' : t.direction === 'out' ? 'Cash out' : 'No cash moved'],
    ['Status', <StatusPill status={txStatus(t)} />],
    t.groupId && ['Group', groups.get(t.groupId)?.name],
    t.payeeName && ['Paid to', t.payeeName],
    t.expenseCategory && ['Expense category', t.expenseCategory],
    t.purpose && ['Purpose', t.purpose],
    t.expectedReturnDate && ['Expected return', fmt.date(t.expectedReturnDate)],
    t.creditType && ['What to do with the money', CREDIT_LABELS[t.creditType]],
    t.contributionCategory && ['Contribution category', t.contributionCategory],
    t.dueDate && ['Due date', fmt.date(t.dueDate)],
    settlement && ['Settlement', settlement.number],
    t.payerDescription && ['Payer', t.payerDescription],
    t.description && ['Description', t.description],
    t.remarks && ['Remarks', t.remarks],
    t.allocationNotes && ['Split notes', t.allocationNotes],
    t.attachment && ['Attachment', t.attachment],
    ['Entered by', `${t.createdBy} · ${fmt.dateTime(t.createdAt)}`],
    t.approvedBy && ['Recorded by', `${t.approvedBy} · ${fmt.dateTime(t.approvedAt)}`],
    t.source !== 'manual' && ['Source', t.source],
  ].filter(Boolean);

  return (
    <Dialog
      title={`${t.voucherNo} — ${KIND_LABELS[t.kind]}`}
      onClose={onClose}
      wide
      footer={
        <>
          {pending > 0 && can('allocateReceipts') && (
            <button type="button" className={buttonSecondary} onClick={() => { onClose(); navigate('settlement/unallocated', { tx: t.id }); }}>
              Split {fmt.money(pending)}
            </button>
          )}
          {t.status === 'Draft' && can(createPerm) && (
            <>
              <button type="button" className={buttonSecondary} onClick={() => setConfirm('discard')}>
                <Trash2 className="h-4 w-4" /> Discard draft
              </button>
              <button type="button" className={buttonPrimary} onClick={() => act(svc.postDraft, t.id, (r) => `${r.voucherNo} posted.`)}>
                <Send className="h-4 w-4" /> Save now
              </button>
            </>
          )}
          {t.status === 'Posted' && !t.reversedBy && !t.reversalOf && isAdmin && (
            <button type="button" className={buttonDanger} onClick={() => setConfirm('reverse')}>
              <Undo2 className="h-4 w-4" /> Cancel entry
            </button>
          )}
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {done && <Notice tone="success" title={done} />}
        <FormErrors errors={errors} />
        {reversal && <Notice tone="info">Reversed by {reversal.voucherNo} on {fmt.date(reversal.date)}. Both records stay in the books; together they net to zero.</Notice>}
        {original && <Notice tone="info">This record reverses {original.voucherNo}.</Notice>}
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[12px] text-[#6B7280]">{label}</dt>
              <dd className="mt-0.5 break-words text-[14px] text-[#111827]">{value}</dd>
            </div>
          ))}
        </dl>
        {(t.allocations.length > 0 || t.groupId) && (
          <div className="overflow-x-auto rounded-xl border border-[#E5E7EB]">
            <table className="w-full text-[13px]">
              <thead className="bg-[#F9FAFB] text-[12px] text-[#4B5563]">
                <tr>
                  <th className="px-4 py-2 text-left font-semibold">Party</th>
                  <th className="px-4 py-2 text-left font-semibold">Detail</th>
                  <th className="px-4 py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {t.allocations.map((a, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2">
                      <button type="button" className="font-semibold text-[#0F3D2E] hover:underline" onClick={() => { onClose(); navigate('parties/details', { id: a.partyId }); }}>
                        {parties.get(a.partyId)?.name || 'Unknown party'}
                      </button>
                    </td>
                    <td className="px-4 py-2 text-[#4B5563]">{[a.purpose, a.expectedReturnDate && `return by ${fmt.date(a.expectedReturnDate)}`, a.creditType && CREDIT_LABELS[a.creditType], a.fromCredit && `from ${CREDIT_LABELS[a.fromCredit]}`, a.toLedger && `against ${a.toLedger}`].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{fmt.money(a.amount)}</td>
                  </tr>
                ))}
                {pending > 0 && (
                  <tr className="bg-[#FFF7ED]">
                    <td className="px-4 py-2 font-semibold text-[#9A3412]">{groups.get(t.groupId)?.name || 'No group'} — not yet split</td>
                    <td className="px-4 py-2 text-[#9A3412]">Split among parties pending</td>
                    <td className="px-4 py-2 text-right tabular-nums text-[#9A3412]">{fmt.money(pending)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {confirm === 'reverse' && (
        <ConfirmDialog
          title={`Cancel entry ${t.voucherNo}?`}
          message={`A cancelling entry is recorded for ${fmt.money(t.amount)}${t.direction ? ` (${t.direction === 'in' ? 'cash out' : 'cash in'})` : ''}. The original stays in the books, marked reversed. Nothing is deleted.`}
          confirmLabel="Cancel this entry"
          danger
          needReason
          onClose={() => setConfirm(null)}
          onConfirm={(reason) => act(svc.reverseTransaction, { txId: t.id, reason }, (r) => `Cancelled with ${r.voucherNo}.`)}
        />
      )}
      {confirm === 'discard' && (
        <ConfirmDialog
          title={`Discard draft ${t.voucherNo}?`}
          message="Drafts never touched the books, so discarding one changes no balance. The discard is recorded in the audit history."
          confirmLabel="Discard draft"
          danger
          onClose={() => setConfirm(null)}
          onConfirm={() => {
            act(svc.discardDraft, t.id, () => 'Draft discarded.');
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

const DIRECTIONS = [
  { id: '', label: 'Any' },
  { id: 'in', label: 'Cash received' },
  { id: 'out', label: 'Cash paid' },
  { id: 'none', label: 'No cash (dues, adjustments)' },
];

export function TransactionsPage({ preset = {} }) {
  const { state, fmt, route, navigate } = useFinance();
  const { parties, groups } = usePartyMaps();
  const ids = route.params.ids ? new Set(route.params.ids.split(',')) : null;
  const openTx = route.params.tx || null;
  const [f, setF] = useState({ from: '', to: '', partyId: route.params.partyId || '', category: '', direction: preset.direction || '', status: '', min: '', max: '', voucher: '', user: '', q: '', ...preset });
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const users = [...new Set(state.transactions.map((t) => t.createdBy))].sort();

  const list = useMemo(() => {
    const min = parseAmount(f.min);
    const max = parseAmount(f.max);
    return [...state.transactions]
      .filter((t) => {
        if (ids && !ids.has(t.id)) return false;
        if (f.from && t.date < f.from) return false;
        if (f.to && t.date > f.to) return false;
        if (f.partyId && !t.allocations.some((a) => a.partyId === f.partyId) && !(t.groupId && parties.get(f.partyId)?.groupId === t.groupId)) return false;
        if (f.category && t.category !== f.category) return false;
        if (f.direction === 'none' ? t.direction : f.direction && t.direction !== f.direction) return false;
        if (f.status && txStatus(t) !== f.status) return false;
        if (!Number.isNaN(min) && f.min !== '' && t.amount < min) return false;
        if (!Number.isNaN(max) && f.max !== '' && t.amount > max) return false;
        if (f.voucher && !t.voucherNo.toLowerCase().includes(f.voucher.toLowerCase())) return false;
        if (f.user && t.createdBy !== f.user) return false;
        if (f.q) {
          const hay = `${t.voucherNo} ${t.id} ${t.description} ${t.remarks} ${partyNames(t, parties, groups)} ${t.payeeName}`.toLowerCase();
          if (!hay.includes(f.q.toLowerCase())) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date === b.date ? b.seq - a.seq : a.date < b.date ? 1 : -1));
  }, [state.transactions, f, ids, parties, groups]);

  const effective = list.filter((t) => t.status === 'Posted');
  const cashIn = sum(effective.filter((t) => t.direction === 'in'), (t) => t.amount);
  const cashOut = sum(effective.filter((t) => t.direction === 'out'), (t) => t.amount);
  const filterLine = [f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.partyId && parties.get(f.partyId)?.name, f.category && CATEGORY_LABELS[f.category], f.direction && DIRECTIONS.find((d) => d.id === f.direction)?.label, f.status, f.q && `“${f.q}”`].filter(Boolean).join(' · ');

  const tables = () => [
    {
      title: 'Transactions',
      columns: [{ label: 'Date' }, { label: 'Entry' }, { label: 'Transaction ID' }, { label: 'Type' }, { label: 'Category' }, { label: 'Party / payee' }, { label: 'Description' }, { label: 'Cash in', align: 'right' }, { label: 'Cash out', align: 'right' }, { label: 'Non-cash', align: 'right' }, { label: 'Status' }, { label: 'Entered by' }],
      rows: list.map((t) => [fmt.date(t.date), t.voucherNo, t.id, KIND_LABELS[t.kind], CATEGORY_LABELS[t.category] || t.category, partyNames(t, parties, groups), t.description, t.direction === 'in' ? fmt.money(t.amount) : '', t.direction === 'out' ? fmt.money(t.amount) : '', !t.direction ? fmt.money(t.amount) : '', txStatus(t), t.createdBy]),
      summary: [
        ['Records', String(list.length)],
        ['Recorded cash in', fmt.money(cashIn)],
        ['Recorded cash out', fmt.money(cashOut)],
      ],
    },
  ];

  return (
    <PageStack>
      {ids && (
        <Notice tone="info" title={`Showing ${ids.size} record(s) opened from a diagram or report`}>
          <button type="button" className="inline-flex items-center gap-1 font-semibold underline" onClick={() => navigate('cash/all')}>
            <X className="h-3.5 w-3.5" /> Show all transactions
          </button>
        </Notice>
      )}
      <FilterPanel
        footer={
          <>
            <span className="text-[12px] text-[#6B7280]">
              {list.length} records · in <Money value={cashIn} tone="in" /> · out <Money value={cashOut} tone="out" /> (saved)
            </span>
            <button type="button" className="text-[12px] font-semibold text-[#0F3D2E]" onClick={() => setF({ from: '', to: '', partyId: '', category: '', direction: '', status: '', min: '', max: '', voucher: '', user: '', q: '' })}>
              Clear filters
            </button>
          </>
        }
      >
        <FormField label="From" htmlFor="tx-from">
          <input id="tx-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="To" htmlFor="tx-to">
          <input id="tx-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Party" htmlFor="tx-party">
          <PartySelect id="tx-party" value={f.partyId} onChange={(partyId) => set({ partyId })} parties={state.parties} includeInactive placeholder="All parties" />
        </FormField>
        <FormField label="Category" htmlFor="tx-cat">
          <select id="tx-cat" value={f.category} onChange={(e) => set({ category: e.target.value })} className={controlClass}>
            <option value="">All categories</option>
            {Object.entries(VISIBLE_CATEGORY_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Direction" htmlFor="tx-dir">
          <select id="tx-dir" value={f.direction} onChange={(e) => set({ direction: e.target.value })} className={controlClass}>
            {DIRECTIONS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Status" htmlFor="tx-status">
          <select id="tx-status" value={f.status} onChange={(e) => set({ status: e.target.value })} className={controlClass}>
            <option value="">Any</option>
            {['Posted', 'Draft', 'Reversed', 'Reversal'].map((s) => (
              <option key={s} value={s}>{{ Posted: 'Recorded', Reversed: 'Cancelled by another entry', Reversal: 'Cancelling entry' }[s] || s}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Amount from" htmlFor="tx-min">
          <input id="tx-min" inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Amount to" htmlFor="tx-max">
          <input id="tx-max" inputMode="decimal" value={f.max} onChange={(e) => set({ max: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Entry number" htmlFor="tx-v">
          <input id="tx-v" value={f.voucher} onChange={(e) => set({ voucher: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Entered by" htmlFor="tx-user">
          <select id="tx-user" value={f.user} onChange={(e) => set({ user: e.target.value })} className={controlClass}>
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Search" htmlFor="tx-q">
          <input id="tx-q" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Entry, party, description" className={controlClass} />
        </FormField>
      </FilterPanel>

      <Panel>
        <PanelHeader title="All transactions" description="Every receipt, payment, due and adjustment. Saved records cannot be deleted. Cancel them with a cancelling entry instead." actions={<ExportMenu title="Transactions" getTables={tables} filterLine={filterLine} />} />
        <ul className="divide-y divide-[#EEF0F2] sm:hidden">
          {list.length === 0 && <li className="px-5 py-12 text-center text-[14px] text-[#4B5563]">No transactions match these filters.</li>}
          {list.slice(0, 500).map((t) => {
            const status = txStatus(t);
            const isIn = t.direction === 'in';
            const isOut = t.direction === 'out';
            return (
              <li key={t.id} className={t.reversedBy || t.reversalOf ? 'opacity-60' : ''}>
                <button type="button" onClick={() => navigate(route.path, { ...route.params, tx: t.id })} className="flex w-full items-start gap-3 px-4 py-3.5 text-left active:bg-[#F3F4F6]">
                  <span aria-hidden="true" className={`mt-1 h-9 w-1 shrink-0 rounded-full ${isIn ? 'bg-[#10B981]' : isOut ? 'bg-[#F87171]' : 'bg-[#93C5FD]'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-[#111827]">{partyNames(t, parties, groups)}</span>
                    {t.description && <span className="block truncate text-[12.5px] text-[#4B5563]">{t.description}</span>}
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[#6B7280]">
                      <span className="tabular-nums">{fmt.date(t.date)}</span>
                      <span className="font-mono">{t.voucherNo}</span>
                      {status !== 'Posted' && <StatusPill status={status} />}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {isIn && <span className="block text-[15px] font-bold tabular-nums text-[#047857]">+ {fmt.money(t.amount)}</span>}
                    {isOut && <span className="block text-[15px] font-bold tabular-nums text-[#B91C1C]">− {fmt.money(t.amount)}</span>}
                    {!t.direction && <span className="block text-[13px] font-semibold tabular-nums text-[#1D4ED8]">{t.kind === 'contribution_due' ? 'due ' : t.kind === 'adjustment' ? 'adj ' : ''}{fmt.money(t.amount)}</span>}
                    <span className="block text-[10.5px] text-[#6B7280]">{isIn ? 'cash in' : isOut ? 'cash out' : 'no cash'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="max-sm:hidden">
        <Table
          head={
            <>
              <Th>Date</Th>
              <Th>Entry</Th>
              <Th mobile="wide">Party / payee</Th>
              <Th align="right">Cash in</Th>
              <Th align="right">Cash out</Th>
              <Th>Status</Th>
              <Th mobile="hide">Entered by</Th>
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={7}>No transactions match these filters.</EmptyRow>
          ) : (
            list.slice(0, 500).map((t) => (
              <tr key={t.id} className={`cursor-pointer transition hover:bg-[#F9FAFB] ${t.reversedBy || t.reversalOf ? 'opacity-60' : ''}`} onClick={() => navigate(route.path, { ...route.params, tx: t.id })}>
                <Td className="whitespace-nowrap tabular-nums">{fmt.date(t.date)}</Td>
                <Td className="whitespace-nowrap font-mono text-[12px]">{t.voucherNo}</Td>
                <Td className="max-w-xs">
                  <div className="truncate font-medium text-[#111827]">{partyNames(t, parties, groups)}</div>
                  {t.description && <div className="truncate text-[12px] text-[#6B7280]">{t.description}</div>}
                </Td>
                <Td align="right">{t.direction === 'in' ? <Money value={t.amount} tone="in" /> : !t.direction && t.kind === 'contribution_due' ? <span className="text-[12px] text-[#1D4ED8]">due {fmt.money(t.amount)}</span> : ''}</Td>
                <Td align="right">{t.direction === 'out' ? <Money value={t.amount} tone="out" /> : !t.direction && t.kind === 'adjustment' ? <span className="text-[12px] text-[#6D28D9]">adj {fmt.money(t.amount)}</span> : ''}</Td>
                <Td>
                  <StatusPill status={txStatus(t)} />
                </Td>
                <Td className="whitespace-nowrap">{t.createdBy}</Td>
              </tr>
            ))
          )}
        </Table>
        </div>
        {list.length > 500 && <p className="border-t border-[#E5E7EB] px-5 py-3 text-[12px] text-[#6B7280]">Showing the latest 500 of {list.length}. Narrow the filters or export to see all.</p>}
      </Panel>
      {openTx && <TxDetailDialog txId={openTx} onClose={() => navigate(route.path, { ...route.params, tx: undefined })} />}
    </PageStack>
  );
}

export function hasPendingAmount(t) {
  return toPaise(unallocatedOf(t)) > 0;
}
