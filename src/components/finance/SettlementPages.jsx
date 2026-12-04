/**
 * Settlement: dashboard, party-wise settlement form, collection and
 * recovery lists, credits, unallocated-receipt allocation and history.
 * Preparing or approving a settlement never moves cash; collecting or
 * paying posts a normal cash record linked to the settlement.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { calculateSettlement, settlementProgress, unallocatedOf } from '../../finance/engine.js';
import { OPEN_SETTLEMENT_STATUSES, CREDIT_TYPES } from '../../finance/constants.js';
import { CREDIT_LABELS, todayIso } from '../../finance/format.js';
import { add, maxMoney, sub, sum, toPaise } from '../../finance/money.js';
import {
  ConfirmDialog,
  Dialog,
  EmptyRow,
  EmptyState,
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
  Tabs,
  Td,
  Th,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  usePartyMaps,
  useSubmit,
} from './kit.jsx';
import { PartyPicker } from './PartiesPage.jsx';
import { SettlementBreakdown } from './PartyProfile.jsx';
import { CreditList } from './LedgerPages.jsx';

function positions(books) {
  return [...books.parties.values()].map((s) => ({ party: s.party, pos: calculateSettlement(books, s.party.id) }));
}

export function SettlementDashboard() {
  const { state, books, fmt, navigate } = useFinance();
  const list = positions(books);
  const t = books.totals;
  const toCollect = list.filter((x) => x.pos.amountToCollect > 0);
  const toRefund = list.filter((x) => x.pos.amountToPay > 0);
  const settledParties = list.filter((x) => x.pos.isSettled && (state.settlements || []).some((s) => s.partyId === x.party.id && s.status === 'Settled'));
  const pending = (state.settlements || []).filter((s) => OPEN_SETTLEMENT_STATUSES.includes(s.status));
  return (
    <PageStack>
      <FigureGrid>
        <FigureCard label="Total contribution to collect" value={fmt.money(t.grossContributionReceivable)} tone="out" onClick={() => navigate('settlement/collections')} />
        <FigureCard label="Total advances to get back" value={fmt.money(t.outstandingAdvances)} tone="pending" onClick={() => navigate('settlement/recoveries')} />
        <FigureCard label="Total money owed to parties" value={fmt.money(t.totalCredits)} tone="credit" onClick={() => navigate('settlement/credits')} />
        <FigureCard label="Total money to pay back" value={fmt.money(sum(toRefund, (x) => x.pos.amountToPay))} tone="credit" onClick={() => navigate('settlement/credits')} />
        <FigureCard label="Parties to collect from" value={String(toCollect.length)} onClick={() => navigate('settlement/collections')} />
        <FigureCard label="Parties to pay back" value={String(toRefund.length)} onClick={() => navigate('settlement/credits')} />
        <FigureCard label="Pending settle-ups" value={String(pending.length)} tone={pending.length ? 'pending' : undefined} onClick={() => navigate('settlement/history', { status: 'open' })} />
        <FigureCard label="Fully settled parties" value={String(settledParties.length)} tone="in" onClick={() => navigate('settlement/history', { status: 'Settled' })} />
      </FigureGrid>
      {t.unallocatedReceipts > 0 && (
        <Notice tone="warning" title={`${fmt.money(t.unallocatedReceipts)} of group receipts is not yet split to members`}>
          It reduces the group’s outstanding, not any one member’s.{' '}
          <button type="button" className="font-semibold underline" onClick={() => navigate('settlement/unallocated')}>
            Split now
          </button>
        </Notice>
      )}
      <PositionsTable title="Settle-up position by party" list={list.filter((x) => x.pos.amountToCollect > 0 || x.pos.amountToPay > 0)} />
    </PageStack>
  );
}

function PositionsTable({ title, list, columns = 'all' }) {
  const { fmt, navigate, state } = useFinance();
  const open = new Map((state.settlements || []).filter((s) => OPEN_SETTLEMENT_STATUSES.includes(s.status)).map((s) => [s.partyId, s]));
  const show = (k) => columns === 'all' || columns.includes(k);
  return (
    <Panel>
      <PanelHeader
        title={title}
        description="Money to collect and money to pay back are kept separate. Click a party to prepare its settle-up."
        actions={
          <ExportMenu
            title={title}
            getTables={() => [
              {
                title,
                columns: [{ label: 'Party' }, { label: 'Contribution to collect', align: 'right' }, { label: 'Advance to get back', align: 'right' }, { label: 'Extra contribution paid', align: 'right' }, { label: 'Extra advance returned', align: 'right' }, { label: 'Other amount', align: 'right' }, { label: 'To collect', align: 'right' }, { label: 'To pay back', align: 'right' }, { label: 'Open settle-up' }],
                rows: list.map((x) => [x.party.name, fmt.money(x.pos.contributionReceivable), fmt.money(x.pos.advanceReceivable), fmt.money(x.pos.contributionCredit), fmt.money(x.pos.advanceReturnCredit), fmt.money(x.pos.otherCredit), fmt.money(x.pos.amountToCollect), fmt.money(x.pos.amountToPay), open.get(x.party.id)?.number || '']),
                totalRow: ['Total', fmt.money(sum(list, (x) => x.pos.contributionReceivable)), fmt.money(sum(list, (x) => x.pos.advanceReceivable)), fmt.money(sum(list, (x) => x.pos.contributionCredit)), fmt.money(sum(list, (x) => x.pos.advanceReturnCredit)), fmt.money(sum(list, (x) => x.pos.otherCredit)), fmt.money(sum(list, (x) => x.pos.amountToCollect)), fmt.money(sum(list, (x) => x.pos.amountToPay)), ''],
              },
            ]}
          />
        }
      />
      <Table
        head={
          <>
            <Th mobile="wide">Party</Th>
            {show('contribution') && <Th align="right">Contribution to collect</Th>}
            {show('advance') && <Th align="right">Advance to get back</Th>}
            {show('credit') && <Th align="right">Money owed</Th>}
            <Th align="right">To collect</Th>
            {show('credit') && <Th align="right">To pay back</Th>}
            <Th>Settle-up</Th>
          </>
        }
      >
        {list.length === 0 ? (
          <EmptyRow colSpan={7}>Nothing to settle.</EmptyRow>
        ) : (
          list.map((x) => (
            <tr key={x.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('settlement/party', { id: x.party.id })}>
              <Td>
                <div className="font-medium text-[#111827]">{x.party.name}</div>
                <div className="font-mono text-[12px] text-[#6B7280]">{x.party.code}</div>
              </Td>
              {show('contribution') && (
                <Td align="right">
                  <Money value={x.pos.contributionReceivable} tone={x.pos.contributionReceivable ? 'out' : undefined} />
                </Td>
              )}
              {show('advance') && (
                <Td align="right">
                  <Money value={x.pos.advanceReceivable} tone={x.pos.advanceReceivable ? 'pending' : undefined} />
                </Td>
              )}
              {show('credit') && (
                <Td align="right">
                  <Money value={x.pos.amountToPay} tone={x.pos.amountToPay ? 'credit' : undefined} />
                </Td>
              )}
              <Td align="right">
                <Money value={x.pos.amountToCollect} strong />
              </Td>
              {show('credit') && (
                <Td align="right">
                  <Money value={x.pos.amountToPay} tone="credit" strong />
                </Td>
              )}
              <Td>{open.get(x.party.id) ? <StatusPill status={open.get(x.party.id).status} /> : <span className="text-[12px] text-[#6B7280]">None open</span>}</Td>
            </tr>
          ))
        )}
      </Table>
    </Panel>
  );
}

function CollectionsPage() {
  const { books } = useFinance();
  const list = positions(books).filter((x) => x.pos.contributionReceivable > 0);
  return <PositionsTable title="Contribution to collect" list={list} columns={['contribution']} />;
}

function RecoveriesPage() {
  const { books } = useFinance();
  const list = positions(books).filter((x) => x.pos.advanceReceivable > 0);
  return <PositionsTable title="Advances to recover" list={list} columns={['advance']} />;
}

function SettlementCreditsPage() {
  return <CreditList />;
}

/* ------------------------------------------------------------------ */
/* Party-wise settlement form                                          */
/* ------------------------------------------------------------------ */

