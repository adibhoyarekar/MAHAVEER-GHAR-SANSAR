/**
 * Visual Analytics. Every diagram reads the posted records through
 * viz.js; nothing is typed in. Each view can switch between Diagram,
 * Chart and Table, and every diagram has zoom, fit, fullscreen and
 * PNG / SVG / PDF export through DiagramFrame.
 */
import { useMemo, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { STORAGE_KEYS } from '../../finance/store.js';
import { FLOW_STYLES, generateCashFlowData, generateGroupVisualizationData, generatePartyVisualizationData, generateSankeyData, generateTimeline, generateWaterfallData, monthlyCash } from '../../finance/viz.js';
import { calculateSettlement } from '../../finance/engine.js';
import { CATEGORY_LABELS, monthLabel } from '../../finance/format.js';
import { add, maxMoney, sum } from '../../finance/money.js';
import {
  EmptyRow,
  EmptyState,
  ExportMenu,
  FigureCard,
  FigureGrid,
  FilterPanel,
  FormErrors,
  FormField,
  Money,
  MultiPartyPicker,
  Notice,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  Table,
  Tabs,
  Td,
  Th,
  buttonPrimary,
  buttonSecondary,
  controlClass,
} from './kit.jsx';
import { BarChart, HBarChart, SERIES } from './charts.jsx';
import { MoneyFlowDiagram, RelationshipDiagram, SankeyDiagram, StepFlowDiagram, TimelineDiagram, WaterfallDiagram } from './diagrams.jsx';
import { PartyPicker } from './PartiesPage.jsx';
import { PartyDiagrams, advanceSteps, contributionSteps } from './PartyProfile.jsx';

/* ---- shared filter bar ---- */

function useVizFilters(initial = {}) {
  const [f, setF] = useState({ from: '', to: '', partyIds: [], categories: [], ...initial });
  return [f, (patch) => setF((x) => ({ ...x, ...patch }))];
}

function VizFilters({ f, set, withParties = true }) {
  const { state } = useFinance();
  return (
    <FilterPanel>
      <FormField label="From" htmlFor="vz-from">
        <input id="vz-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
      </FormField>
      <FormField label="To" htmlFor="vz-to">
        <input id="vz-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
      </FormField>
      <FormField label="Flow type" htmlFor="vz-cat">
        <select id="vz-cat" value={f.categories[0] || ''} onChange={(e) => set({ categories: e.target.value ? [e.target.value] : [] })} className={controlClass}>
          <option value="">All flows</option>
          {Object.entries(FLOW_STYLES).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
      </FormField>
      {withParties && (
        <FormField label="Party" htmlFor="vz-party">
          <select id="vz-party" value={f.partyIds[0] || ''} onChange={(e) => set({ partyIds: e.target.value ? [e.target.value] : [] })} className={controlClass}>
            <option value="">All parties</option>
            {[...state.parties].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
      )}
    </FilterPanel>
  );
}

function filterText(f, state, fmt) {
  const names = f.partyIds.map((id) => state.parties.find((p) => p.id === id)?.name).filter(Boolean);
  return [f.from && `From ${fmt.date(f.from)}`, f.to && `To ${fmt.date(f.to)}`, f.categories.length && FLOW_STYLES[f.categories[0]]?.label, names.length && names.join(', ')].filter(Boolean).join(' · ');
}

/** Diagram / Chart / Table switch around one dataset. */
function ViewSwitch({ title, diagram, chart, table, defaultView = 'diagram' }) {
  const [view, setView] = useState(defaultView);
  const tabs = [diagram && { id: 'diagram', label: 'Diagram' }, chart && { id: 'chart', label: 'Chart' }, table && { id: 'table', label: 'Table' }].filter(Boolean);
  return (
    <Panel>
      <PanelHeader title={title} actions={<Tabs tabs={tabs} value={view} onChange={setView} />} />
      <PanelBody>{view === 'diagram' ? diagram : view === 'chart' ? chart : table}</PanelBody>
    </Panel>
  );
}

function FlowTable({ flow, onOpen }) {
  const { fmt } = useFinance();
  return (
    <Table head={<><Th>Counterparty</Th><Th>Flow</Th><Th align="right">Cash in</Th><Th align="right">Cash out</Th><Th align="right">Records</Th></>}>
      {flow.edges.length === 0 ? (
        <EmptyRow colSpan={5}>No cash moved for these filters.</EmptyRow>
      ) : (
        flow.edges.map((e) => (
          <tr key={e.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => onOpen(e.txIds)}>
            <Td>{flow.nodes.find((n) => n.id === e.nodeId)?.label}</Td>
            <Td>{FLOW_STYLES[e.flow]?.label || e.flow}</Td>
            <Td align="right">{e.direction === 'in' ? <Money value={e.amount} tone="in" /> : ''}</Td>
            <Td align="right">{e.direction === 'out' ? <Money value={e.amount} tone="out" /> : ''}</Td>
            <Td align="right">{e.txIds.length}</Td>
          </tr>
        ))
      )}
      <tr className="border-t-2 border-[#E5E7EB] bg-[#F9FAFB] font-semibold">
        <Td>Total</Td>
        <Td />
        <Td align="right">{fmt.money(flow.totalIn)}</Td>
        <Td align="right">{fmt.money(flow.totalOut)}</Td>
        <Td />
      </tr>
    </Table>
  );
}

function flowTable(flow, fmt, title = 'Money flow') {
  return {
    title,
    columns: [{ label: 'Counterparty' }, { label: 'Flow' }, { label: 'Cash in', align: 'right' }, { label: 'Cash out', align: 'right' }, { label: 'Entries' }],
    rows: flow.edges.map((e) => [flow.nodes.find((n) => n.id === e.nodeId)?.label, FLOW_STYLES[e.flow]?.label || e.flow, e.direction === 'in' ? fmt.money(e.amount) : '', e.direction === 'out' ? fmt.money(e.amount) : '', String(e.txIds.length)]),
    totalRow: ['Total', '', fmt.money(flow.totalIn), fmt.money(flow.totalOut), ''],
  };
}

function useOpeners() {
  const { navigate } = useFinance();
  return {
    openIds: (ids) => ids && ids.length && navigate('cash/all', ids.length === 1 ? { tx: ids[0] } : { ids: ids.join(',') }),
    openNode: (n) => (n.partyId ? navigate('parties/details', { id: n.partyId, tab: 'visual' }) : n.groupId ? navigate('settlement/unallocated') : null),
  };
}

/* ------------------------------------------------------------------ */
/* Overview + money flow                                               */
/* ------------------------------------------------------------------ */

export function AnalyticsOverview() {
  const { state, books, fmt } = useFinance();
  const [f, set] = useVizFilters();
  const [period, setPeriod] = useState('daily');
  const { openIds, openNode } = useOpeners();
  const flow = useMemo(() => generateCashFlowData(state, books, f), [state, books, f]);
  const sankey = useMemo(() => generateSankeyData(state, books, f), [state, books, f]);
  const waterfall = useMemo(() => generateWaterfallData(books, f, period), [books, f, period]);
  const fl = filterText(f, state, fmt);
  const monthly = monthlyCash(state, f);
  return (
    <PageStack>
      <VizFilters f={f} set={set} />
      <FigureGrid>
        <FigureCard label="Cash in (filtered)" value={fmt.money(flow.totalIn)} tone="in" />
        <FigureCard label="Cash out (filtered)" value={fmt.money(flow.totalOut)} tone="out" />
        <FigureCard label="Other side" value={String(flow.nodes.length)} />
        <FigureCard label="Cash in hand today" value={fmt.money(books.totals.currentCash)} />
      </FigureGrid>
      <ViewSwitch
        title="Company money flow"
        diagram={<MoneyFlowDiagram title="Company money flow" flow={flow} filterLine={fl} onEdgeClick={(e) => openIds(e.txIds)} onNodeClick={openNode} />}
        chart={<BarChart data={monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), values: { in: m.cashIn, out: m.cashOut } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} />}
        table={
          <>
            <div className="mb-3 flex justify-end">
              <ExportMenu title="Money flow" getTables={() => [flowTable(flow, fmt)]} filterLine={fl} />
            </div>
            <FlowTable flow={flow} onOpen={openIds} />
          </>
        }
      />
      <ViewSwitch
        title="Sankey money flow"
        diagram={<SankeyDiagram title="Sankey money flow" data={sankey} filterLine={fl} onLinkClick={(l) => openIds(l.txIds)} />}
        table={
          <Table head={<><Th>Source / destination</Th><Th align="right">Into cash</Th><Th align="right">Out of cash</Th></>}>
            {sankey.sources.map((s) => (
              <tr key={`s-${s.id}`}>
                <Td>{s.label}</Td>
                <Td align="right">{fmt.money(s.amount)}</Td>
                <Td />
              </tr>
            ))}
            {sankey.targets.map((s) => (
              <tr key={`t-${s.id}`}>
                <Td>{s.label}</Td>
                <Td />
                <Td align="right">{fmt.money(s.amount)}</Td>
              </tr>
            ))}
          </Table>
        }
      />
      <ViewSwitch title="Party relationships" diagram={<RelationshipDiagram title="Party relationships" flow={flow} books={books} parties={state.parties.filter((p) => flow.nodes.some((n) => n.partyId === p.id))} filterLine={fl} onNodeClick={openNode} onEdgeClick={(e) => openIds(e.txIds)} />} table={<FlowTable flow={flow} onOpen={openIds} />} />
      <Panel>
        <PanelHeader
          title="Cash balance waterfall"
          actions={
            <select aria-label="Waterfall period" value={period} onChange={(e) => setPeriod(e.target.value)} className={`${controlClass} w-36`}>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="voucher">Per entry</option>
            </select>
          }
        />
        <PanelBody>
          <WaterfallDiagram title="Cash balance waterfall" data={waterfall} filterLine={fl} onBarClick={(b) => openIds(b.txIds)} />
        </PanelBody>
      </Panel>
    </PageStack>
  );
}

export function MoneyFlowPage() {
  const { state, books, fmt } = useFinance();
  const [f, set] = useVizFilters();
  const { openIds, openNode } = useOpeners();
  const flow = useMemo(() => generateCashFlowData(state, books, f), [state, books, f]);
  const fl = filterText(f, state, fmt);
  return (
    <PageStack>
      <VizFilters f={f} set={set} />
      <ViewSwitch
        title="Money flow"
        diagram={<MoneyFlowDiagram title="Money flow" flow={flow} filterLine={fl} onEdgeClick={(e) => openIds(e.txIds)} onNodeClick={openNode} caption="Click an arrow to open the records behind it, or a party to open its profile." />}
        table={
          <>
            <div className="mb-3 flex justify-end">
              <ExportMenu title="Money flow" getTables={() => [flowTable(flow, fmt)]} filterLine={fl} />
            </div>
            <FlowTable flow={flow} onOpen={openIds} />
          </>
        }
      />
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Party-wise                                                          */
/* ------------------------------------------------------------------ */

export function PartyVisualPage() {
  const { state, books, route, navigate } = useFinance();
  const id = route.params.id;
  const viz = useMemo(() => (id && books.parties.has(id) ? generatePartyVisualizationData(state, books, id) : null), [state, books, id]);
  return (
    <PageStack>
      <PartyPicker label="Party" value={id} onPick={(pid) => navigate('visual/party', { id: pid })} compact />
      {viz ? <PartyDiagrams partyId={id} viz={viz} /> : <EmptyState title="Choose a party">See its money flow, contribution and advance flows, timeline and settle-up breakdown.</EmptyState>}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Custom selection                                                    */
/* ------------------------------------------------------------------ */

function loadSelections() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.savedSelections) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

const DEFAULT_FORM = { name: '', partyIds: [], from: '', to: '', contribution: true, advance: true, credit: true, cash: true, settlement: true, type: 'auto', save: 'no' };

export function CustomGroupPage() {
  const { state, books, fmt, route, logEvent, navigate } = useFinance();
  const groupParam = route.params.group || '';
  const [mode, setMode] = useState(groupParam ? 'group' : 'custom');
  const [groupId, setGroupId] = useState(groupParam);
  const [form, setForm] = useState(() => (groupParam ? { ...DEFAULT_FORM, partyIds: state.parties.filter((p) => p.groupId === groupParam).map((p) => p.id) } : DEFAULT_FORM));
  const [generated, setGenerated] = useState(() => (groupParam ? { ...DEFAULT_FORM, partyIds: state.parties.filter((p) => p.groupId === groupParam).map((p) => p.id), groupId: groupParam } : null));
  const [saved, setSaved] = useState(loadSelections);
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const set = (patch) => setForm((x) => ({ ...x, ...patch }));

  const pickGroup = (gid) => {
    setGroupId(gid);
    set({ partyIds: state.parties.filter((p) => p.groupId === gid).map((p) => p.id), name: state.groups.find((g) => g.id === gid)?.name || '' });
  };

  const persist = (list) => {
    try {
      localStorage.setItem(STORAGE_KEYS.savedSelections, JSON.stringify(list));
      setSaved(list);
      return true;
    } catch (error) {
      setErrors([{ field: null, message: `The selection could not be saved in this browser (${error.message}).` }]);
      return false;
    }
  };

  const generate = () => {
    if (!form.partyIds.length) return setErrors([{ field: 'partyIds', message: 'Select at least one party.' }]);
    if (form.from && form.to && form.from > form.to) return setErrors([{ field: 'to', message: 'Date to must be on or after date from.' }]);
    setErrors([]);
    setGenerated({ ...form, groupId: mode === 'group' ? groupId : null });
    if (form.save === 'yes') saveSelection();
  };

  const saveSelection = () => {
    if (!form.partyIds.length) return setErrors([{ field: 'partyIds', message: 'Select at least one party.' }]);
    const name = form.name.trim() || `Selection of ${form.partyIds.length} parties`;
    const entry = { id: `sel_${Date.now().toString(36)}`, name, ...form, groupId: mode === 'group' ? groupId : null, savedAt: new Date().toISOString() };
    if (persist([...saved.filter((s) => s.name !== name), entry])) {
      logEvent({ module: 'Visual Analytics', action: 'Selection saved', recordId: name, description: `Saved custom selection "${name}" with ${form.partyIds.length} parties. This is a view only and creates no financial group.` });
      setMsg(`Saved “${name}”. A saved selection is only a view; it creates no group balance.`);
    }
  };

  return (
    <PageStack>
      <Notice tone="info" title="A selection is a view, not a financial group">
        Comparing parties here never creates a shared liability. Only a financial contribution group set up in Party Management can hold a group balance.
      </Notice>
      <Panel>
        <PanelHeader title="Custom group visualization" />
        <PanelBody className="space-y-4">
          <FormErrors errors={errors} />
          {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
          <Tabs
            tabs={[
              { id: 'custom', label: 'Custom temporary selection' },
              { id: 'group', label: 'Existing party group' },
            ]}
            value={mode}
            onChange={setMode}
          />
          {mode === 'group' && (
            <FormField label="Party group" htmlFor="cg-group">
              <select id="cg-group" value={groupId} onChange={(e) => pickGroup(e.target.value)} className={`${controlClass} max-w-md`}>
                <option value="">Choose a group</option>
                {state.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.type === 'financial' ? 'financial contribution group' : 'reporting group'})
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Selection name (optional)" htmlFor="cg-name">
              <input id="cg-name" value={form.name} onChange={(e) => set({ name: e.target.value })} className={controlClass} />
            </FormField>
            <FormField label="Date from" htmlFor="cg-from">
              <input id="cg-from" type="date" value={form.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
            </FormField>
            <FormField label="Date to" htmlFor="cg-to">
              <input id="cg-to" type="date" value={form.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
            </FormField>
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-medium text-[#4B5563]">Select parties</p>
            <MultiPartyPicker parties={state.parties} value={form.partyIds} onChange={(ids) => set({ partyIds: ids })} />
          </div>
          <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-[#374151]">
            <legend className="mb-1.5 text-[12px] font-medium text-[#4B5563]">Include</legend>
            {[
              ['contribution', 'Contribution account'],
              ['advance', 'Advance account'],
              ['credit', 'Money owed account'],
              ['cash', 'Cash transactions'],
              ['settlement', 'Settle-ups'],
            ].map(([k, l]) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={form[k]} onChange={(e) => set({ [k]: e.target.checked })} className="h-4 w-4 accent-[#0F3D2E]" />
                {l}
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Visualization type" htmlFor="cg-type">
              <select id="cg-type" value={form.type} onChange={(e) => set({ type: e.target.value })} className={controlClass}>
                <option value="auto">Auto</option>
                <option value="flow">Money flow</option>
                <option value="sankey">Sankey</option>
                <option value="waterfall">Waterfall</option>
                <option value="timeline">Timeline</option>
                <option value="comparison">Comparison</option>
              </select>
            </FormField>
            <FormField label="Save selection" htmlFor="cg-save">
              <select id="cg-save" value={form.save} onChange={(e) => set({ save: e.target.value })} className={controlClass}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </FormField>
            {saved.length > 0 && (
              <FormField label="Open a saved selection" htmlFor="cg-open">
                <select
                  id="cg-open"
                  value=""
                  onChange={(e) => {
                    const s = saved.find((x) => x.id === e.target.value);
                    if (!s) return;
                    setForm({ ...DEFAULT_FORM, ...s, partyIds: s.partyIds.filter((id) => books.parties.has(id)) });
                    setMode(s.groupId ? 'group' : 'custom');
                    setGroupId(s.groupId || '');
                  }}
                  className={controlClass}
                >
                  <option value="">Choose…</option>
                  {saved.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={buttonSecondary} onClick={() => { setForm(DEFAULT_FORM); setGenerated(null); setGroupId(''); }}>
              Reset selection
            </button>
            <button type="button" className={buttonSecondary} onClick={saveSelection}>
              Save custom group
            </button>
            <button type="button" className={buttonPrimary} onClick={generate}>
              Generate visualization
            </button>
          </div>
        </PanelBody>
      </Panel>
      {generated && <GroupResult key={JSON.stringify(generated)} sel={generated} onParty={(id) => navigate('visual/party', { id })} />}
    </PageStack>
  );
}

function GroupResult({ sel, onParty }) {
  const { state, books, fmt } = useFinance();
  const { openIds, openNode } = useOpeners();
  const filters = { from: sel.from, to: sel.to };
  const data = useMemo(() => generateGroupVisualizationData(state, books, sel.partyIds, filters, { groupId: sel.groupId }), [state, books, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const sankey = useMemo(() => generateSankeyData(state, books, { ...filters, partyIds: sel.partyIds }), [state, books, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const waterfall = useMemo(() => generateWaterfallData(books, filters, 'voucher'), [books, sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const s = data.summary;
  const title = sel.name || `${data.members.length} selected parties`;
  const fl = [title, sel.from && `From ${fmt.date(sel.from)}`, sel.to && `To ${fmt.date(sel.to)}`].filter(Boolean).join(' · ');
  const type = sel.type === 'auto' ? 'all' : sel.type;
  const show = (t) => type === 'all' || type === t;
  const memberTable = {
    title: `Members — ${title}`,
    columns: [{ label: 'Party' }, { label: 'Contribution charged', align: 'right' }, { label: 'Paid', align: 'right' }, { label: 'Balance left', align: 'right' }, { label: 'Advance given', align: 'right' }, { label: 'Returned', align: 'right' }, { label: 'Advance not yet returned', align: 'right' }, { label: 'Money owed', align: 'right' }],
    rows: data.members.map((m) => [m.name, fmt.money(m.contributionDue), fmt.money(m.paid), fmt.money(m.outstanding), fmt.money(m.advanceGiven), fmt.money(m.returned), fmt.money(m.advanceOutstanding), fmt.money(m.credit)]),
    totalRow: ['Total', fmt.money(sum(data.members, (m) => m.contributionDue)), fmt.money(sum(data.members, (m) => m.paid)), fmt.money(s.memberOutstanding), fmt.money(s.advancesGiven), fmt.money(s.advancesReturned), fmt.money(s.outstandingAdvances), fmt.money(s.totalCredits)],
  };
  const groupSteps = [
    { label: 'Old unpaid contribution', amount: s.openingContribution, op: 'start', tone: 'neutral' },
    { label: 'Contribution charges', amount: s.contributionCharges, op: 'add', tone: 'info' },
    { label: 'Received from members', amount: s.contributionsReceived, op: 'sub', tone: 'in' },
    ...(s.groupPool ? [{ label: 'Group receipt (not yet split)', amount: s.groupPool, op: 'sub', tone: 'pending', note: 'Split among parties pending' }] : []),
    { label: 'Gross outstanding', amount: s.grossOutstanding, op: 'total', tone: 'out' },
  ];
  return (
    <PageStack>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-6">
        <FigureCard label="Selected parties" value={String(s.count)} />
        <FigureCard label="Old unpaid contribution" value={fmt.money(s.openingContribution)} />
        <FigureCard label="Contribution charges" value={fmt.money(s.contributionCharges)} />
        <FigureCard label="Contributions received" value={fmt.money(s.contributionsReceived)} tone="in" />
        <FigureCard label="Total contribution still unpaid" value={fmt.money(s.grossOutstanding)} tone="out" hint={s.groupPool ? `After ${fmt.money(s.groupPool)} not yet split group receipt` : undefined} />
        <FigureCard label="Advances given" value={fmt.money(s.advancesGiven)} />
        <FigureCard label="Advances returned" value={fmt.money(s.advancesReturned)} tone="in" />
        <FigureCard label="Advances not yet returned" value={fmt.money(s.outstandingAdvances)} tone="pending" />
        <FigureCard label="Money owed to parties" value={fmt.money(s.totalCredits)} tone="credit" />
        <FigureCard label="Cash received" value={fmt.money(s.cashReceived)} tone="in" />
        <FigureCard label="Cash paid" value={fmt.money(s.cashPaid)} tone="out" />
      </div>
      {s.excludedPool > 0 && (
        <Notice tone="info" title={`${fmt.money(s.excludedPool)} of group receipts is not included`}>
          It was received for a group whose members are only partly in this selection, so it cannot be credited to the selected parties.
        </Notice>
      )}
      <Panel>
        <PanelHeader title="Individual members" description="Each party separately. Click a party to open its own diagrams." actions={<ExportMenu title={`Group visualization — ${title}`} getTables={() => [memberTable, flowTable(data.flow, fmt, 'Group money flow')]} filterLine={fl} />} />
        <Table head={<><Th mobile="wide">Party</Th>{sel.contribution && <><Th align="right">Contribution charged</Th><Th align="right">Paid</Th><Th align="right">Balance left</Th></>}{sel.advance && <><Th align="right">Advance given</Th><Th align="right">Returned</Th><Th align="right">Advance not yet returned</Th></>}{sel.credit && <Th align="right">Money owed</Th>}{sel.settlement && <><Th align="right">To collect</Th><Th align="right">To pay back</Th></>}</>}>
          {data.members.map((m) => (
            <tr key={m.partyId} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => onParty(m.partyId)}>
              <Td className="font-medium">{m.name}</Td>
              {sel.contribution && (
                <>
                  <Td align="right">{fmt.money(m.contributionDue)}</Td>
                  <Td align="right"><Money value={m.paid} tone="in" /></Td>
                  <Td align="right"><Money value={m.outstanding} tone={m.outstanding ? 'out' : undefined} /></Td>
                </>
              )}
              {sel.advance && (
                <>
                  <Td align="right">{fmt.money(m.advanceGiven)}</Td>
                  <Td align="right"><Money value={m.returned} tone="in" /></Td>
                  <Td align="right"><Money value={m.advanceOutstanding} tone={m.advanceOutstanding ? 'pending' : undefined} /></Td>
                </>
              )}
              {sel.credit && <Td align="right"><Money value={m.credit} tone={m.credit ? 'credit' : undefined} /></Td>}
              {sel.settlement && (
                <>
                  <Td align="right">{fmt.money(m.settlement.amountToCollect)}</Td>
                  <Td align="right">{fmt.money(m.settlement.amountToPay)}</Td>
                </>
              )}
            </tr>
          ))}
        </Table>
      </Panel>
      {sel.contribution && (
        <Panel>
          <PanelHeader title="Group contribution" />
          <PanelBody>
            <StepFlowDiagram title={`Group contribution — ${title}`} steps={groupSteps} filterLine={fl} caption={s.groupPool ? 'The group receipt is already in Company Cash. When it is split to members, it moves into “received from members” without adding new cash.' : undefined} />
          </PanelBody>
        </Panel>
      )}
      {sel.cash && show('flow') && (
        <ViewSwitch title="Group money flow" diagram={<MoneyFlowDiagram title={`Group money flow — ${title}`} flow={data.flow} filterLine={fl} onEdgeClick={(e) => openIds(e.txIds)} onNodeClick={openNode} />} table={<FlowTable flow={data.flow} onOpen={openIds} />} />
      )}
      {(show('comparison') || type === 'all') && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {sel.contribution && (
            <Panel>
              <PanelHeader title="Party contribution comparison" />
              <PanelBody>
                <HBarChart rows={data.members.map((m) => ({ key: m.partyId, label: m.name, paid: m.paid, outstanding: m.outstanding }))} parts={[{ key: 'paid', label: 'Paid', color: SERIES.in }, { key: 'outstanding', label: 'Balance left', color: SERIES.out }]} onSelect={(r) => onParty(r.key)} />
              </PanelBody>
            </Panel>
          )}
          {sel.advance && (
            <Panel>
              <PanelHeader title="Party advance comparison" />
              <PanelBody>
                <BarChart data={data.members.filter((m) => m.advanceGiven || m.returned).map((m) => ({ key: m.partyId, label: m.name, values: { given: m.advanceGiven, returned: m.returned } }))} series={[{ key: 'given', label: 'Given', color: SERIES.out }, { key: 'returned', label: 'Returned', color: SERIES.in }]} onSelect={(d) => onParty(d.key)} />
              </PanelBody>
            </Panel>
          )}
          {sel.cash && (
            <Panel>
              <PanelHeader title="Group cash in vs cash out" />
              <PanelBody>
                <BarChart data={data.monthly.map((m) => ({ key: m.month, label: monthLabel(m.month), values: { in: m.cashIn, out: m.cashOut } }))} series={[{ key: 'in', label: 'Cash in', color: SERIES.in }, { key: 'out', label: 'Cash out', color: SERIES.out }]} />
              </PanelBody>
            </Panel>
          )}
          {sel.settlement && (
            <Panel>
              <PanelHeader title="Settle-up comparison by party" />
              <PanelBody>
                <HBarChart rows={data.members.map((m) => ({ key: m.partyId, label: m.name, collect: m.settlement.amountToCollect, pay: m.settlement.amountToPay }))} parts={[{ key: 'collect', label: 'To collect', color: SERIES.out }, { key: 'pay', label: 'To pay back', color: SERIES.credit }]} onSelect={(r) => onParty(r.key)} />
              </PanelBody>
            </Panel>
          )}
        </div>
      )}
      {sel.cash && show('sankey') && (
        <Panel>
          <PanelHeader title="Group Sankey" />
          <PanelBody>
            <SankeyDiagram title={`Group Sankey — ${title}`} data={sankey} filterLine={fl} onLinkClick={(l) => openIds(l.txIds)} />
          </PanelBody>
        </Panel>
      )}
      {sel.cash && type === 'waterfall' && (
        <Panel>
          <PanelHeader title="Company cash waterfall for the period" description="The waterfall shows Company Cash as a whole, because a balance belongs to the cash account, not to a selection of parties." />
          <PanelBody>
            <WaterfallDiagram title="Cash waterfall" data={waterfall} filterLine={fl} onBarClick={(b) => openIds(b.txIds)} />
          </PanelBody>
        </Panel>
      )}
      {(show('timeline') || type === 'all') && (
        <Panel>
          <PanelHeader title="Transaction timeline" />
          <PanelBody>
            <TimelineDiagram title={`Timeline — ${title}`} events={data.timeline} filterLine={fl} onEventClick={(e) => openIds([e.id])} />
          </PanelBody>
        </Panel>
      )}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Company-wide contribution / advance / timeline / settlement         */
/* ------------------------------------------------------------------ */

function companySummary(books) {
  const all = [...books.parties.values()];
  return {
    openingContributionDue: sum(all, (s) => s.contribution.opening),
    contributionCharges: add(sum(all, (s) => s.contribution.charges), sum([...books.groups.values()], (g) => add(g.charges, g.openingDue))),
    contributionApplied: add(sum(all, (s) => s.contribution.applied), books.totals.groupPoolTotal),
    contributionAdjusted: sum(all, (s) => s.contribution.adjustments),
    contributionOutstanding: books.totals.grossContributionReceivable,
    openingAdvance: sum(all, (s) => s.advance.opening),
    advanceReceived: sum(all, (s) => s.advance.given),
    advanceApplied: sum(all, (s) => s.advance.applied),
    advanceWrittenOff: sum(all, (s) => s.advance.writtenOff),
    advanceOutstanding: books.totals.outstandingAdvances,
  };
}

export function ContributionVisualPage() {
  const { books, fmt, navigate } = useFinance();
  const c = companySummary(books);
  const rows = [...books.parties.values()].filter((s) => s.contribution.opening || s.contribution.charges || s.contribution.received);
  return (
    <PageStack>
      <ViewSwitch
        title="Contribution flow — all parties"
        diagram={
          <StepFlowDiagram
            title="Contribution flow"
            steps={contributionSteps(c)}
            branch={books.totals.contributionCredits ? [{ label: 'Extra contribution paid', amount: books.totals.contributionCredits, tone: 'credit', from: 2 }] : []}
            caption={`Received includes ${fmt.money(books.totals.groupPoolTotal)} of group receipts not yet split to members. Net amount to collect after extra paid: ${fmt.money(books.totals.netContributionReceivable)}.`}
          />
        }
        chart={<HBarChart rows={rows.map((s) => ({ key: s.party.id, label: s.party.name, paid: s.contribution.applied, outstanding: maxMoney(s.contribution.outstanding, 0) }))} parts={[{ key: 'paid', label: 'Applied', color: SERIES.in }, { key: 'outstanding', label: 'Balance left', color: SERIES.out }]} onSelect={(r) => navigate('ledgers/contribution', { id: r.key })} />}
        table={
          <Table head={<><Th mobile="wide">Party</Th><Th align="right">Due</Th><Th align="right">Received</Th><Th align="right">Balance left</Th><Th align="right">Money owed</Th></>}>
            {rows.map((s) => (
              <tr key={s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/contribution', { id: s.party.id })}>
                <Td>{s.party.name}</Td>
                <Td align="right">{fmt.money(add(s.contribution.opening, s.contribution.charges))}</Td>
                <Td align="right">{fmt.money(s.contribution.received)}</Td>
                <Td align="right">{fmt.money(maxMoney(s.contribution.outstanding, 0))}</Td>
                <Td align="right">{fmt.money(s.creditTotals.excess_contribution)}</Td>
              </tr>
            ))}
          </Table>
        }
      />
    </PageStack>
  );
}

export function AdvanceVisualPage() {
  const { books, fmt, navigate } = useFinance();
  const c = companySummary(books);
  const rows = [...books.parties.values()].filter((s) => s.advance.opening || s.advance.given || s.advance.returned);
  return (
    <ViewSwitch
      title="Advance flow — all parties"
      diagram={<StepFlowDiagram title="Advance flow" steps={advanceSteps(c)} branch={books.totals.advanceReturnCredits ? [{ label: 'Extra advance returned', amount: books.totals.advanceReturnCredits, tone: 'credit', from: 2 }] : []} caption="Returns above an advance are a separate credit, never a negative advance." />}
      chart={<BarChart data={rows.map((s) => ({ key: s.party.id, label: s.party.name, values: { given: add(s.advance.opening, s.advance.given), returned: s.advance.returned } }))} series={[{ key: 'given', label: 'Given', color: SERIES.out }, { key: 'returned', label: 'Returned', color: SERIES.in }]} onSelect={(d) => navigate('ledgers/advance', { id: d.key })} />}
      table={
        <Table head={<><Th mobile="wide">Party</Th><Th align="right">Given</Th><Th align="right">Returned</Th><Th align="right">Balance left</Th><Th align="right">Extra returned</Th></>}>
          {rows.map((s) => (
            <tr key={s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('ledgers/advance', { id: s.party.id })}>
              <Td>{s.party.name}</Td>
              <Td align="right">{fmt.money(add(s.advance.opening, s.advance.given))}</Td>
              <Td align="right">{fmt.money(s.advance.returned)}</Td>
              <Td align="right">{fmt.money(maxMoney(s.advance.outstanding, 0))}</Td>
              <Td align="right">{fmt.money(s.creditTotals.excess_advance_return)}</Td>
            </tr>
          ))}
        </Table>
      }
    />
  );
}

export function TimelinePage() {
  const { state, fmt } = useFinance();
  const [f, set] = useVizFilters();
  const { openIds } = useOpeners();
  const events = useMemo(() => generateTimeline(state, f), [state, f]);
  const fl = filterText(f, state, fmt);
  return (
    <PageStack>
      <VizFilters f={f} set={set} />
      <ViewSwitch
        title="Transaction timeline"
        diagram={<TimelineDiagram events={events} filterLine={fl} onEventClick={(e) => openIds([e.id])} />}
        table={
          <Table head={<><Th>Date</Th><Th>Entry</Th><Th mobile="wide">Party</Th><Th>Category</Th><Th align="right">Amount</Th></>}>
            {events.length === 0 ? (
              <EmptyRow colSpan={5}>No records.</EmptyRow>
            ) : (
              events.map((e) => (
                <tr key={e.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => openIds([e.id])}>
                  <Td>{fmt.date(e.date)}</Td>
                  <Td className="font-mono text-[12px]">{e.voucherNo}</Td>
                  <Td>{e.party}</Td>
                  <Td>{e.category}</Td>
                  <Td align="right">
                    <Money value={e.amount} tone={e.direction === 'in' ? 'in' : e.direction === 'out' ? 'out' : undefined} />
                  </Td>
                </tr>
              ))
            )}
          </Table>
        }
      />
    </PageStack>
  );
}

export function SettlementVisualPage() {
  const { books, fmt, navigate } = useFinance();
  const list = [...books.parties.values()].map((s) => ({ s, pos: calculateSettlement(books, s.party.id) })).filter((x) => x.pos.amountToCollect || x.pos.amountToPay);
  const collect = sum(list, (x) => x.pos.amountToCollect);
  const pay = sum(list, (x) => x.pos.amountToPay);
  return (
    <ViewSwitch
      title="Finish settle-up"
      diagram={
        <StepFlowDiagram
          title="Finish settle-up"
          steps={[
            { label: 'Contribution to collect', amount: sum(list, (x) => x.pos.contributionReceivable), op: 'start', tone: 'out' },
            { label: 'Advance to get back', amount: sum(list, (x) => x.pos.advanceReceivable), op: 'add', tone: 'pending' },
            { label: 'Total to collect', amount: collect, op: 'total', tone: 'out' },
          ]}
          branch={[
            { label: 'Extra contribution paid', amount: sum(list, (x) => x.pos.contributionCredit), tone: 'credit', from: 0 },
            { label: 'Extra advance returned', amount: sum(list, (x) => x.pos.advanceReturnCredit), tone: 'credit', from: 0 },
            { label: 'Other amount', amount: sum(list, (x) => x.pos.otherCredit), tone: 'credit', from: 0 },
            { label: 'Total to refund', amount: pay, tone: 'credit', from: 0 },
          ]}
          caption={`Collect ${fmt.money(collect)} and refund ${fmt.money(pay)} are shown separately and never offset automatically.`}
        />
      }
      chart={<HBarChart rows={list.map((x) => ({ key: x.s.party.id, label: x.s.party.name, collect: x.pos.amountToCollect, pay: x.pos.amountToPay }))} parts={[{ key: 'collect', label: 'To collect', color: SERIES.out }, { key: 'pay', label: 'To pay back', color: SERIES.credit }]} onSelect={(r) => navigate('settlement/party', { id: r.key })} />}
      table={
        <Table head={<><Th mobile="wide">Party</Th><Th align="right">To collect</Th><Th align="right">To pay back</Th></>}>
          {list.map((x) => (
            <tr key={x.s.party.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('settlement/party', { id: x.s.party.id })}>
              <Td>{x.s.party.name}</Td>
              <Td align="right">{fmt.money(x.pos.amountToCollect)}</Td>
              <Td align="right">{fmt.money(x.pos.amountToPay)}</Td>
            </tr>
          ))}
        </Table>
      }
    />
  );
}

export { CATEGORY_LABELS };
