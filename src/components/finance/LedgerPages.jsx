/**
 * Party ledgers (contribution, credit, statement). Every figure comes from computeBooks; nothing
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
  Tabs,
  Td,
  Th,
  buttonSecondary,
  controlClass,
} from './kit.jsx';
import { CreditLedger, LedgerTable, PartyStatement } from './PartyProfile.jsx';
import { PartyPicker } from './PartiesPage.jsx';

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
    if (only === 'credit') return s.totalCredit > 0;
    return true;
  });
  const t = books.totals;
  const tables = () => [
    {
      title: 'Party accounts',
      columns: [{ label: 'Code' }, { label: 'Party' }, { label: 'We have to get', align: 'right' }, { label: 'Party has given', align: 'right' }, { label: 'Still to come', align: 'right' }, { label: 'Extra contribution paid', align: 'right' }, { label: 'Other amount', align: 'right' }],
      rows: list.map((s) => [s.party.code, s.party.name, fmt.money(add(s.contribution.opening, s.contribution.charges)), fmt.money(s.contribution.received), fmt.money(maxMoney(s.contribution.outstanding, 0)), fmt.money(s.creditTotals.excess_contribution), fmt.money(s.creditTotals.other_approved)]),
    },
  ];
  return (
    <PageStack>
      <FigureGrid>
        <FigureCard label="Total we have to get" value={fmt.money(t.grossContributionReceivable)} tone="out" onClick={() => setOnly('due')} />
        <FigureCard label="We have to return" value={fmt.money(t.totalCredits)} tone="credit" onClick={() => setOnly('credit')} />
        <FigureCard label="Receipts not yet split" value={fmt.money(t.unallocatedReceipts)} hint="Held for groups, not parties" onClick={() => navigate('settlement/unallocated')} />
      </FigureGrid>
      <FilterPanel>
        <SearchBox id="al-q" value={q} onChange={setQ} />
        <FormField label="Show" htmlFor="al-only">
          <select id="al-only" value={only} onChange={(e) => setOnly(e.target.value)} className={controlClass}>
            <option value="">All parties</option>
            <option value="due">With contribution due</option>
            <option value="credit">With credit</option>
          </select>
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader title="All party accounts" description="Contribution and money-owed balances are separate accounts. Click a party to open its full statement." actions={<ExportMenu title="Party accounts" getTables={tables} />} />
        <Table
          head={
            <>
              <Th mobile="wide">Party</Th>
              <Th align="right">We have to get</Th>
              <Th align="right">Party has given</Th>
              <Th align="right">Still to come</Th>
              <Th align="right">We have to return</Th>
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={5}>No parties match.</EmptyRow>
          ) : (
            list.map((s) => (
              <tr key={s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/all', { id: s.party.id })}>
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
 * Account Book: one page for the two party accounts. The tabs choose
 * which account to read; the list below is the same list as before.
 */
