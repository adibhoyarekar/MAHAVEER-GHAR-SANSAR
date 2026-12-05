/**
 * One party's complete financial profile: summary figures, separate
 * contribution and credit ledgers, a combined statement, the
 * party's diagrams and its settlement position.
 */
import { useId, useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { ledgerForPeriod, isLedgerEffective } from '../../finance/engine.js';
import { generatePartyVisualizationData } from '../../finance/viz.js';
import { CATEGORY_LABELS, VISIBLE_CATEGORY_LABELS, CREDIT_LABELS, KIND_LABELS, monthLabel, todayIso } from '../../finance/format.js';
import { add, maxMoney, parseAmount, sum } from '../../finance/money.js';
import { FORM_CREDIT_TYPES } from '../../finance/constants.js';
import {
  ConfirmDialog,
  Dialog,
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
  Pill,
  StatusPill,
  Table,
  Tabs,
  Td,
  Th,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  txStatus,
} from './kit.jsx';
import { BarChart, Progress, SERIES } from './charts.jsx';
import { MoneyFlowDiagram, StepFlowDiagram, TimelineDiagram } from './diagrams.jsx';

export function PartyProfile({ partyId, initialTab = 'statement' }) {
  const { state, books, fmt, navigate } = useFinance();
  const [tab, setTab] = useState(initialTab);
  const s = books.parties.get(partyId);
  const party = s?.party;
  const viz = useMemo(() => (s ? generatePartyVisualizationData(state, books, partyId) : null), [state, books, partyId, s]);
  if (!s) return null;
  const sum1 = viz.summary;
  const group = state.groups.find((g) => g.id === party.groupId);

  return (
    <PageStack>
      <Panel>
        <PanelBody>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-[20px] font-bold text-[#111827]">{party.name}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#4B5563]">
                <span className="font-mono">{party.code}</span>
                <span>·</span>
                <span>{party.type}</span>
                {group && (
                  <>
                    <span>·</span>
                    <span>
                      {group.name} ({group.type === 'financial' ? 'financial group' : 'reporting group'})
                    </span>
                  </>
                )}
                <StatusPill status={party.status} />
              </div>
              <div className="mt-1 text-[12px] text-[#6B7280]">{[party.mobile, party.email, [party.city, party.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
            </div>
            {party.legacyReview && <Pill tone="orange">Legacy balance {fmt.money(party.legacyReview.amount)} {party.legacyReview.nature} — pending review</Pill>}
          </div>
        </PanelBody>
      </Panel>
      <FigureGrid>
        <FigureCard label="Old unpaid contribution (at start)" value={fmt.money(sum1.openingContributionDue)} hint={sum1.contributionCharges ? `+ ${fmt.money(sum1.contributionCharges)} new charges` : 'No new charges'} />
        <FigureCard label="Contribution paid" value={fmt.money(sum1.contributionPaid)} tone="in" />
        <FigureCard label="Contribution still unpaid" value={fmt.money(sum1.contributionOutstanding)} tone="out" onClick={() => setTab('contribution')} />
        <FigureCard label="Extra contribution paid" value={fmt.money(sum1.contributionCredit)} tone="credit" onClick={() => setTab('credit')} />
        <FigureCard label="Total we have to return" value={fmt.money(sum1.totalCredit)} tone="credit" hint={sum1.otherCredit ? `incl. ${fmt.money(sum1.otherCredit)} other approved` : undefined} onClick={() => setTab('credit')} />
      </FigureGrid>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'statement', label: 'Complete statement' },
          { id: 'contribution', label: 'We have to get account' },
          { id: 'credit', label: 'We have to return account' },
          { id: 'visual', label: 'Diagrams' },
          { id: 'settlement', label: 'Settle-up' },
        ]}
      />
      {tab === 'statement' && <PartyStatement partyId={partyId} />}
      {tab === 'contribution' && <LedgerTable partyId={partyId} ledger="contribution" />}
      {tab === 'credit' && <CreditLedger partyId={partyId} />}
      {tab === 'visual' && <PartyDiagrams partyId={partyId} viz={viz} />}
      {tab === 'settlement' && <SettlementBreakdown partyId={partyId} onOpen={() => navigate('settlement/party', { id: partyId })} />}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Complete statement with filters                                     */
/* ------------------------------------------------------------------ */

export function PartyStatement({ partyId }) {
  const { state, books, fmt, navigate } = useFinance();
  const uid = useId();
  const s = books.parties.get(partyId);
  const [f, setF] = useState({ from: '', to: '', category: '', ledger: '', direction: '', min: '', max: '', voucher: '', q: '' });
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const rows = useMemo(() => {
    const entryBy = (ledger) => new Map((s.entries[ledger] || []).map((e) => [e.txId, e]));
    const contrib = entryBy('contribution');
    const adv = entryBy('advance');
    const credit = new Map();
    for (const e of s.entries.credit) credit.set(e.txId, [...(credit.get(e.txId) || []), e]);
    const min = parseAmount(f.min);
    const max = parseAmount(f.max);
    return state.transactions
      .filter((t) => t.status === 'Posted' && t.allocations.some((a) => a.partyId === partyId))
      .sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1))
      .map((t) => {
        const amount = sum(t.allocations.filter((a) => a.partyId === partyId), (a) => a.amount);
        const ledger = t.category === 'contribution' && t.kind !== 'adjustment' ? 'contribution' : ['advance', 'advance_return', 'advance_writeoff'].includes(t.category) ? 'advance' : t.kind === 'adjustment' || ['refund', 'settlement'].includes(t.category) ? 'credit' : 'cash';
        const c = contrib.get(t.id);
        const a = adv.get(t.id);
        const cr = credit.get(t.id) || [];
        return {
          t,
          amount,
          ledger,
          cashIn: t.direction === 'in' && isLedgerEffective(t) ? amount : 0,
          cashOut: t.direction === 'out' && isLedgerEffective(t) ? amount : 0,
          contributionAfter: c ? c.remaining : null,
          advanceAfter: a ? a.outstanding : null,
          creditNote: cr.map((e) => `${e.kind} ${CREDIT_LABELS[e.type]} ${fmt.money(e.amount)}`).join('; '),
        };
      })
      .filter((r) => {
        const t = r.t;
        if (f.from && t.date < f.from) return false;
        if (f.to && t.date > f.to) return false;
        if (f.category && t.category !== f.category) return false;
        if (f.ledger && r.ledger !== f.ledger) return false;
        if (f.direction === 'in' && t.direction !== 'in') return false;
        if (f.direction === 'out' && t.direction !== 'out') return false;
        if (f.min !== '' && !Number.isNaN(min) && r.amount < min) return false;
        if (f.max !== '' && !Number.isNaN(max) && r.amount > max) return false;
        if (f.voucher && !t.voucherNo.toLowerCase().includes(f.voucher.toLowerCase())) return false;
        if (f.q && !`${t.description} ${t.remarks} ${t.voucherNo}`.toLowerCase().includes(f.q.toLowerCase())) return false;
        return true;
      });
  }, [state.transactions, s, partyId, f, fmt]);

  const contributionPeriod = ledgerForPeriod(s, 'contribution', f.from, f.to);
  const filterLine = [`${s.party.name} (${s.party.code})`, f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.ledger && `${f.ledger} ledger`, f.category && CATEGORY_LABELS[f.category]].filter(Boolean).join(' · ');
  const tables = () => [
    {
      title: `Statement — ${s.party.name}`,
      summary: [
        ['Contribution unpaid at start', fmt.money(contributionPeriod.opening)],
        ['Contribution unpaid at end', fmt.money(maxMoney(contributionPeriod.closing, 0))],
        ['Money available', fmt.money(s.totalCredit)],
      ],
      columns: [{ label: 'Date' }, { label: 'Entry' }, { label: 'Account' }, { label: 'Category' }, { label: 'Description' }, { label: 'Cash in', align: 'right' }, { label: 'Cash out', align: 'right' }, { label: 'Non-cash', align: 'right' }, { label: 'Contribution unpaid after', align: 'right' }, { label: 'We have to return' }, { label: 'Status' }],
      rows: rows.map((r) => [fmt.date(r.t.date), r.t.voucherNo, r.ledger, CATEGORY_LABELS[r.t.category] || r.t.category, r.t.description, r.cashIn ? fmt.money(r.cashIn) : '', r.cashOut ? fmt.money(r.cashOut) : '', !r.t.direction ? fmt.money(r.amount) : '', r.contributionAfter !== null ? fmt.money(maxMoney(r.contributionAfter, 0)) : '', r.creditNote, txStatus(r.t)]),
    },
    {
      title: 'We have to get account',
      columns: [{ label: 'Date' }, { label: 'Entry' }, { label: 'Charge', align: 'right' }, { label: 'Received', align: 'right' }, { label: 'Correction', align: 'right' }, { label: 'Extra paid', align: 'right' }, { label: 'Remaining', align: 'right' }],
      rows: [['', 'At start', '', '', '', '', fmt.money(contributionPeriod.opening)], ...contributionPeriod.rows.map((e) => [fmt.date(e.date), e.voucherNo, e.charge ? fmt.money(e.charge) : '', e.received ? fmt.money(e.received) : '', e.adjustment ? fmt.money(e.adjustment) : '', e.creditCreated ? fmt.money(e.creditCreated) : '', fmt.money(maxMoney(e.remaining, 0))])],
      totalRow: ['', 'Closing', '', '', '', '', fmt.money(maxMoney(contributionPeriod.closing, 0))],
    },
    {
      title: 'We have to return',
      columns: [{ label: 'Created' }, { label: 'Type' }, { label: 'Source' }, { label: 'Original', align: 'right' }, { label: 'Used', align: 'right' }, { label: 'Refunded', align: 'right' }, { label: 'Available', align: 'right' }, { label: 'Status' }],
      rows: s.credits.map((c) => [fmt.date(c.date), CREDIT_LABELS[c.type], c.sourceLabel, fmt.money(c.original), fmt.money(c.used), fmt.money(c.refunded), fmt.money(c.available), c.status]),
    },
  ];

  return (
    <PageStack>
      <FilterPanel>
        <FormField label="From date" htmlFor={`${uid}-f`}>
          <input id={`${uid}-f`} type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="To date" htmlFor={`${uid}-t`}>
          <input id={`${uid}-t`} type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Transaction category" htmlFor={`${uid}-c`}>
          <select id={`${uid}-c`} value={f.category} onChange={(e) => set({ category: e.target.value })} className={controlClass}>
            <option value="">All</option>
            {Object.entries(VISIBLE_CATEGORY_LABELS).map(([id, l]) => (
              <option key={id} value={id}>
                {l}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Account category" htmlFor={`${uid}-l`}>
          <select id={`${uid}-l`} value={f.ledger} onChange={(e) => set({ ledger: e.target.value })} className={controlClass}>
            <option value="">All accounts</option>
            <option value="contribution">Contribution</option>
            <option value="credit">We have to return</option>
            <option value="cash">Other cash</option>
          </select>
        </FormField>
        <FormField label="Cash received / paid" htmlFor={`${uid}-d`}>
          <select id={`${uid}-d`} value={f.direction} onChange={(e) => set({ direction: e.target.value })} className={controlClass}>
            <option value="">Both</option>
            <option value="in">Cash received</option>
            <option value="out">Cash paid</option>
          </select>
        </FormField>
        <FormField label="Amount from" htmlFor={`${uid}-min`}>
          <input id={`${uid}-min`} inputMode="decimal" value={f.min} onChange={(e) => set({ min: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Amount to" htmlFor={`${uid}-max`}>
          <input id={`${uid}-max`} inputMode="decimal" value={f.max} onChange={(e) => set({ max: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Entry number" htmlFor={`${uid}-v`}>
          <input id={`${uid}-v`} value={f.voucher} onChange={(e) => set({ voucher: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Search" htmlFor={`${uid}-q`}>
          <input id={`${uid}-q`} value={f.q} onChange={(e) => set({ q: e.target.value })} className={controlClass} />
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader
          title="Complete party statement"
          description="Every recorded entry for this party, in order, with each account's balance after it. Ledgers are kept separate; there is no single combined balance."
          actions={<ExportMenu title={`Party statement — ${s.party.name}`} getTables={tables} filterLine={filterLine} />}
        />
        <Table
          head={
            <>
              <Th>Date</Th>
              <Th>Entry</Th>
              <Th>Account</Th>
              <Th mobile="wide">Description</Th>
              <Th align="right">Cash in</Th>
              <Th align="right">Cash out</Th>
              <Th align="right">We have to get</Th>
              <Th>We have to return</Th>
            </>
          }
        >
          <tr className="bg-[#F9FAFB]">
            <Td>{f.from ? fmt.date(f.from) : 'Opening'}</Td>
            <Td>—</Td>
            <Td>At start</Td>
            <Td>Balances brought forward</Td>
            <Td align="right" />
            <Td align="right" />
            <Td align="right">{fmt.money(contributionPeriod.opening)}</Td>
            <Td />
          </tr>
          {rows.length === 0 ? (
            <EmptyRow colSpan={8}>No records for these filters.</EmptyRow>
          ) : (
            rows.map((r) => (
              <tr key={r.t.id} className={`cursor-pointer hover:bg-[#F9FAFB] ${r.t.reversedBy || r.t.reversalOf ? 'opacity-60' : ''}`} onClick={() => navigate('cash/all', { tx: r.t.id })}>
                <Td className="whitespace-nowrap tabular-nums">{fmt.date(r.t.date)}</Td>
                <Td className="whitespace-nowrap font-mono text-[12px]">{r.t.voucherNo}</Td>
                <Td className="capitalize">{r.ledger}</Td>
                <Td className="max-w-xs">
                  <div className="truncate">{r.t.description || CATEGORY_LABELS[r.t.category]}</div>
                  {(r.t.reversedBy || r.t.reversalOf) && <div className="text-[12px] text-[#6B7280]">{txStatus(r.t)}</div>}
                </Td>
                <Td align="right">{r.cashIn ? <Money value={r.cashIn} tone="in" /> : ''}</Td>
                <Td align="right">{r.cashOut ? <Money value={r.cashOut} tone="out" /> : !r.t.direction ? <span className="text-[12px] text-[#1D4ED8]">{fmt.money(r.amount)} {r.t.kind === 'contribution_due' ? 'due' : 'adj'}</span> : ''}</Td>
                <Td align="right">{r.contributionAfter !== null ? fmt.money(maxMoney(r.contributionAfter, 0)) : ''}</Td>
                <Td className="text-[12px] text-[#6D28D9]">{r.creditNote}</Td>
              </tr>
            ))
          )}
          <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
            <Td>At end</Td>
            <Td />
            <Td />
            <Td />
            <Td align="right">
              <Money value={sum(rows, (r) => r.cashIn)} tone="in" />
            </Td>
            <Td align="right">
              <Money value={sum(rows, (r) => r.cashOut)} tone="out" />
            </Td>
            <Td align="right">{fmt.money(maxMoney(contributionPeriod.closing, 0))}</Td>
            <Td className="text-[#6D28D9]">{fmt.money(s.totalCredit)}</Td>
          </tr>
        </Table>
      </Panel>
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Ledgers                                                             */
/* ------------------------------------------------------------------ */

export function LedgerTable({ partyId }) {
  const { books, fmt, navigate } = useFinance();
  const s = books.parties.get(partyId);
  const [range, setRange] = useState({ from: '', to: '' });
  const p = ledgerForPeriod(s, 'contribution', range.from, range.to);
  const totalDue = add(s.contribution.opening, s.contribution.charges);
  return (
    <Panel>
      <PanelHeader
        title="We have to get account"
        description="Old unpaid amount + new charges − contributions applied − approved adjustments = remaining. Anything paid above what was due is shown as credit created, not as a negative due."
        actions={
          <ExportMenu
            title={`We have to get account — ${s.party.name}`}
            getTables={() => [
              {
                title: 'We have to get account',
                columns: [{ label: 'Date' }, { label: 'Entry' }, { label: 'Old balance / new amount', align: 'right' }, { label: 'Received', align: 'right' }, { label: 'Correction', align: 'right' }, { label: 'Remaining', align: 'right' }, { label: 'Extra paid', align: 'right' }],
                rows: [['', 'At start', fmt.money(p.opening), '', '', fmt.money(p.opening), ''], ...p.rows.map((e) => [fmt.date(e.date), e.voucherNo, e.charge ? fmt.money(e.charge) : '', e.received ? fmt.money(e.received) : '', e.adjustment ? fmt.money(e.adjustment) : '', fmt.money(maxMoney(e.remaining, 0)), e.creditCreated ? fmt.money(e.creditCreated) : ''])],
                totalRow: ['', 'Closing', '', '', '', fmt.money(maxMoney(p.closing, 0)), ''],
              },
            ]}
          />
        }
      />
      <PanelBody className="space-y-4">
        <Progress label="Contribution paid" done={s.contribution.applied + s.contribution.adjustments} total={totalDue} detail={`Remaining ${fmt.money(maxMoney(s.contribution.outstanding, 0))}${s.contribution.creditCreated ? ` · excess ${fmt.money(s.contribution.creditCreated)} kept as credit` : ''}`} />
        <div className="grid max-w-md grid-cols-2 gap-3">
          <FormField label="From" htmlFor="cl-from">
            <input id="cl-from" type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="To" htmlFor="cl-to">
            <input id="cl-to" type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} className={controlClass} />
          </FormField>
        </div>
      </PanelBody>
      <Table
        head={
          <>
            <Th>Date</Th>
            <Th>Entry</Th>
            <Th align="right">Old balance / new amount</Th>
            <Th align="right">Received</Th>
            <Th align="right">Correction</Th>
            <Th align="right">Remaining</Th>
            <Th align="right">Extra paid</Th>
          </>
        }
      >
        <tr className="bg-[#F9FAFB]">
          <Td>{range.from ? fmt.date(range.from) : fmt.date(s.party.effectiveDate)}</Td>
          <Td>At start</Td>
          <Td align="right">{fmt.money(p.opening)}</Td>
          <Td align="right" />
          <Td align="right" />
          <Td align="right">{fmt.money(p.opening)}</Td>
          <Td align="right" />
        </tr>
        {p.rows.map((e) => (
          <tr key={`${e.txId}-${e.kind}`} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('cash/all', { tx: e.txId })}>
            <Td className="tabular-nums">{fmt.date(e.date)}</Td>
            <Td className="font-mono text-[12px]">{e.voucherNo}</Td>
            <Td align="right">{e.charge ? <span className="text-[#1D4ED8]">{fmt.money(e.charge)}</span> : ''}</Td>
            <Td align="right">{e.received ? <Money value={e.received} tone="in" /> : ''}</Td>
            <Td align="right">{e.adjustment ? fmt.money(e.adjustment) : ''}</Td>
            <Td align="right">
              <Money value={maxMoney(e.remaining, 0)} tone={e.remaining > 0 ? 'out' : undefined} />
            </Td>
            <Td align="right">{e.creditCreated ? <Money value={e.creditCreated} tone="credit" /> : ''}</Td>
          </tr>
        ))}
        <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
          <Td>At end</Td>
          <Td />
          <Td align="right" />
          <Td align="right" />
          <Td align="right" />
          <Td align="right">{fmt.money(maxMoney(p.closing, 0))}</Td>
          <Td align="right" />
        </tr>
      </Table>
    </Panel>
  );
}

export function CreditLedger({ partyId }) {
  const { books, fmt, can, navigate, run, logEvent, isAdmin } = useFinance();
  const s = books.parties.get(partyId);
  const [action, setAction] = useState(null);
  const [msg, setMsg] = useState('');
  return (
    <PageStack>
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
        <PanelHeader
          title="We have to return"
          description="Money the company owes this party, kept by type. A credit can be retained, refunded in cash, or (with Admin approval) used against this same party's own balance. It is never moved to another party."
          actions={
            isAdmin && (
              <button type="button" className={buttonSecondary} onClick={() => setAction({ type: 'new' })}>
                Approve other amount
              </button>
            )
          }
        />
        <Table
          head={
            <>
              <Th>We have to return</Th>
              <Th>Type</Th>
              <Th>Source</Th>
              <Th align="right">Original</Th>
              <Th align="right">Used</Th>
              <Th align="right">Refunded</Th>
              <Th align="right">Available</Th>
              <Th>Status</Th>
              <Th />
            </>
          }
        >
          {s.credits.length === 0 ? (
            <EmptyRow colSpan={9}>This party has no credits.</EmptyRow>
          ) : (
            s.credits.map((c) => (
              <tr key={c.id}>
                <Td>{fmt.date(c.date)}</Td>
                <Td>
                  <Pill tone="purple">{CREDIT_LABELS[c.type]}</Pill>
                </Td>
                <Td>
                  {c.sourceTxId ? (
                    <button type="button" className="font-mono text-[12px] font-semibold text-[#0F3D2E] hover:underline" onClick={() => navigate('cash/all', { tx: c.sourceTxId })}>
                      {c.sourceLabel}
                    </button>
                  ) : (
                    c.sourceLabel
                  )}
                </Td>
                <Td align="right">{fmt.money(c.original)}</Td>
                <Td align="right">{fmt.money(c.used)}</Td>
                <Td align="right">{fmt.money(c.refunded)}</Td>
                <Td align="right">
                  <Money value={c.available} tone="credit" strong />
                </Td>
                <Td>
                  <StatusPill status={c.status} />
                </Td>
                <Td align="right">
                  {c.available > 0 && can('manageCredits') && (
                    <div className="flex justify-end gap-3 text-[12px] font-semibold">
                      <button type="button" className="text-[#6B7280]" onClick={() => { logEvent({ module: 'Party Credits', action: 'Kept with us', recordId: c.sourceLabel, description: `Decided to retain ${fmt.money(c.available)} ${CREDIT_LABELS[c.type]} credit for ${s.party.name}.` }); setMsg('Recorded: credit retained.'); }}>
                        Retain
                      </button>
                      <button type="button" className="text-[#6D28D9]" onClick={() => setAction({ type: 'refund', creditType: c.type, max: s.creditTotals[c.type] })}>
                        Refund
                      </button>
                      {isAdmin && (
                        <button type="button" className="text-[#0F3D2E]" onClick={() => setAction({ type: 'adjust', creditType: c.type, max: s.creditTotals[c.type] })}>
                          Adjust
                        </button>
                      )}
                    </div>
                  )}
                </Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
      {action && <CreditActionDialog partyId={partyId} action={action} onClose={() => setAction(null)} onDone={(m) => { setMsg(m); setAction(null); }} run={run} />}
    </PageStack>
  );
}

function CreditActionDialog({ partyId, action, onClose, onDone, run }) {
  const { books, fmt } = useFinance();
  const s = books.parties.get(partyId);
  const [form, setForm] = useState({ amount: action.max ? String(action.max) : '', date: todayIso(), reason: '', creditType: action.creditType || 'other_approved', toLedger: 'contribution' });
  const [errors, setErrors] = useState([]);
  const titles = { refund: 'Pay it back in cash', adjust: 'Use it against what this party owes', new: 'Approve other amount' };
  const submit = () => {
    let result;
    if (action.type === 'refund') result = run(svc.refundPartyCredit, { partyId, amount: form.amount, date: form.date, creditType: form.creditType, description: form.reason || 'Credit refund' });
    if (action.type === 'adjust') result = run(svc.adjustPartyCredit, { partyId, amount: form.amount, date: form.date, fromCredit: form.creditType, toLedger: form.toLedger, reason: form.reason });
    if (action.type === 'new') result = run(svc.createPartyCredit, { partyId, amount: form.amount, date: form.date, reason: form.reason });
    if (!result.ok) return setErrors(result.errors);
    onDone(`${result.record.voucherNo} posted.`);
  };
  const target = maxMoney(s.contribution.outstanding, 0);
  return (
    <Dialog
      title={titles[action.type]}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={buttonPrimary} onClick={submit}>
            {action.type === 'refund' ? 'Pay back now' : action.type === 'adjust' ? 'Save correction' : 'Approve amount'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <FormErrors errors={errors} />
        {action.type === 'refund' && <p className="text-[13px] text-[#4B5563]">Cash is paid out of Company Cash and the credit is reduced. Available: {fmt.money(action.max)}.</p>}
        {action.type === 'adjust' && <p className="text-[13px] text-[#4B5563]">No cash moves. The credit is reduced and the same amount comes off {s.party.name}’s {form.toLedger} balance (owed now {fmt.money(target)}).</p>}
        {action.type === 'new' && <p className="text-[13px] text-[#4B5563]">Records an amount the company owes {s.party.name} for another approved reason. No cash moves until it is refunded.</p>}
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Amount (₹)" htmlFor="ca-amt" required>
            <input id="ca-amt" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="Date" htmlFor="ca-date" required>
            <input id="ca-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={controlClass} />
          </FormField>
          {action.type !== 'new' && (
            <FormField label="What to do with the money" htmlFor="ca-type">
              <select id="ca-type" value={form.creditType} onChange={(e) => setForm({ ...form, creditType: e.target.value })} className={controlClass}>
                {FORM_CREDIT_TYPES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({fmt.money(s.creditTotals[c.id])})
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {action.type === 'adjust' && (
            <FormField label="Against" htmlFor="ca-led">
              <select id="ca-led" value={form.toLedger} onChange={(e) => setForm({ ...form, toLedger: e.target.value })} className={controlClass}>
                <option value="contribution">We have to get</option>
              </select>
            </FormField>
          )}
          <FormField label={action.type === 'refund' ? 'Note' : 'Reason (required)'} htmlFor="ca-reason" className="col-span-2">
            <input id="ca-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={controlClass} />
          </FormField>
        </div>
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Diagrams for one party                                              */
/* ------------------------------------------------------------------ */

export function contributionSteps(sum1, txIdsFor) {
  return [
    { label: 'Old unpaid contribution (at start)', amount: sum1.openingContributionDue, op: 'start', tone: 'neutral' },
    { label: 'New contribution charges', amount: sum1.contributionCharges, op: 'add', tone: 'info', txIds: txIdsFor?.('charge') },
    { label: 'Contributions received', amount: sum1.contributionApplied, op: 'sub', tone: 'in', txIds: txIdsFor?.('received') },
    { label: 'Approved adjustments', amount: sum1.contributionAdjusted, op: 'sub', tone: 'neutral' },
    { label: 'Contribution still unpaid', amount: sum1.contributionOutstanding, op: 'total', tone: 'out' },
  ];
}

export function PartyDiagrams({ partyId, viz }) {
  const { books, fmt, navigate } = useFinance();
  const s = books.parties.get(partyId);
  const sum1 = viz.summary;
  const idsOf = (kind) => s.entries.contribution.filter((e) => e.kind === kind).map((e) => e.txId);
  const openIds = (ids) => ids && ids.length && navigate('cash/all', { ids: ids.join(',') });
  const steps = contributionSteps(sum1, idsOf);
  const credits = [];
  if (sum1.contributionCredit > 0 || s.contribution.creditCreated > 0) credits.push({ label: 'Extra contribution paid', amount: sum1.contributionCredit, tone: 'credit', from: 2, note: `${fmt.money(s.contribution.creditCreated)} paid above what was due` });
  return (
    <PageStack>
      <Panel>
        <PanelHeader title="Money flow" description="Every cash movement between this party and Company Cash. Click an arrow to open the records behind it." />
        <PanelBody>
          <MoneyFlowDiagram title={`Money flow — ${s.party.name}`} flow={viz.flow} onEdgeClick={(e) => openIds(e.txIds)} onNodeClick={() => {}} />
        </PanelBody>
      </Panel>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Contribution flow" />
          <PanelBody>
            <StepFlowDiagram title={`Contribution flow — ${s.party.name}`} steps={steps} branch={credits} onStepClick={(st) => openIds(st.txIds)} caption="Old unpaid amount + new charges − contributions applied − adjustments = outstanding. Excess payments branch off as credit." />
          </PanelBody>
        </Panel>
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Progress" />
          <PanelBody className="space-y-5">
            <Progress label="Contribution payment progress" done={add(sum1.contributionApplied, sum1.contributionAdjusted)} total={add(sum1.openingContributionDue, sum1.contributionCharges)} />
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Monthly transactions" />
          <PanelBody>
            <BarChart
              data={viz.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), values: { in: m.cashIn, out: m.cashOut } }))}
              series={[
                { key: 'in', label: 'Cash received', color: SERIES.in },
                { key: 'out', label: 'Cash paid', color: SERIES.out },
              ]}
              onSelect={(d) => navigate('cash/all', { partyId, from: `${d.key}-01` })}
            />
          </PanelBody>
        </Panel>
      </div>
      <Panel>
        <PanelHeader title="Cash transaction timeline" />
        <PanelBody>
          <TimelineDiagram title={`Timeline — ${s.party.name}`} events={viz.timeline} onEventClick={(e) => navigate('cash/all', { tx: e.id })} />
        </PanelBody>
      </Panel>
      <SettlementBreakdown partyId={partyId} />
    </PageStack>
  );
}

export function SettlementBreakdown({ partyId, onOpen }) {
  const { books, fmt } = useFinance();
  const s = books.parties.get(partyId);
  const pos = useMemo(() => {
    const st = {
      contributionReceivable: maxMoney(s.contribution.outstanding, 0),
      contributionCredit: s.creditTotals.excess_contribution,
      otherCredit: s.creditTotals.other_approved,
    };
    return { ...st, collect: st.contributionReceivable, pay: add(st.contributionCredit, st.otherCredit) };
  }, [s]);
  return (
    <Panel>
      <PanelHeader title="Settle-up breakdown" description="Each category is kept separate. Nothing is offset automatically." actions={onOpen && <button type="button" className={buttonSecondary} onClick={onOpen}>Open settle-up</button>} />
      <PanelBody>
        <StepFlowDiagram
          title={`Settle-up — ${s.party.name}`}
          steps={[
            { label: 'We have to get', amount: pos.contributionReceivable, op: 'start', tone: 'out' },
            { label: 'Amount to collect', amount: pos.collect, op: 'total', tone: 'out' },
          ]}
          branch={[
            { label: 'Extra contribution paid', amount: pos.contributionCredit, tone: 'credit', from: 0 },
            { label: 'Other amount', amount: pos.otherCredit, tone: 'credit', from: 0 },
            { label: 'Amount to return', amount: pos.pay, tone: 'credit', from: 0 },
          ]}
          caption={`We have to get ${fmt.money(pos.collect)} and we have to return ${fmt.money(pos.pay)} are shown separately. Informational net, only if both sides agree to offset: ${fmt.money(pos.collect)} − ${fmt.money(pos.pay)} = ${fmt.money(pos.collect - pos.pay)}.`}
        />
      </PanelBody>
    </Panel>
  );
}

export { KIND_LABELS, ConfirmDialog, FormErrors };