/**
 * Pending Money: the four lists of money still waiting to be settled, as
 * tabs on one page. Each tab is the same list as before.
 */
export function PendingMoneyPage() {
  const { navigate, route } = useFinance();
  const tab = ['collect', 'advances', 'owed', 'split'].includes(route.params.tab) ? route.params.tab : 'collect';
  return (
    <PageStack>
      <Tabs
        value={tab}
        onChange={(t) => navigate('settlement/open', { tab: t })}
        tabs={[
          { id: 'collect', label: 'To collect' },
          { id: 'advances', label: 'Advances to get back' },
          { id: 'owed', label: 'Money owed to parties' },
          { id: 'split', label: 'Not yet split' },
        ]}
      />
      {tab === 'collect' && <CollectionsPage />}
      {tab === 'advances' && <RecoveriesPage />}
      {tab === 'owed' && <SettlementCreditsPage />}
      {tab === 'split' && <UnallocatedPage />}
    </PageStack>
  );
}

export function PartySettlementPage() {
  const { state, route, navigate } = useFinance();
  const id = route.params.id;
  const sid = route.params.settlement;
  const settlement = sid ? (state.settlements || []).find((s) => s.id === sid) : (state.settlements || []).find((s) => s.partyId === id && OPEN_SETTLEMENT_STATUSES.includes(s.status));
  const partyId = id || settlement?.partyId;
  return (
    <PageStack>
      <PartyPicker label="Party" value={partyId} onPick={(pid) => navigate('settlement/party', { id: pid })} compact />
      {!partyId ? (
        <EmptyState title="Choose a party">See what to collect and what to refund, then prepare a settle-up for approval.</EmptyState>
      ) : (
        <>
          <SettlementBreakdown partyId={partyId} />
          {settlement ? <SettlementRecord key={settlement.id} settlement={settlement} /> : <NewSettlementForm key={partyId} partyId={partyId} />}
        </>
      )}
    </PageStack>
  );
}