export function AccountBookPage() {
  const { navigate, route } = useFinance();
  const tab = ['contribution', 'credit'].includes(route.params.tab) ? route.params.tab : 'contribution';
  return (
    <PageStack>
      <Tabs
        value={tab}
        onChange={(t) => navigate('ledgers/book', { tab: t })}
        tabs={[
          { id: 'contribution', label: 'We have to get' },
          { id: 'credit', label: 'We have to return' },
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
  const path = 'ledgers/all';
  const open = (extra = {}) => navigate(path, { tab: ledger, ...extra });
  const config = {
    contribution: {
      title: 'We have to get account',
      cols: ['Old balance', 'New amount', 'Received', 'Still to come', 'Extra paid'],
      row: (s) => [s.contribution.opening, s.contribution.charges, s.contribution.received, maxMoney(s.contribution.outstanding, 0), s.contribution.creditCreated],
      filter: (s) => s.contribution.opening || s.contribution.charges || s.contribution.received,
    },
    credit: {
      title: 'We have to return account',
      cols: ['Extra contribution paid', 'Other amount', 'Refunded', 'Available'],
      row: (s) => [s.creditTotals.excess_contribution, s.creditTotals.other_approved, sum(s.credits, (c) => c.refunded), s.totalCredit],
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

/**
 * Party & Balances: the balances list, the two party accounts and the party
 * statement together on one page. Pick a party (here or from any list) and
 * everything below shows that party. It only reads figures; nothing is saved.
 */
export function PartyBalancesPage() {
  const { route, navigate, books, fmt } = useFinance();
  const id = route.params.id;
  const heading = (text) => <h2 className="px-1 pt-2 text-[15px] font-semibold text-[#111827]">{text}</h2>;
  if (!id) {
    return (
      <PageStack>
        <AllLedgers />
        {heading('Party accounts')}
        <LedgerByType key="contribution" ledger="contribution" />
        <LedgerByType key="credit" ledger="credit" />
        {heading('Party statement')}
        <PartyPicker label="Choose a party" value="" onPick={(pid) => navigate('ledgers/all', { id: pid })} compact />
        <EmptyState title="Choose a party">The statement lists every record with each account’s balance after it.</EmptyState>
      </PageStack>
    );
  }
  const s = books.parties.get(id);
  return (
    <PageStack>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PartyPicker label="Party" value={id} onPick={(pid) => navigate('ledgers/all', { id: pid })} compact />
        <button type="button" className={buttonSecondary} onClick={() => navigate('ledgers/all')}>
          All parties
        </button>
      </div>
      {!s ? (
        <EmptyState title="That party is not there any more">Choose another party above.</EmptyState>
      ) : (
        <>
          <FigureGrid>
            <FigureCard label="We have to get" value={fmt.money(add(s.contribution.opening, s.contribution.charges))} />
            <FigureCard label="Party has given" value={fmt.money(s.contribution.received)} tone="in" />
            <FigureCard label="Still to come" value={fmt.money(maxMoney(s.contribution.outstanding, 0))} tone={s.contribution.outstanding > 0 ? 'out' : undefined} />
            <FigureCard label="We have to return" value={fmt.money(s.totalCredit)} tone={s.totalCredit > 0 ? 'credit' : undefined} />
          </FigureGrid>
          <LedgerTable key={`c-${id}`} partyId={id} />
          <CreditLedger key={`r-${id}`} partyId={id} />
          {heading('Party statement')}
          <PartyStatement key={`s-${id}`} partyId={id} />
        </>
      )}
    </PageStack>
  );
}

export function StatementPage() {
  const { route, navigate } = useFinance();
  const id = route.params.id;
  return (
    <PageStack>
      <PartyPicker label="Party" value={id} onPick={(pid) => navigate('ledgers/all', { id: pid })} compact />
      {id ? <PartyStatement key={id} partyId={id} /> : <EmptyState title="Choose a party">The statement lists every record with each account’s balance after it.</EmptyState>}
    </PageStack>
  );
}

export function CreditList({ onlyAvailable = true }) {
  const { books, fmt, navigate } = useFinance();
  const rows = [];
  for (const s of books.parties.values()) for (const c of s.credits) if (!onlyAvailable || c.available > 0) rows.push({ ...c, party: s.party });
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <Panel>
      <PanelHeader
        title="Money we have to return"
        description="Refund, retain or adjust a credit from the party’s account of money due to the party. Amounts due to a party never move between parties."
        actions={<ExportMenu title="We have to return" getTables={() => [{ title: 'We have to return', columns: [{ label: 'Date' }, { label: 'Party' }, { label: 'Type' }, { label: 'Source' }, { label: 'Original', align: 'right' }, { label: 'Used', align: 'right' }, { label: 'Refunded', align: 'right' }, { label: 'Available', align: 'right' }, { label: 'Status' }], rows: rows.map((c) => [fmt.date(c.date), c.party.name, CREDIT_LABELS[c.type], c.sourceLabel, fmt.money(c.original), fmt.money(c.used), fmt.money(c.refunded), fmt.money(c.available), c.status]) }]} />}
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
            <tr key={c.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/all', { id: c.party.id })}>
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
