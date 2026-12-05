import { useEffect, useId, useMemo, useState } from 'react';
import { Pencil, Plus, Search, UserMinus, UserCheck, Users } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { PARTY_TYPES, GROUP_TYPES } from '../../finance/constants.js';
import { maxMoney, sum } from '../../finance/money.js';
import {
  ConfirmDialog,
  EmptyRow,
  EmptyState,
  ExportMenu,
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
  Pill,
  ReadOnlyField,
  StatusPill,
  Table,
  Td,
  Th,
  buttonPrimary,
  buttonSecondary,
  controlClass,
  errorRing,
  fieldError,
  useSubmit,
} from './kit.jsx';
import { PartyProfile } from './PartyProfile.jsx';

/* ------------------------------------------------------------------ */
/* All parties                                                         */
/* ------------------------------------------------------------------ */

export function PartiesList() {
  const { state, books, fmt, can, navigate, route } = useFinance();
  const [q, setQ] = useState(route.params.q || '');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [groupId, setGroupId] = useState('');
  const groups = new Map(state.groups.map((g) => [g.id, g]));
  const list = state.parties
    .filter((p) => (!q || `${p.name} ${p.code} ${p.mobile} ${p.city}`.toLowerCase().includes(q.toLowerCase())) && (!type || p.type === type) && (!status || p.status === status) && (!groupId || p.groupId === groupId))
    .sort((a, b) => a.code.localeCompare(b.code));
  const figures = (p) => {
    const s = books.parties.get(p.id);
    return { due: maxMoney(s.contribution.outstanding, 0), credit: s.totalCredit };
  };
  const tables = () => [
    {
      title: 'Parties',
      columns: [{ label: 'Code' }, { label: 'Name' }, { label: 'Type' }, { label: 'Group' }, { label: 'Mobile' }, { label: 'City' }, { label: 'We have to get', align: 'right' }, { label: 'We have to return', align: 'right' }, { label: 'Status' }],
      rows: list.map((p) => {
        const x = figures(p);
        return [p.code, p.name, p.type, groups.get(p.groupId)?.name || '', p.mobile, p.city, fmt.money(x.due), fmt.money(x.credit), p.status];
      }),
      totalRow: ['', `Total (${list.length})`, '', '', '', '', fmt.money(sum(list, (p) => figures(p).due)), fmt.money(sum(list, (p) => figures(p).credit)), ''],
    },
  ];
  return (
    <PageStack>
      <FilterPanel>
        <FormField label="Search" htmlFor="pl-q">
          <input id="pl-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, code, mobile, city" className={controlClass} />
        </FormField>
        <FormField label="Type" htmlFor="pl-type">
          <select id="pl-type" value={type} onChange={(e) => setType(e.target.value)} className={controlClass}>
            <option value="">All</option>
            {PARTY_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Group" htmlFor="pl-group">
          <select id="pl-group" value={groupId} onChange={(e) => setGroupId(e.target.value)} className={controlClass}>
            <option value="">All</option>
            {state.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Status" htmlFor="pl-status">
          <select id="pl-status" value={status} onChange={(e) => setStatus(e.target.value)} className={controlClass}>
            <option value="">All</option>
            <option>Active</option>
            <option>Inactive</option>
          </select>
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader
          title="All parties"
          description="Balances are calculated from recorded entries and cannot be typed in."
          actions={
            <>
              <ExportMenu title="Parties" getTables={tables} />
              {can('addParty') && (
                <button type="button" className={buttonPrimary} onClick={() => navigate('parties/add')}>
                  <Plus className="h-4 w-4" /> Add party
                </button>
              )}
            </>
          }
        />
        <div className="border-b border-[#EEF0F2] p-3 sm:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, mobile" aria-label="Search parties" className={`${controlClass} !rounded-full !pl-10`} />
          </div>
          <p className="mt-2 px-1 text-[11.5px] text-[#6B7280]">{list.length} of {state.parties.length} parties</p>
        </div>
        <ul className="divide-y divide-[#EEF0F2] sm:hidden">
          {list.length === 0 && <li className="px-5 py-12 text-center text-[14px] text-[#4B5563]">{state.parties.length ? 'No parties match.' : 'No parties yet. Add your first party.'}</li>}
          {list.map((p) => {
            const x = figures(p);
            const initials = p.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
            return (
              <li key={p.id}>
                <button type="button" onClick={() => navigate('parties/details', { id: p.id })} className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-[#F3F4F6]">
                  <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E7F0EC] text-[13px] font-bold text-[#0F3D2E]">{initials}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-semibold text-[#111827]">{p.name}</span>
                    <span className="block truncate text-[12px] text-[#6B7280]">
                      {p.code} · {p.type}
                      {groups.get(p.groupId) ? ` · ${groups.get(p.groupId).name}` : ''}
                      {p.status !== 'Active' ? ` · ${p.status}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    {x.due > 0 && (
                      <>
                        <span className="block text-[14px] font-bold tabular-nums text-[#B91C1C]">{fmt.money(x.due)}</span>
                        <span className="block text-[10.5px] text-[#6B7280]">to get</span>
                      </>
                    )}
                    {x.credit > 0 && (
                      <>
                        <span className="block text-[14px] font-bold tabular-nums text-[#6D28D9]">{fmt.money(x.credit)}</span>
                        <span className="block text-[10.5px] text-[#6B7280]">to return</span>
                      </>
                    )}
                    {!x.due && !x.credit && <span className="text-[12px] text-[#6B7280]">Settled</span>}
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
              <Th mobile="wide">Party</Th>
              <Th>Type</Th>
              <Th>Group</Th>
              <Th align="right">We have to get</Th>
              <Th align="right">We have to return</Th>
              <Th>Status</Th>
            </>
          }
        >
          {list.length === 0 ? (
            <EmptyRow colSpan={6}>{state.parties.length ? 'No parties match these filters.' : 'No parties yet. Add your first party.'}</EmptyRow>
          ) : (
            list.map((p) => {
              const x = figures(p);
              return (
                <tr key={p.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => navigate('parties/details', { id: p.id })}>
                  <Td>
                    <div className="font-semibold text-[#111827]">{p.name}</div>
                    <div className="font-mono text-[12px] text-[#6B7280]">
                      {p.code}
                      {p.legacyReview && <span className="ml-2 font-sans text-[#C2410C]">legacy balance to review</span>}
                    </div>
                  </Td>
                  <Td>{p.type}</Td>
                  <Td>{groups.get(p.groupId)?.name || '—'}</Td>
                  <Td align="right">{x.due ? <Money value={x.due} tone="out" /> : '—'}</Td>
                  <Td align="right">{x.credit ? <Money value={x.credit} tone="credit" /> : '—'}</Td>
                  <Td>
                    <StatusPill status={p.status} />
                  </Td>
                </tr>
              );
            })
          )}
        </Table>
        </div>
      </Panel>
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Add / edit party                                                    */
/* ------------------------------------------------------------------ */

function nextCode(parties) {
  let max = 0;
  for (const p of parties) {
    const m = /^PTY-(\d+)$/.exec(p.code);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `PTY-${String(max + 1).padStart(4, '0')}`;
}

const EMPTY_PARTY = {
  code: '', name: '', type: 'Individual', contactPerson: '', mobile: '', alternateMobile: '', email: '', pan: '', gstin: '',
  addressLine1: '', addressLine2: '', city: '', district: '', state: '', pinCode: '', country: 'India', groupId: '', description: '', status: 'Active',
  openingContributionDue: '', openingAdvanceReceivable: '', openingContributionCredit: '', openingAdvanceReturnCredit: '', otherApprovedPayable: '',
  effectiveDate: '', openingNotes: '', advanceLimit: '', openingChangeReason: '',
};

export function PartyForm({ partyId }) {
  const { state, books, fmt, run, navigate, isAdmin, can } = useFinance();
  const existing = partyId ? state.parties.find((p) => p.id === partyId) : null;
  const uid = useId();
  const [form, setForm] = useState(() => (existing ? { ...EMPTY_PARTY, ...existing, type: PARTY_TYPES.includes(existing.type) ? existing.type : existing.type === 'Group' ? 'Business' : 'Individual', groupId: existing.groupId || '', advanceLimit: existing.advanceLimit ?? '', openingChangeReason: '' } : { ...EMPTY_PARTY, code: nextCode(state.parties), effectiveDate: new Date().toISOString().slice(0, 10) }));
  const [errors, setErrors] = useState([]);
  const { busy, submit } = useSubmit();
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const s = existing ? books.parties.get(existing.id) : null;
  const permitted = existing ? can('editParty') : can('addParty');
  const canOpening = !existing || isAdmin;

  useEffect(() => setErrors([]), [partyId]);

  if (!permitted) return <Notice tone="warning" title="You cannot edit parties">Ask the Admin for the “{existing ? 'Edit party' : 'Add party'}” permission.</Notice>;
  if (partyId && !existing) return <EmptyState title="That party no longer exists" />;

  const save = () =>
    submit(async () => {
      const input = { ...form, id: existing?.id };
      if (existing && !canOpening) {
        for (const k of ['openingContributionDue', 'openingAdvanceReceivable', 'openingContributionCredit', 'openingAdvanceReturnCredit', 'otherApprovedPayable']) input[k] = existing[k];
      }
      const result = run(svc.saveParty, input);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      navigate('parties/details', { id: result.record.id, saved: existing ? 'updated' : 'created' });
    });

  const text = (field, label, opts = {}) => (
    <FormField label={label} htmlFor={`${uid}-${field}`} required={opts.required} error={fieldError(errors, field)} hint={opts.hint}>
      <input id={`${uid}-${field}`} type={opts.type || 'text'} inputMode={opts.inputMode} value={form[field] ?? ''} onChange={(e) => set({ [field]: opts.upper ? e.target.value.toUpperCase() : e.target.value })} maxLength={opts.max || 120} disabled={opts.disabled} className={controlClass + errorRing(fieldError(errors, field))} />
    </FormField>
  );
  const money = (field, label, hint) => text(field, label, { inputMode: 'decimal', hint, disabled: !canOpening });

  return (
    <PageStack>
      <FormErrors errors={errors} />
      <Panel>
        <PanelHeader title={existing ? `Edit ${existing.name}` : 'Add party'} description="Fields marked * are required. The party code must be unique." />
        <PanelBody className="space-y-8">
          <section className="space-y-4">
            <h3 className="font-display text-[14px] font-semibold text-[#111827]">Identity and contact</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ReadOnlyField label="Party ID" value={existing ? existing.id : 'Assigned when saved'} />
              {text('code', 'Party code', { required: true, upper: true, max: 20 })}
              {text('name', 'Party name', { required: true })}
              <FormField label="Party type" htmlFor={`${uid}-type`}>
                <select id={`${uid}-type`} value={form.type} onChange={(e) => set({ type: e.target.value })} className={controlClass}>
                  {PARTY_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </FormField>
              {text('contactPerson', 'Contact person')}
              {text('mobile', 'Mobile', { type: 'tel', inputMode: 'tel', max: 15 })}
              {text('alternateMobile', 'Alternate mobile', { type: 'tel', inputMode: 'tel', max: 15 })}
              {text('email', 'Email', { type: 'email' })}
              {text('pan', 'PAN', { upper: true, max: 10 })}
              {text('gstin', 'GSTIN', { upper: true, max: 15 })}
            </div>
          </section>
          <section className="space-y-4">
            <h3 className="font-display text-[14px] font-semibold text-[#111827]">Address</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {text('addressLine1', 'Address line 1')}
              {text('addressLine2', 'Address line 2')}
              {text('city', 'City')}
              {text('district', 'District')}
              {text('state', 'State')}
              {text('pinCode', 'PIN', { inputMode: 'numeric', max: 6 })}
              <ReadOnlyField label="Country" value="India" />
            </div>
          </section>
          <section className="space-y-4">
            <h3 className="font-display text-[14px] font-semibold text-[#111827]">Grouping and status</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="Party group" htmlFor={`${uid}-group`} error={fieldError(errors, 'groupId')} hint="A reporting group never creates a liability.">
                <select id={`${uid}-group`} value={form.groupId} onChange={(e) => set({ groupId: e.target.value })} className={controlClass}>
                  <option value="">No group</option>
                  {state.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.type === 'financial' ? 'financial' : 'reporting'})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Status" htmlFor={`${uid}-status`}>
                <select id={`${uid}-status`} value={form.status} onChange={(e) => set({ status: e.target.value })} className={controlClass} disabled={existing && !can('deactivateParty')}>
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </FormField>
              <FormField label="Description" htmlFor={`${uid}-desc`} className="sm:col-span-2 lg:col-span-1">
                <input id={`${uid}-desc`} value={form.description} onChange={(e) => set({ description: e.target.value })} className={controlClass} maxLength={200} />
              </FormField>
            </div>
          </section>
          <section className="space-y-4">
            <div>
              <h3 className="font-display text-[14px] font-semibold text-[#111827]">Opening balances</h3>
              <p className="mt-1 text-[12px] text-[#6B7280]">Each account has its own opening figure. They are never netted against each other.{!canOpening && ' Only the Admin can change opening balances.'}</p>
            </div>
            {existing?.legacyReview && (
              <Notice tone="warning" title="Legacy balance pending review">
                The old app held {fmt.money(existing.legacyReview.amount)} {existing.legacyReview.nature} for this party. It was not counted as a contribution. Enter the right opening figures below, then it will no longer show as pending.
              </Notice>
            )}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {money('openingContributionDue', 'We have to get (₹, at start)', 'Old balance this party still owes us.')}
              {money('openingContributionCredit', 'We have to return (₹, at start)', 'Money we already owe this party, e.g. an excess they paid.')}
              {text('effectiveDate', 'Effective date', { type: 'date', disabled: !canOpening })}
              <FormField label="Notes about starting balances" htmlFor={`${uid}-on`} className="sm:col-span-2">
                <input id={`${uid}-on`} value={form.openingNotes} onChange={(e) => set({ openingNotes: e.target.value })} className={controlClass} disabled={!canOpening} />
              </FormField>
              {existing && canOpening && text('openingChangeReason', 'Reason for changing starting balances', { hint: 'Required if this party already has transactions.' })}
            </div>
          </section>
          {s && (
            <section className="space-y-4">
              <h3 className="font-display text-[14px] font-semibold text-[#111827]">Calculated balances (read only)</h3>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <ReadOnlyField label="Still to come" value={fmt.money(maxMoney(s.contribution.outstanding, 0))} />
                <ReadOnlyField label="We have to return" value={fmt.money(s.totalCredit)} />
              </div>
            </section>
          )}
          {existing && (
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <ReadOnlyField label="Created by" value={existing.createdBy} />
              <ReadOnlyField label="Created at" value={fmt.dateTime(existing.createdAt)} />
              <ReadOnlyField label="Updated by" value={existing.updatedBy} />
              <ReadOnlyField label="Updated at" value={fmt.dateTime(existing.updatedAt)} />
            </section>
          )}
          <div className="flex flex-wrap gap-2.5 border-t border-[#E5E7EB] pt-5">
            <button type="button" className={buttonPrimary} disabled={busy} onClick={save}>
              {busy ? 'Saving…' : existing ? 'Save changes' : 'Create party'}
            </button>
            <button type="button" className={buttonSecondary} onClick={() => (existing ? navigate('parties/details', { id: existing.id }) : navigate('parties/all'))}>
              Cancel
            </button>
          </div>
        </PanelBody>
      </Panel>
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Party details                                                       */
/* ------------------------------------------------------------------ */

export function PartyDetails() {
  const { state, route, navigate, can, run, isAdmin } = useFinance();
  const id = route.params.id;
  const party = state.parties.find((p) => p.id === id);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');
  if (!id || !party) {
    return (
      <PageStack>
        <PartyPicker label="Open a party" onPick={(pid) => navigate('parties/details', { id: pid })} />
        <EmptyState title="Choose a party">Pick a party above to see its profile, accounts, diagrams and settle-up position.</EmptyState>
      </PageStack>
    );
  }
  return (
    <PageStack>
      {route.params.saved && <Notice tone="success" title={`${party.name} ${route.params.saved}`} />}
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PartyPicker label="Switch party" value={id} onPick={(pid) => navigate('parties/details', { id: pid })} compact />
        <div className="flex flex-wrap gap-2">
          {can('editParty') && (
            <button type="button" className={buttonSecondary} onClick={() => navigate('parties/edit', { id })}>
              <Pencil className="h-4 w-4" /> Edit
            </button>
          )}
          {can('deactivateParty') && (
            <button type="button" className={buttonSecondary} onClick={() => setConfirm(true)}>
              {party.status === 'Active' ? <UserMinus className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
              {party.status === 'Active' ? 'Deactivate' : 'Reactivate'}
            </button>
          )}
        </div>
      </div>
      <PartyProfile key={`${id}-${route.params.tab || ''}`} partyId={id} initialTab={route.params.tab || 'statement'} />
      {confirm && (
        <ConfirmDialog
          title={party.status === 'Active' ? `Deactivate ${party.name}?` : `Reactivate ${party.name}?`}
          message={party.status === 'Active' ? 'An inactive party keeps all its history and balances but cannot be used in new entries. Nothing is deleted.' : 'The party can be used in new entries again.'}
          confirmLabel={party.status === 'Active' ? 'Deactivate' : 'Reactivate'}
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            const r = run((s, input, actor) => svc.setPartyStatus(s, input.id, input.status, actor), { id, status: party.status === 'Active' ? 'Inactive' : 'Active' });
            setConfirm(false);
            if (r.ok) setMsg(`${party.name} is now ${r.record.status}.`);
          }}
        />
      )}
      {!isAdmin && null}
    </PageStack>
  );
}

export function PartyPicker({ label, value, onPick, compact = false }) {
  const { state } = useFinance();
  const uid = useId();
  return (
    <div className={compact ? 'w-full max-w-sm' : 'max-w-md'}>
      <label htmlFor={uid} className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
        {label}
      </label>
      <select id={uid} value={value || ''} onChange={(e) => e.target.value && onPick(e.target.value)} className={controlClass}>
        <option value="">Choose a party</option>
        {[...state.parties].sort((a, b) => a.name.localeCompare(b.name)).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.code})
          </option>
        ))}
      </select>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Groups                                                              */
/* ------------------------------------------------------------------ */

export function GroupsPage() {
  const { state, books, fmt, run, can, navigate } = useFinance();
  const hasPool = books.totals.groupPoolTotal > 0;
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const uid = useId();
  const startNew = () => setEditing({ name: '', type: 'reporting', openingDue: '', notes: '', memberIds: [] });
  const startEdit = (g) => setEditing({ ...g, openingDue: g.openingDue || '', memberIds: state.parties.filter((p) => p.groupId === g.id).map((p) => p.id) });
  const save = () => {
    const result = run(svc.saveGroup, editing);
    if (!result.ok) return setErrors(result.errors);
    setErrors([]);
    setMsg(`${result.record.name} saved.`);
    setEditing(null);
  };
  const moving = editing ? editing.memberIds.filter((id) => {
    const p = state.parties.find((x) => x.id === id);
    return p.groupId && p.groupId !== editing.id;
  }) : [];
  return (
    <PageStack>
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Notice tone="info" title="Two kinds of group">
        A <b>reporting group</b> only lets you view parties together; it never creates any obligation. A <b>financial contribution group</b> can have a shared contribution due and receive cash as a group; the amount is divided between the members when the cash is entered.
      </Notice>
      {editing && (
        <Panel>
          <PanelHeader title={editing.id ? `Edit ${editing.name}` : 'New party group'} />
          <PanelBody className="space-y-5">
            <FormErrors errors={errors} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="Group name" htmlFor={`${uid}-n`} required error={fieldError(errors, 'name')}>
                <input id={`${uid}-n`} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={controlClass + errorRing(fieldError(errors, 'name'))} />
              </FormField>
              <FormField label="Group type" htmlFor={`${uid}-t`}>
                <select id={`${uid}-t`} value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })} className={controlClass}>
                  {GROUP_TYPES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </FormField>
              {editing.type === 'financial' && (
                <FormField label="Old group balance (₹)" htmlFor={`${uid}-o`} error={fieldError(errors, 'openingDue')} hint="A due owed by the group as a whole, on top of members' own dues.">
                  <input id={`${uid}-o`} inputMode="decimal" value={editing.openingDue} onChange={(e) => setEditing({ ...editing, openingDue: e.target.value })} className={controlClass} />
                </FormField>
              )}
              <FormField label="Notes" htmlFor={`${uid}-no`} className="sm:col-span-3">
                <input id={`${uid}-no`} value={editing.notes} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className={controlClass} />
              </FormField>
            </div>
            <div>
              <div className="mb-1.5 text-[12px] font-medium text-[#4B5563]">Members</div>
              <MultiPartyPicker parties={state.parties.filter((p) => p.status !== 'Inactive' || editing.memberIds.includes(p.id))} value={editing.memberIds} onChange={(memberIds) => setEditing({ ...editing, memberIds })} />
              {moving.length > 0 && <p className="mt-2 text-[12px] text-[#C2410C]">{moving.length} selected part{moving.length === 1 ? 'y is' : 'ies are'} in another group and will move to this one. A party belongs to one group at a time.</p>}
            </div>
            <div className="flex gap-2.5">
              <button type="button" className={buttonPrimary} onClick={save}>
                Save group
              </button>
              <button type="button" className={buttonSecondary} onClick={() => { setEditing(null); setErrors([]); }}>
                Cancel
              </button>
            </div>
          </PanelBody>
        </Panel>
      )}
      <Panel>
        <PanelHeader
          title="Party groups"
          actions={
            can('editParty') && (
              <button type="button" className={buttonPrimary} onClick={startNew}>
                <Plus className="h-4 w-4" /> New group
              </button>
            )
          }
        />
        <Table
          head={
            <>
              <Th>Group</Th>
              <Th>Type</Th>
              <Th align="right">Members</Th>
              <Th align="right">Members' due</Th>
              {hasPool && <Th align="right">Older receipts not yet split</Th>}
              <Th align="right">Group outstanding</Th>
              <Th />
            </>
          }
        >
          {state.groups.length === 0 ? (
            <EmptyRow colSpan={hasPool ? 7 : 6}>No groups yet.</EmptyRow>
          ) : (
            state.groups.map((g) => {
              const gs = books.groups.get(g.id);
              return (
                <tr key={g.id} className="hover:bg-[#F9FAFB]">
                  <Td>
                    <div className="font-semibold text-[#111827]">{g.name}</div>
                    {g.notes && <div className="text-[12px] text-[#6B7280]">{g.notes}</div>}
                  </Td>
                  <Td>{g.type === 'financial' ? <Pill tone="blue">Financial</Pill> : <Pill>Reporting</Pill>}</Td>
                  <Td align="right">{gs.memberIds.length}</Td>
                  <Td align="right">{fmt.money(gs.memberOutstanding)}</Td>
                  {hasPool && <Td align="right">{gs.unallocatedPool ? <Money value={gs.unallocatedPool} tone="pending" /> : '—'}</Td>}
                  <Td align="right">{g.type === 'financial' ? <Money value={gs.outstanding} tone="out" strong /> : <span className="text-[12px] text-[#6B7280]">no group liability</span>}</Td>
                  <Td align="right">
                    <div className="flex justify-end gap-2">
                      <button type="button" className="text-[12px] font-semibold text-[#0F3D2E]" onClick={() => navigate('visual/custom', { group: g.id })}>
                        <Users className="mr-1 inline h-3.5 w-3.5" />
                        Visualize
                      </button>
                      {can('editParty') && (
                        <button type="button" className="text-[12px] font-semibold text-[#374151]" onClick={() => startEdit(g)}>
                          Edit
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })
          )}
        </Table>
      </Panel>
    </PageStack>
  );
}

export function usePartyOptions() {
  const { state } = useFinance();
  return useMemo(() => [...state.parties].sort((a, b) => a.name.localeCompare(b.name)), [state.parties]);
}