function PositionFields({ pos, adjustment = 0 }) {
  const { fmt } = useFinance();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <ReadOnlyField label="Contribution to collect" value={fmt.money(pos.contributionReceivable)} />
      <ReadOnlyField label="Advance to get back" value={fmt.money(pos.advanceReceivable)} />
      <ReadOnlyField label="Extra contribution paid" value={fmt.money(pos.contributionCredit)} />
      <ReadOnlyField label="Extra advance returned" value={fmt.money(pos.advanceReturnCredit)} />
      <ReadOnlyField label="Other amount" value={fmt.money(pos.otherCredit)} />
      <ReadOnlyField label="Approved adjustment" value={fmt.money(adjustment)} hint="Credit used against this party’s own balance, approved by Admin from the money owed account." />
      <ReadOnlyField label="Amount to collect" value={fmt.money(pos.amountToCollect)} />
      <ReadOnlyField label="Amount to pay" value={fmt.money(pos.amountToPay)} />
    </div>
  );
}

function NewSettlementForm({ partyId }) {
  const { state, books, run, can, actor, navigate } = useFinance();
  const pos = calculateSettlement(books, partyId);
  const [form, setForm] = useState({ date: todayIso(), periodFrom: '', periodTo: '', notes: '' });
  const [errors, setErrors] = useState([]);
  const { busy, submit } = useSubmit();
  const number = svc.nextVoucherNo(state, 'settlement');
  const save = (submitForApproval) =>
    submit(() => {
      const r = run(svc.createSettlement, { partyId, ...form, submit: submitForApproval });
      if (!r.ok) return setErrors(r.errors);
      navigate('settlement/party', { settlement: r.record.id });
    });
  if (!can('createSettlement')) return <Notice tone="info" title="You can view settle-up positions but not prepare settle-ups." />;
  return (
    <Panel>
      <PanelHeader title="Prepare settle-up" description="Preparing a settle-up records the position for approval. It does not move any cash or change any balance." />
      <PanelBody className="space-y-5">
        <FormErrors errors={errors} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ReadOnlyField label="Settle-up ID" value="Assigned when saved" />
          <ReadOnlyField label="Entry number" value={number} />
          <FormField label="Date" htmlFor="st-date" required>
            <input id="st-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={controlClass} />
          </FormField>
          <ReadOnlyField label="Party" value={books.parties.get(partyId).party.name} />
          <FormField label="Settle-up period from" htmlFor="st-pf">
            <input id="st-pf" type="date" value={form.periodFrom} onChange={(e) => setForm({ ...form, periodFrom: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="Settle-up period to" htmlFor="st-pt">
            <input id="st-pt" type="date" value={form.periodTo} onChange={(e) => setForm({ ...form, periodTo: e.target.value })} className={controlClass} />
          </FormField>
          <ReadOnlyField label="Prepared by" value={actor.name} />
          <ReadOnlyField label="Status" value="Draft until submitted" />
        </div>
        <PositionFields pos={pos} />
        <FormField label="Settle-up notes" htmlFor="st-notes">
          <textarea id="st-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={controlClass} />
        </FormField>
        {pos.isSettled && <Notice tone="info" title="Nothing to collect or refund for this party right now." />}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" disabled={busy} className={buttonSecondary} onClick={() => save(false)}>
            Save draft
          </button>
          <button type="button" disabled={busy} className={buttonPrimary} onClick={() => save(true)}>
            Submit for approval
          </button>
        </div>
      </PanelBody>
    </Panel>
  );
}

function SettlementRecord({ settlement: s }) {
  const { state, books, fmt, run, can, isAdmin, navigate, route } = useFinance();
  const [confirm, setConfirm] = useState(null);
  const [cash, setCash] = useState(null);
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState(route.params.done || '');
  const party = books.parties.get(s.partyId)?.party;
  const live = calculateSettlement(books, s.partyId);
  const progress = settlementProgress(state, s);
  const adjustment = sum(
    state.transactions.filter((t) => t.status === 'Posted' && !t.reversedBy && !t.reversalOf && t.category === 'credit_use' && t.allocations.some((a) => a.partyId === s.partyId) && t.date >= s.date),
    (t) => t.amount
  );
  const move = (status, reason) => {
    const r = run(svc.updateSettlementStatus, { settlementId: s.id, status, reason });
    if (!r.ok) return setErrors(r.errors);
    setErrors([]);
    setConfirm(null);
    navigate('settlement/party', { settlement: s.id, done: `Settlement ${s.number} is now ${status}.` });
  };
  const canApprove = isAdmin || can('approveSettlement');
  const cashOpen = ['Approved', 'Partially Settled'].includes(s.status);
  return (
    <Panel>
      <PanelHeader
        title={`Settlement ${s.number}`}
        description={`${party?.name || 'Unknown party'} · prepared ${fmt.date(s.date)} by ${s.preparedBy}`}
        actions={<StatusPill status={s.status} />}
      />
      <PanelBody className="space-y-5">
        <FormErrors errors={errors} />
        {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ReadOnlyField label="Settle-up ID" value={<span className="font-mono text-[12px]">{s.id}</span>} />
          <ReadOnlyField label="Entry number" value={s.number} />
          <ReadOnlyField label="Date" value={fmt.date(s.date)} />
          <ReadOnlyField label="Party" value={party?.name} />
          <ReadOnlyField label="Settle-up period" value={s.periodFrom || s.periodTo ? `${s.periodFrom ? fmt.date(s.periodFrom) : '…'} – ${s.periodTo ? fmt.date(s.periodTo) : '…'}` : 'Not set'} />
          <ReadOnlyField label="Prepared by" value={s.preparedBy} />
          <ReadOnlyField label="Approved by" value={s.approvedBy || '—'} />
          <ReadOnlyField label="Status" value={s.status} />
        </div>
        <div>
          <h3 className="mb-2 text-[13px] font-semibold text-[#111827]">Position when prepared</h3>
          <PositionFields pos={s.position} adjustment={adjustment} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <ReadOnlyField label="Cash collected under this settle-up" value={fmt.money(progress.collected)} />
          <ReadOnlyField label="Cash paid under this settle-up" value={fmt.money(progress.paid)} />
          <ReadOnlyField label="Still to collect / pay back now" value={`${fmt.money(live.amountToCollect)} / ${fmt.money(live.amountToPay)}`} />
        </div>
        {s.notes && <ReadOnlyField label="Settle-up notes" value={s.notes} />}
        <div className="flex flex-wrap justify-end gap-2">
          {s.status === 'Draft' && can('createSettlement') && (
            <button type="button" className={buttonPrimary} onClick={() => move('Pending Approval')}>
              Submit for approval
            </button>
          )}
          {s.status === 'Pending Approval' && canApprove && (
            <>
              <button type="button" className={buttonSecondary} onClick={() => setConfirm('Rejected')}>
                Reject
              </button>
              <button type="button" className={buttonPrimary} onClick={() => move('Approved')}>
                Approve
              </button>
            </>
          )}
          {s.status === 'Rejected' && can('createSettlement') && (
            <button type="button" className={buttonSecondary} onClick={() => move('Draft')}>
              Return to draft
            </button>
          )}
          {cashOpen && live.amountToCollect > 0 && can('createCashReceipt') && (
            <button type="button" className={buttonPrimary} onClick={() => setCash('collect')}>
              Collect cash
            </button>
          )}
          {cashOpen && live.amountToPay > 0 && can('createCashPayment') && (
            <button type="button" className={buttonPrimary} onClick={() => setCash('pay')}>
              Pay cash
            </button>
          )}
          {cashOpen && toPaise(live.amountToCollect) === 0 && toPaise(live.amountToPay) === 0 && canApprove && (
            <button type="button" className={buttonPrimary} onClick={() => move('Settled')}>
              Mark settled
            </button>
          )}
          {['Draft', 'Approved', 'Partially Settled'].includes(s.status) && canApprove && (
            <button type="button" className={buttonSecondary} onClick={() => setConfirm('Cancelled')}>
              Cancel settle-up
            </button>
          )}
        </div>
        {progress.linked.length > 0 && (
          <Table head={<><Th>Entry</Th><Th>Date</Th><Th>Kind</Th><Th align="right">Amount</Th></>}>
            {progress.linked.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono text-[12px]">{t.voucherNo}</Td>
                <Td>{fmt.date(t.date)}</Td>
                <Td>{t.direction === 'in' ? 'Collected' : 'Paid'}</Td>
                <Td align="right">
                  <Money value={t.amount} tone={t.direction === 'in' ? 'in' : 'out'} />
                </Td>
              </tr>
            ))}
          </Table>
        )}
        <div>
          <h3 className="mb-2 text-[13px] font-semibold text-[#111827]">History</h3>
          <ol className="space-y-1 text-[12px] text-[#4B5563]">
            {s.history.map((h, i) => (
              <li key={i}>
                {fmt.dateTime(h.at)} · {h.user} · <strong>{h.status}</strong>
                {h.note ? ` — ${h.note}` : ''}
              </li>
            ))}
          </ol>
        </div>
      </PanelBody>
      {confirm && <ConfirmDialog title={`${confirm === 'Rejected' ? 'Reject' : 'Cancel'} settlement ${s.number}?`} message="No cash moves. The reason is kept in the history and the audit log." needReason danger confirmLabel={confirm === 'Rejected' ? 'Reject' : 'Cancel settle-up'} onClose={() => setConfirm(null)} onConfirm={(reason) => move(confirm, reason)} />}
      {cash && <SettlementCashDialog settlement={s} mode={cash} live={live} onClose={() => setCash(null)} onDone={(m) => { setCash(null); navigate('settlement/party', { settlement: s.id, done: m }); }} />}
    </Panel>
  );
}

function SettlementCashDialog({ settlement, mode, live, onClose, onDone }) {
  const { books, fmt, run } = useFinance();
  const s = books.parties.get(settlement.partyId);
  const firstCredit = CREDIT_TYPES.find((c) => s.creditTotals[c.id] > 0)?.id || 'excess_contribution';
  const [form, setForm] = useState({
    date: todayIso(),
    ledger: live.contributionReceivable > 0 ? 'contribution' : 'advance',
    creditType: firstCredit,
    amount: '',
    remarks: '',
  });
  const [errors, setErrors] = useState([]);
  const max = mode === 'collect' ? (form.ledger === 'advance' ? live.advanceReceivable : live.contributionReceivable) : s.creditTotals[form.creditType];
  const submit = () => {
    const op = mode === 'collect' ? svc.postSettlementCollection : svc.postSettlementPayment;
    const r = run(op, { settlementId: settlement.id, date: form.date, amount: form.amount || max, ledger: form.ledger, creditType: form.creditType, remarks: form.remarks });
    if (!r.ok) return setErrors(r.errors);
    onDone(`${r.record.voucherNo} posted and linked to ${settlement.number}.`);
  };
  return (
    <Dialog
      title={mode === 'collect' ? 'Collect cash under settle-up' : 'Pay cash under settle-up'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={buttonPrimary} onClick={submit}>
            Save {mode === 'collect' ? 'receipt' : 'payment'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <FormErrors errors={errors} />
        <p className="text-[13px] text-[#4B5563]">This posts a normal cash {mode === 'collect' ? 'receipt into' : 'payment out of'} Company Cash, linked to {settlement.number}.</p>
        <div className="grid grid-cols-2 gap-4">
          <FormField label="Date" htmlFor="sc-date" required>
            <input id="sc-date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={controlClass} />
          </FormField>
          {mode === 'collect' ? (
            <FormField label="Against" htmlFor="sc-led">
              <select id="sc-led" value={form.ledger} onChange={(e) => setForm({ ...form, ledger: e.target.value })} className={controlClass}>
                <option value="contribution">Contribution ({fmt.money(live.contributionReceivable)})</option>
                <option value="advance">Advance ({fmt.money(live.advanceReceivable)})</option>
              </select>
            </FormField>
          ) : (
            <FormField label="Money paid back" htmlFor="sc-ct">
              <select id="sc-ct" value={form.creditType} onChange={(e) => setForm({ ...form, creditType: e.target.value })} className={controlClass}>
                {CREDIT_TYPES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({fmt.money(s.creditTotals[c.id])})
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <FormField label="Amount (₹)" htmlFor="sc-amt" hint={`Up to ${fmt.money(max)}`} required>
            <input id="sc-amt" inputMode="decimal" placeholder={String(max)} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="Remarks" htmlFor="sc-rem">
            <input id="sc-rem" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className={controlClass} />
          </FormField>
        </div>
      </div>
    </Dialog>
  );
}

export function SettlementHistory() {
  const { state, fmt, navigate, route } = useFinance();
  const { parties } = usePartyMaps();
  const [status, setStatus] = useState(route.params.status || '');
  const list = [...(state.settlements || [])]
    .filter((s) => !status || (status === 'open' ? OPEN_SETTLEMENT_STATUSES.includes(s.status) : s.status === status))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Panel>
      <PanelHeader
        title="Settle-up history"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${controlClass} w-44`}>
              <option value="">All statuses</option>
              <option value="open">Open</option>
              {['Draft', 'Pending Approval', 'Approved', 'Partially Settled', 'Settled', 'Rejected', 'Cancelled'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <ExportMenu title="Settle-ups" getTables={() => [{ title: 'Settle-ups', columns: [{ label: 'Number' }, { label: 'Date' }, { label: 'Party' }, { label: 'To collect', align: 'right' }, { label: 'To pay', align: 'right' }, { label: 'Prepared by' }, { label: 'Approved by' }, { label: 'Status' }], rows: list.map((s) => [s.number, fmt.date(s.date), parties.get(s.partyId)?.name || '', fmt.money(s.position.amountToCollect), fmt.money(s.position.amountToPay), s.preparedBy, s.approvedBy, s.status]) }]} />
          </div>
        }
      />
      <Table head={<><Th>Number</Th><Th>Date</Th><Th mobile="wide">Party</Th><Th align="right">To collect</Th><Th align="right">To pay</Th><Th>Prepared by</Th><Th>Status</Th></>}>
        {list.length === 0 ? (
          <EmptyRow colSpan={7}>No settle-ups.</EmptyRow>
        ) : (
          list.map((s) => (
            <tr key={s.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('settlement/party', { settlement: s.id })}>
              <Td className="font-mono text-[12px]">{s.number}</Td>
              <Td>{fmt.date(s.date)}</Td>
              <Td>{parties.get(s.partyId)?.name}</Td>
              <Td align="right">{fmt.money(s.position.amountToCollect)}</Td>
              <Td align="right">{fmt.money(s.position.amountToPay)}</Td>
              <Td>{s.preparedBy}</Td>
              <Td>
                <StatusPill status={s.status} />
              </Td>
            </tr>
          ))
        )}
      </Table>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Unallocated group receipts                                          */
/* ------------------------------------------------------------------ */

function UnallocatedPage() {
  const { state, books, fmt, route, navigate, can } = useFinance();
  const { groups } = usePartyMaps();
  const pending = svc.pendingGroupReceipts(state);
  const txId = route.params.tx;
  const tx = txId ? state.transactions.find((t) => t.id === txId) : null;
  return (
    <PageStack>
      <FigureGrid>
        <FigureCard label="Group receipts not yet split" value={fmt.money(books.totals.groupPoolTotal)} tone="pending" />
        <FigureCard label="Waiting (no group chosen)" value={fmt.money(books.totals.suspenseTotal)} tone={books.totals.suspenseTotal ? 'out' : undefined} />
        <FigureCard label="Receipts waiting" value={String(pending.length)} />
      </FigureGrid>
      {tx && can('allocateReceipts') && <AllocateForm key={tx.id} tx={tx} onDone={() => navigate('settlement/unallocated')} />}
      <Panel>
        <PanelHeader title="Receipts with an not yet split amount" description="This cash is already in Company Cash and counted once. Allocating it only says which members it belongs to." />
        <Table head={<><Th>Entry</Th><Th>Date</Th><Th>Group</Th><Th align="right">Receipt</Th><Th align="right">Not yet split</Th><Th /></>}>
          {pending.length === 0 ? (
            <EmptyRow colSpan={6}>Every group receipt is split.</EmptyRow>
          ) : (
            pending.map((t) => (
              <tr key={t.id}>
                <Td className="font-mono text-[12px]">{t.voucherNo}</Td>
                <Td>{fmt.date(t.date)}</Td>
                <Td>{t.groupId ? groups.get(t.groupId)?.name : 'Waiting'}</Td>
                <Td align="right">{fmt.money(t.amount)}</Td>
                <Td align="right">
                  <Money value={unallocatedOf(t)} tone="pending" strong />
                </Td>
                <Td align="right">
                  {can('allocateReceipts') && (
                    <button type="button" className="text-[12px] font-semibold text-[#0F3D2E] hover:underline" onClick={() => navigate('settlement/unallocated', { tx: t.id })}>
                      Split
                    </button>
                  )}
                </Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
    </PageStack>
  );
}

function AllocateForm({ tx, onDone }) {
  const { state, books, fmt, run } = useFinance();
  const remaining = unallocatedOf(tx);
  const members = useMemo(() => state.parties.filter((p) => (tx.groupId ? p.groupId === tx.groupId : true) && p.status !== 'Inactive'), [state.parties, tx.groupId]);
  const [rows, setRows] = useState({});
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState([]);
  const total = sum(Object.values(rows), (v) => Number(v) || 0);
  const left = sub(remaining, total);
  const submit = () => {
    const allocations = Object.entries(rows).filter(([, v]) => Number(v) > 0).map(([partyId, amount]) => ({ partyId, amount }));
    const r = run(svc.allocateGroupReceipt, { txId: tx.id, allocations, reason });
    if (!r.ok) return setErrors(r.errors);
    onDone();
  };
  return (
    <Panel>
      <PanelHeader title={`Split ${tx.voucherNo}`} description={`${fmt.money(remaining)} not yet split of ${fmt.money(tx.amount)}. No new cash is recorded.`} />
      <PanelBody className="space-y-4">
        <FormErrors errors={errors} />
        <Table head={<><Th>Member</Th><Th align="right">Contribution still unpaid</Th><Th align="right">Split (₹)</Th></>}>
          {members.map((p) => {
            const out = maxMoney(books.parties.get(p.id)?.contribution.outstanding || 0, 0);
            return (
              <tr key={p.id}>
                <Td>
                  {p.name} <span className="font-mono text-[12px] text-[#6B7280]">{p.code}</span>
                </Td>
                <Td align="right">{fmt.money(out)}</Td>
                <Td align="right">
                  <input aria-label={`Split to ${p.name}`} inputMode="decimal" value={rows[p.id] || ''} onChange={(e) => setRows({ ...rows, [p.id]: e.target.value })} className={`${controlClass} w-28 text-right`} />
                </Td>
              </tr>
            );
          })}
        </Table>
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <span>
            Allocating {fmt.money(total)} · still not yet split after this: <strong className={left < 0 ? 'text-[#B91C1C]' : ''}>{fmt.money(left)}</strong>
          </span>
          <input aria-label="Split note" placeholder="Note (optional)" value={reason} onChange={(e) => setReason(e.target.value)} className={`${controlClass} max-w-xs`} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={buttonSecondary} onClick={onDone}>
            Cancel
          </button>
          <button type="button" className={buttonPrimary} onClick={submit} disabled={total <= 0}>
            Save split
          </button>
        </div>
      </PanelBody>
    </Panel>
  );
}

export { add };
