/**
 * Party ledgers (contribution, advance, credit, statement) and the
 * advance management pages. Every figure comes from computeBooks; nothing
 * here writes anything except through the service functions.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { CREDIT_LABELS, todayIso } from '../../finance/format.js';
import { add, maxMoney, sum } from '../../finance/money.js';
import {
  EmptyRow,
  EmptyState,
  ExportMenu,
  FigureCard,
  FigureGrid,
  FilterPanel,
  FormField,
  Money,
  PageStack,
  Panel,
  PanelHeader,
  Pill,
  StatusPill,
  Table,
  Td,
  Th,
  Tabs,
  buttonSecondary,
  controlClass,
} from './kit.jsx';
import { AdvanceLedger, CreditLedger, LedgerTable, PartyStatement } from './PartyProfile.jsx';
import { PartyPicker } from './PartiesPage.jsx';
import { AdvanceReturnForm, GiveAdvanceForm } from './TxForms.jsx';

function useSummaries() {
  const { books } = useFinance();
  return useMemo(() => [...books.parties.values()].sort((a, b) => a.party.name.localeCompare(b.party.name)), [books]);
}

function SearchBox({ value, onChange, id }) {
  return (
    <FormField label="Search party" htmlFor={id}>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Name or code" className={controlClass} />
    </FormField>
  );
}

const matches = (s, q) => !q || `${s.party.name} ${s.party.code}`.toLowerCase().includes(q.toLowerCase());

/** One row per party with every ledger side by side, never combined. */
export function AllLedgers() {
  const { books, fmt, navigate } = useFinance();
  const all = useSummaries();
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('');
  const list = all.filter((s) => matches(s, q)).filter((s) => {
    if (only === 'due') return s.contribution.outstanding > 0;
    if (only === 'advance') return s.advance.outstanding > 0;
    if (only === 'credit') return s.totalCredit > 0;
    return true;
  });
  const t = books.totals;
  const tables = () => [
    {
      title: 'Party accounts',
      columns: [{ label: 'Code' }, { label: 'Party' }, { label: 'Contribution charged', align: 'right' }, { label: 'Paid', align: 'right' }, { label: 'Balance left', align: 'right' }, { label: 'Advance not yet returned', align: 'right' }, { label: 'Extra contribution paid', align: 'right' }, { label: 'Extra advance returned', align: 'right' }, { label: 'Other amount', align: 'right' }],
      rows: list.map((s) => [s.party.code, s.party.name, fmt.money(add(s.contribution.opening, s.contribution.charges)), fmt.money(s.contribution.received), fmt.money(maxMoney(s.contribution.outstanding, 0)), fmt.money(maxMoney(s.advance.outstanding, 0)), fmt.money(s.creditTotals.excess_contribution), fmt.money(s.creditTotals.excess_advance_return), fmt.money(s.creditTotals.other_approved)]),
    },
  ];
  return (
    <PageStack>
      <FigureGrid>
        <FigureCard label="Total contribution to collect" value={fmt.money(t.grossContributionReceivable)} tone="out" onClick={() => setOnly('due')} />
        <FigureCard label="Advances not yet returned" value={fmt.money(t.outstandingAdvances)} tone="pending" onClick={() => setOnly('advance')} />
        <FigureCard label="Money owed to parties" value={fmt.money(t.totalCredits)} tone="credit" onClick={() => setOnly('credit')} />
        <FigureCard label="Receipts not yet split" value={fmt.money(t.unallocatedReceipts)} hint="Held for groups, not parties" onClick={() => navigate('settlement/unallocated')} />
      </FigureGrid>
      <FilterPanel>
        <SearchBox id="al-q" value={q} onChange={setQ} />
        <FormField label="Show" htmlFor="al-only">
          <select id="al-only" value={only} onChange={(e) => setOnly(e.target.value)} className={controlClass}>
            <option value="">All parties</option>
            <option value="due">With contribution due</option>
            <option value="advance">With outstanding advance</option>
            <option value="credit">With credit</option>
          </select>
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader title="All party accounts" description="Contribution, advance and credit balances are separate accounts. Click a party to open its full statement." actions={<ExportMenu title="Party accounts" getTables={tables} />} />
        <Table
          head={
            <>
              <Th mobile="wide">Party</Th>
              <Th align="right">Contribution charged</Th>
              <Th align="right">Paid</Th>
              <Th align="right">Balance left</Th>
              <Th align="right">Advance out</Th>
              <Th align="right">Money owed</Th>
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={6}>No parties match.</EmptyRow>
          ) : (
            list.map((s) => (
              <tr key={s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/statement', { id: s.party.id })}>
                <Td>
                  <div className="font-medium text-[#111827]">{s.party.name}</div>
                  <div className="font-mono text-[12px] text-[#6B7280]">{s.party.code}</div>
                </Td>
                <Td align="right">{fmt.money(add(s.contribution.opening, s.contribution.charges))}</Td>
                <Td align="right">
                  <Money value={s.contribution.received} tone="in" />
                </Td>
                <Td align="right">
                  <Money value={maxMoney(s.contribution.outstanding, 0)} tone={s.contribution.outstanding > 0 ? 'out' : undefined} />
                </Td>
                <Td align="right">
                  <Money value={maxMoney(s.advance.outstanding, 0)} tone={s.advance.outstanding > 0 ? 'pending' : undefined} />
                </Td>
                <Td align="right">
                  <Money value={s.totalCredit} tone={s.totalCredit > 0 ? 'credit' : undefined} />
                </Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
    </PageStack>
  );
}

/**
 * Account Book: one page for the three party accounts. The tabs choose
 * which account to read; the list below is the same list as before.
 */
export function AccountBookPage() {
  const { navigate, route } = useFinance();
  const tab = ['contribution', 'advance', 'credit'].includes(route.params.tab) ? route.params.tab : 'contribution';
  return (
    <PageStack>
      <Tabs
        value={tab}
        onChange={(t) => navigate('ledgers/book', { tab: t })}
        tabs={[
          { id: 'contribution', label: 'Contribution' },
          { id: 'advance', label: 'Advance' },
          { id: 'credit', label: 'Money owed to party' },
        ]}
      />
      <LedgerByType key={`${tab}-${route.params.id || ''}`} ledger={tab} />
    </PageStack>
  );
}

/** Ledger overview for one ledger type, then the selected party's ledger. */
function LedgerByType({ ledger }) {
  const { fmt, navigate, route } = useFinance();
  const all = useSummaries();
  const id = route.params.id;
  const [q, setQ] = useState('');
  const path = 'ledgers/book';
  const open = (extra = {}) => navigate(path, { tab: ledger, ...extra });
  const config = {
    contribution: {
      title: 'Contribution account',
      cols: ['Old unpaid amount', 'New charges', 'Received', 'Balance left', 'Balance created'],
      row: (s) => [s.contribution.opening, s.contribution.charges, s.contribution.received, maxMoney(s.contribution.outstanding, 0), s.contribution.creditCreated],
      filter: (s) => s.contribution.opening || s.contribution.charges || s.contribution.received,
    },
    advance: {
      title: 'Advance account',
      cols: ['Old advance not yet returned', 'Given', 'Returned', 'Balance left', 'Extra returned'],
      row: (s) => [s.advance.opening, s.advance.given, s.advance.returned, maxMoney(s.advance.outstanding, 0), s.advance.excessCredit],
      filter: (s) => s.advance.opening || s.advance.given || s.advance.returned,
    },
    credit: {
      title: 'Money owed to party account',
      cols: ['Extra contribution paid', 'Extra advance returned', 'Other amount', 'Refunded', 'Available'],
      row: (s) => [s.creditTotals.excess_contribution, s.creditTotals.excess_advance_return, s.creditTotals.other_approved, sum(s.credits, (c) => c.refunded), s.totalCredit],
      filter: (s) => s.credits.length,
    },
  }[ledger];
  if (id) {
    return (
      <PageStack>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <PartyPicker label="Party" value={id} onPick={(pid) => open({ id: pid })} compact />
          <button type="button" className={buttonSecondary} onClick={() => open()}>
            All parties
          </button>
        </div>
        {ledger === 'contribution' && <LedgerTable partyId={id} />}
        {ledger === 'advance' && <AdvanceLedger partyId={id} />}
        {ledger === 'credit' && <CreditLedger partyId={id} />}
      </PageStack>
    );
  }
  const list = all.filter((s) => matches(s, q) && config.filter(s));
  const totals = config.cols.map((_, i) => sum(list, (s) => config.row(s)[i]));
  return (
    <PageStack>
      <FilterPanel>
        <SearchBox id={`${ledger}-q`} value={q} onChange={setQ} />
      </FilterPanel>
      <Panel>
        <PanelHeader
          title={config.title}
          description="Click a party to open its account with every entry."
          actions={<ExportMenu title={config.title} getTables={() => [{ title: config.title, columns: [{ label: 'Code' }, { label: 'Party' }, ...config.cols.map((c) => ({ label: c, align: 'right' }))], rows: list.map((s) => [s.party.code, s.party.name, ...config.row(s).map((v) => fmt.money(v))]), totalRow: ['', 'Total', ...totals.map((v) => fmt.money(v))] }]} />}
        />
        <Table
          head={
            <>
              <Th mobile="wide">Party</Th>
              {config.cols.map((c) => (
                <Th key={c} align="right">
                  {c}
                </Th>
              ))}
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={config.cols.length + 1}>No entries in this account yet.</EmptyRow>
          ) : (
            list.map((s) => (
              <tr key={s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => open({ id: s.party.id })}>
                <Td>
                  <div className="font-medium text-[#111827]">{s.party.name}</div>
                  <div className="font-mono text-[12px] text-[#6B7280]">{s.party.code}</div>
                </Td>
                {config.row(s).map((v, i) => (
                  <Td key={config.cols[i]} align="right">
                    {fmt.money(v)}
                  </Td>
                ))}
              </tr>
            ))
          )}
          {list.length > 0 && (
            <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
              <Td>Total</Td>
              {totals.map((v, i) => (
                <Td key={config.cols[i]} align="right">
                  {fmt.money(v)}
                </Td>
              ))}
            </tr>
          )}
        </Table>
      </Panel>
    </PageStack>
  );
}

export function StatementPage() {
  const { route, navigate } = useFinance();
  const id = route.params.id;
  return (
    <PageStack>
      <PartyPicker label="Party" value={id} onPick={(pid) => navigate('ledgers/statement', { id: pid })} compact />
      {id ? <PartyStatement key={id} partyId={id} /> : <EmptyState title="Choose a party">The statement lists every record with each account’s balance after it.</EmptyState>}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Advance management                                                  */
/* ------------------------------------------------------------------ */

function allAdvances(books) {
  const out = [];
  for (const s of books.parties.values()) for (const a of s.advances) out.push({ ...a, party: s.party });
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function AdvancesPage() {
  const { books, fmt, navigate, can, route } = useFinance();
  const view = route.params.view || 'all';
  const today = todayIso();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(view === 'pending' ? 'open' : '');
  const list = allAdvances(books).filter((a) => {
    if (q && !`${a.party.name} ${a.party.code} ${a.voucherNo} ${a.purpose}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (status === 'open' && a.outstanding <= 0) return false;
    if (status === 'overdue' && !(a.outstanding > 0 && a.expectedReturnDate && a.expectedReturnDate < today)) return false;
    if (status === 'recovered' && a.outstanding > 0) return false;
    return true;
  });
  const t = books.totals;
  const given = sum(list, (a) => a.given);
  const returned = sum(list, (a) => a.returned);
  const overdue = allAdvances(books).filter((a) => a.outstanding > 0 && a.expectedReturnDate && a.expectedReturnDate < today);
  const tables = () => [
    {
      title: 'Advances',
      columns: [{ label: 'Entry' }, { label: 'Date' }, { label: 'Party' }, { label: 'Purpose' }, { label: 'Expected return' }, { label: 'Given', align: 'right' }, { label: 'Returned', align: 'right' }, { label: 'Balance left', align: 'right' }, { label: 'Status' }],
      rows: list.map((a) => [a.voucherNo, fmt.date(a.date), a.party.name, a.purpose || '', a.expectedReturnDate ? fmt.date(a.expectedReturnDate) : '', fmt.money(a.given), fmt.money(a.returned), fmt.money(maxMoney(a.outstanding, 0)), a.status]),
      totalRow: ['', '', 'Total', '', '', fmt.money(given), fmt.money(returned), fmt.money(sum(list, (a) => maxMoney(a.outstanding, 0))), ''],
    },
  ];
  return (
    <PageStack>
      <FigureGrid>
        <FigureCard label="Advances not yet returned" value={fmt.money(t.outstandingAdvances)} tone="pending" onClick={() => setStatus('open')} />
        <FigureCard label="Extra advance returned" value={fmt.money(t.advanceReturnCredits)} tone="credit" hint="Returned more than the advance" onClick={() => navigate('ledgers/book', { tab: 'credit' })} />
        <FigureCard label="Late for return" value={String(overdue.length)} hint={fmt.money(sum(overdue, (a) => a.outstanding))} tone={overdue.length ? 'out' : undefined} onClick={() => setStatus('overdue')} />
        <FigureCard label="Recovered" value={String(allAdvances(books).filter((a) => a.outstanding <= 0).length)} tone="in" onClick={() => setStatus('recovered')} />
      </FigureGrid>
      <FilterPanel>
        <FormField label="Search" htmlFor="adv-q">
          <input id="adv-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Party, entry or purpose" className={controlClass} />
        </FormField>
        <FormField label="Status" htmlFor="adv-s">
          <select id="adv-s" value={status} onChange={(e) => setStatus(e.target.value)} className={controlClass}>
            <option value="">All</option>
            <option value="open">Balance left</option>
            <option value="overdue">Overdue</option>
            <option value="recovered">Recovered</option>
          </select>
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader title={view === 'history' ? 'Advance history' : view === 'pending' ? 'Pending advances' : 'All advances'} description="Click a row to open the party’s advance account." actions={<ExportMenu title="Advances" getTables={tables} />} />
        <Table
          head={
            <>
              <Th>Entry</Th>
              <Th mobile="wide">Party</Th>
              <Th>Purpose</Th>
              <Th>Expected return</Th>
              <Th align="right">Given</Th>
              <Th align="right">Returned</Th>
              <Th align="right">Balance left</Th>
              <Th>Status</Th>
              <Th />
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={9}>No advances match.</EmptyRow>
          ) : (
            list.map((a) => (
              <tr key={a.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/book', { tab: 'advance', id: a.party.id })}>
                <Td className="whitespace-nowrap">
                  <div className="font-mono text-[12px]">{a.voucherNo}</div>
                  <div className="text-[12px] text-[#6B7280]">{fmt.date(a.date)}</div>
                </Td>
                <Td>{a.party.name}</Td>
                <Td>{a.purpose || '—'}</Td>
                <Td>{a.expectedReturnDate ? <span className={a.outstanding > 0 && a.expectedReturnDate < today ? 'font-semibold text-[#B91C1C]' : ''}>{fmt.date(a.expectedReturnDate)}</span> : '—'}</Td>
                <Td align="right">{fmt.money(a.given)}</Td>
                <Td align="right">
                  <Money value={a.returned} tone="in" />
                </Td>
                <Td align="right">
                  <Money value={maxMoney(a.outstanding, 0)} tone={a.outstanding > 0 ? 'pending' : undefined} />
                </Td>
                <Td>
                  <StatusPill status={a.status} />
                </Td>
                <Td align="right">
                  {a.outstanding > 0 && can('recordAdvanceReturn') && (
                    <button
                      type="button"
                      className="text-[12px] font-semibold text-[#0F3D2E] hover:underline"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate('advances/return', { partyId: a.party.id });
                      }}
                    >
                      Receive return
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

export function GiveAdvancePage() {
  return <GiveAdvanceForm />;
}

export function AdvanceReturnPage() {
  const { route } = useFinance();
  return <AdvanceReturnForm key={route.params.partyId || 'none'} initialPartyId={route.params.partyId || ''} />;
}

export function CreditList({ onlyAvailable = true }) {
  const { books, fmt, navigate } = useFinance();
  const rows = [];
  for (const s of books.parties.values()) for (const c of s.credits) if (!onlyAvailable || c.available > 0) rows.push({ ...c, party: s.party });
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Panel>
      <PanelHeader
        title="Money to pay back to parties"
        description="Refund, retain or adjust a credit from the party’s money owed account. Money owed never move between parties."
        actions={<ExportMenu title="Money owed to parties" getTables={() => [{ title: 'Money owed to parties', columns: [{ label: 'Date' }, { label: 'Party' }, { label: 'Type' }, { label: 'Source' }, { label: 'Original', align: 'right' }, { label: 'Used', align: 'right' }, { label: 'Refunded', align: 'right' }, { label: 'Available', align: 'right' }, { label: 'Status' }], rows: rows.map((c) => [fmt.date(c.date), c.party.name, CREDIT_LABELS[c.type], c.sourceLabel, fmt.money(c.original), fmt.money(c.used), fmt.money(c.refunded), fmt.money(c.available), c.status]) }]} />}
      />
      <Table
        head={
          <>
            <Th>Date</Th>
            <Th mobile="wide">Party</Th>
            <Th>Type</Th>
            <Th>Source</Th>
            <Th align="right">Original</Th>
            <Th align="right">Available</Th>
            <Th>Status</Th>
          </>
        }
      >
        {rows.length === 0 ? (
          <EmptyRow colSpan={7}>No credits.</EmptyRow>
        ) : (
          rows.map((c) => (
            <tr key={c.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/credit', { id: c.party.id })}>
              <Td>{fmt.date(c.date)}</Td>
              <Td>{c.party.name}</Td>
              <Td>
                <Pill tone="purple">{CREDIT_LABELS[c.type]}</Pill>
              </Td>
              <Td className="font-mono text-[12px]">{c.sourceLabel}</Td>
              <Td align="right">{fmt.money(c.original)}</Td>
              <Td align="right">
                <Money value={c.available} tone="credit" strong />
              </Td>
              <Td>
                <StatusPill status={c.status} />
              </Td>
            </tr>
          ))
        )}
      </Table>
    </Panel>
  );
}
