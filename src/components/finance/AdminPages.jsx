/**
 * Administration: users and permissions, company / voucher / category
 * settings, import and export, backup and restore, audit history and data
 * management (migration, legacy review, sample data, reset).
 *
 * Development-stage note: users, permissions and books live in this
 * browser's localStorage. Permission checks here are a UI/workflow
 * prototype, not security; real enforcement needs a backend.
 */
import { useMemo, useRef, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import * as svc from '../../finance/service.js';
import { calculateSettlement } from '../../finance/engine.js';
import { ACCESS_MODES, ADMIN_ONLY, PERMISSIONS, ROLES, ROLE_SUGGESTIONS, VIEW_ONLY } from '../../finance/permissions.js';
import { DEFAULT_PREFIXES } from '../../finance/constants.js';
import { DATE_FORMATS, DECIMAL_OPTIONS, FINANCIAL_YEAR_STARTS } from '../../utils/settingsStorage.js';
import { readSpreadsheetFile } from '../../utils/importExcel.js';
import { buildMultiSheetXlsx, downloadBytes } from '../../utils/exportExcel.js';
import { IMPORT_TARGETS as ALL_IMPORT_TARGETS, applyImport, autoMap, templateHeaders, validateImport } from '../../finance/importer.js';
import { backupFileName, buildBackup, downloadJson, loadSafetySnapshot, readBackup, saveSafetySnapshot } from '../../finance/backup.js';
import { applyMigration, markMigrationDone, migrationRecord, previewMigration, VOUCHER_MAPPING } from '../../finance/migration.js';
import { buildCustomerDemoState } from '../../finance/sample.js';
import { saveOwnerEmail } from '../../finance/permissions.js';
import { CATEGORY_LABELS, VISIBLE_CATEGORY_LABELS, CREDIT_LABELS, todayIso } from '../../finance/format.js';
import { maxMoney, sub, sum } from '../../finance/money.js';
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
  Notice,
  PageStack,
  Panel,
  PanelBody,
  PanelHeader,
  Money,
  PartySelect,
  Pill,
  ReadOnlyField,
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

// The company does not give advances, so advance permissions and advance imports are not offered.
const SHOWN_PERMISSIONS = PERMISSIONS.filter((p) => !['giveAdvance', 'recordAdvanceReturn', 'submitCashAdjustment'].includes(p.id)).map((p) => (p.id === 'cashVerification' ? { ...p, label: 'Close the day' } : p));
const IMPORT_TARGETS = ALL_IMPORT_TARGETS.filter((t) => !['advances', 'returns'].includes(t.id)).map((t) => ({
  ...t,
  fields: t.fields.filter((f) => !/Advance/.test(f.key)),
}));

/* ------------------------------------------------------------------ */
/* Users                                                               */
/* ------------------------------------------------------------------ */

const blankUser = (actor) => ({
  id: '',
  name: '',
  email: '',
  mobile: '',
  role: 'Read Only',
  accessMode: 'View Only',
  permissions: [...VIEW_ONLY],
  status: 'Active',
  accessStart: todayIso(),
  accessExpiry: '',
  description: '',
  addedBy: actor.name,
  createdAt: '',
});

export function UsersPage() {
  const { users, saveUsers, requests, saveRequests, logEvent, actor, fmt, ownerEmail } = useFinance();
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const open = (u) => {
    setErrors([]);
    setEditing(u ? { ...u, permissions: [...(u.permissions || VIEW_ONLY)] } : blankUser(actor));
  };
  const save = () => {
    const u = editing;
    const errs = [];
    if (!u.name.trim()) errs.push({ field: 'name', message: 'Enter the full name.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email.trim())) errs.push({ field: 'email', message: 'Enter a valid email.' });
    const email = u.email.trim().toLowerCase();
    if (!u.id && !requests.some((r) => (r.email || '').toLowerCase() === email)) errs.push({ field: 'email', message: 'People cannot be added directly. They must register first, then you accept their request.' });
    if (users.some((x) => x.email.toLowerCase() === email && x.id !== u.id)) errs.push({ field: 'email', message: 'This email already has access.' });
    if (email === ownerEmail) errs.push({ field: 'email', message: 'This is the Admin owner’s email.' });
    if (u.accessExpiry && u.accessStart && u.accessExpiry < u.accessStart) errs.push({ field: 'accessExpiry', message: 'Expiry must be after the start date.' });
    if (errs.length) return setErrors(errs);
    const now = new Date().toISOString();
    const record = { ...u, email, name: u.name.trim(), id: u.id || `usr_${Date.now().toString(36)}`, createdAt: u.createdAt || now, updatedAt: now, permissions: u.role === 'Admin' ? [] : u.permissions };
    const previous = users.find((x) => x.id === record.id);
    const next = previous ? users.map((x) => (x.id === record.id ? record : x)) : [...users, record];
    if (!saveUsers(next)) return setErrors([{ field: null, message: 'The browser refused to save the user list. Nothing changed.' }]);
    saveRequests(requests.filter((r) => (r.email || '').toLowerCase() !== email));
    logEvent({ module: 'Users', action: previous ? 'User updated' : 'User granted access', recordId: email, previous: previous ? { role: previous.role, status: previous.status, permissions: previous.permissions } : null, next: { role: record.role, status: record.status, permissions: record.permissions }, description: `${previous ? 'Updated' : 'Granted access to'} ${record.name} (${email}) as ${record.role}.` });
    setEditing(null);
    setMsg(`${record.name} saved.`);
  };
  return (
    <PageStack>
      <Notice tone="warning" title="Development-stage access control">
        Users and permissions are stored in this browser only and checked in the page, not on a server. They organise the workflow but are not security. A production backend must enforce them.
      </Notice>
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
          <PanelHeader title="Access requests" description="People who registered and are waiting. Accept a request, then choose what that person can see and do." />
          <Table head={<><Th>Name</Th><Th>Email</Th><Th>Requested</Th><Th /></>}>
            {requests.length === 0 && <EmptyRow colSpan={4}>No requests waiting. New people appear here after they register.</EmptyRow>}
            {requests.map((r) => (
              <tr key={r.email}>
                <Td>{r.name || r.fullName || '—'}</Td>
                <Td>{r.email}</Td>
                <Td>{r.requestedAt ? fmt.dateTime(r.requestedAt) : '—'}</Td>
                <Td align="right">
                  <div className="flex justify-end gap-3 text-[12px] font-semibold">
                    <button type="button" className="text-[#6B7280]" onClick={() => { saveRequests(requests.filter((x) => x.email !== r.email)); logEvent({ module: 'Users', action: 'Access request declined', recordId: r.email, description: `Declined the access request from ${r.email}.` }); }}>
                      Decline
                    </button>
                    <button type="button" className="text-[#0F3D2E]" onClick={() => setEditing({ ...blankUser(actor), name: r.name || r.fullName || (r.email.split('@')[0] || r.email).replace(/[._-]+/g, ' '), email: r.email, mobile: r.mobile || r.phone || '' })}>
                      Accept
                    </button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
      </Panel>
      <Panel>
        <PanelHeader title="Users" description={`Admin owner: ${ownerEmail || 'not set'}`} />
        <Table head={<><Th>Name</Th><Th>Email</Th><Th>Role</Th><Th>Access</Th><Th>Valid</Th><Th>Status</Th><Th /></>}>
          {users.length === 0 ? (
            <EmptyRow colSpan={7}>No other users yet. Accept a request above to give someone access.</EmptyRow>
          ) : (
            users.map((u) => (
              <tr key={u.id}>
                <Td className="font-medium">{u.name}</Td>
                <Td>{u.email}</Td>
                <Td>{u.role}</Td>
                <Td>{u.role === 'Admin' ? 'Everything' : `${(u.permissions || []).length} permissions`}</Td>
                <Td className="text-[12px]">{u.accessStart ? fmt.date(u.accessStart) : '—'} – {u.accessExpiry ? fmt.date(u.accessExpiry) : 'no expiry'}</Td>
                <Td>
                  <StatusPill status={u.status} />
                </Td>
                <Td align="right">
                  <button type="button" className="text-[12px] font-semibold text-[#0F3D2E] hover:underline" onClick={() => open(u)}>
                    Edit
                  </button>
                </Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
      {editing && <UserDialog user={editing} setUser={setEditing} errors={errors} onSave={save} onClose={() => setEditing(null)} />}
    </PageStack>
  );
}

function UserDialog({ user: u, setUser, errors, onSave, onClose }) {
  const { fmt } = useFinance();
  const set = (patch) => setUser({ ...u, ...patch });
  const groups = useMemo(() => [...new Set(SHOWN_PERMISSIONS.map((p) => p.group))], []);
  const toggle = (id) => set({ accessMode: 'Custom', permissions: u.permissions.includes(id) ? u.permissions.filter((x) => x !== id) : [...u.permissions, id] });
  return (
    <Dialog
      wide
      title={u.id ? `Edit ${u.name}` : `Accept request: ${u.name || u.email}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={buttonPrimary} onClick={onSave}>
            {u.id ? 'Save user' : 'Accept and save'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <FormErrors errors={errors} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <ReadOnlyField label="User ID" value={u.id || 'Assigned when saved'} />
          <ReadOnlyField label="Full name" value={u.name || '—'} />
          <ReadOnlyField label="Email" value={u.email} />
          <ReadOnlyField label="Mobile" value={u.mobile || '—'} />
          <FormField label="Assigned role" htmlFor="u-role" required>
            <select id="u-role" value={u.role} onChange={(e) => set({ role: e.target.value })} className={controlClass}>
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Access mode" htmlFor="u-mode" required>
            <select
              id="u-mode"
              value={u.accessMode}
              onChange={(e) => {
                const mode = e.target.value;
                if (mode === 'View Only') set({ accessMode: mode, permissions: [...VIEW_ONLY] });
                else if (mode === 'Edit') set({ accessMode: mode, permissions: [...ROLE_SUGGESTIONS[u.role === 'Admin' ? 'Accountant' : u.role === 'Read Only' ? 'Entry User' : u.role]] });
                else set({ accessMode: mode });
              }}
              className={controlClass}
            >
              {ACCESS_MODES.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Account status" htmlFor="u-status">
            <select id="u-status" value={u.status} onChange={(e) => set({ status: e.target.value })} className={controlClass}>
              <option>Active</option>
              <option>Inactive</option>
            </select>
          </FormField>
          <FormField label="Access start date" htmlFor="u-start">
            <input id="u-start" type="date" value={u.accessStart} onChange={(e) => set({ accessStart: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="Access expiry date (optional)" htmlFor="u-exp">
            <input id="u-exp" type="date" value={u.accessExpiry} onChange={(e) => set({ accessExpiry: e.target.value })} className={controlClass} />
          </FormField>
          <FormField label="Description" htmlFor="u-desc" className="sm:col-span-3">
            <input id="u-desc" value={u.description} onChange={(e) => set({ description: e.target.value })} className={controlClass} />
          </FormField>
          <ReadOnlyField label="Added by" value={u.addedBy} />
          <ReadOnlyField label="Created date" value={u.createdAt ? fmt.dateTime(u.createdAt) : 'Now'} />
        </div>
        {u.role === 'Admin' ? (
          <Notice tone="warning" title="Admin role gives every permission">Including users, settings, restore, reset, approvals and cancelling entries. Only grant it to someone who should run the books.</Notice>
        ) : (
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-[#111827]">Module permissions ({u.permissions.length})</p>
              <div className="flex gap-3 text-[12px] font-semibold">
                <button type="button" className="text-[#6B7280]" onClick={() => set({ accessMode: 'View Only', permissions: [...VIEW_ONLY] })}>
                  Reset to view only
                </button>
                <button type="button" className="text-[#0F3D2E]" onClick={() => set({ accessMode: 'Custom', permissions: [...new Set([...u.permissions, ...(ROLE_SUGGESTIONS[u.role] || [])])] })}>
                  Add {u.role} suggestions
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groups.map((g) => (
                <fieldset key={g} className="rounded-xl border border-[#E5E7EB] p-3">
                  <legend className="px-1 text-[12px] font-semibold text-[#4B5563]">{g}</legend>
                  {SHOWN_PERMISSIONS.filter((p) => p.group === g).map((p) => {
                    const adminOnly = ADMIN_ONLY.includes(p.id);
                    return (
                      <label key={p.id} className={`flex items-center gap-2 py-0.5 text-[13px] ${adminOnly ? 'text-[#9CA3AF]' : 'text-[#374151]'}`}>
                        <input type="checkbox" disabled={adminOnly} checked={!adminOnly && u.permissions.includes(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[#0F3D2E]" />
                        {p.label}
                        {adminOnly && <span className="text-[11px]">(Admin only)</span>}
                      </label>
                    );
                  })}
                </fieldset>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export function CompanySettingsPage() {
  const { settings, saveSettings, fmt } = useFinance();
  const [form, setForm] = useState(settings);
  const [msg, setMsg] = useState('');
  const [errors, setErrors] = useState([]);
  const set = (p) => setForm((x) => ({ ...x, ...p }));
  const save = () => {
    const errs = [];
    if (!form.businessName.trim()) errs.push({ field: 'businessName', message: 'Enter the company name.' });
    if (form.pan && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(form.pan)) errs.push({ field: 'pan', message: 'PAN should look like ABCDE1234F.' });
    if (form.gstin && !/^[0-9A-Za-z]{15}$/.test(form.gstin)) errs.push({ field: 'gstin', message: 'GSTIN has 15 letters and digits.' });
    if (form.pin && !/^[0-9]{6}$/.test(form.pin)) errs.push({ field: 'pin', message: 'PIN code has 6 digits.' });
    if (errs.length) return setErrors(errs);
    setErrors([]);
    saveSettings({ ...form, pan: form.pan.toUpperCase(), gstin: form.gstin.toUpperCase() });
    setMsg('Company settings saved. Reports and exports now use them.');
  };
  const onLogo = (file) => {
    if (!file) return;
    if (file.size > 200 * 1024) return setErrors([{ field: 'logo', message: 'Choose an image under 200 KB.' }]);
    const reader = new FileReader();
    reader.onload = () => set({ logo: reader.result });
    reader.readAsDataURL(file);
  };
  const preview = makePreview(form, fmt);
  const text = (key, label, extra = {}) => (
    <FormField label={label} htmlFor={`cs-${key}`} {...extra}>
      <input id={`cs-${key}`} value={form[key] || ''} onChange={(e) => set({ [key]: e.target.value })} className={controlClass} />
    </FormField>
  );
  return (
    <Panel>
      <PanelHeader title="Company settings" description="Shown on every report, export and printout. Date and amount formats apply across the app." />
      <PanelBody className="space-y-5">
        <FormErrors errors={errors} />
        {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {text('businessName', 'Company name', { required: true })}
          {text('gstin', 'GSTIN')}
          {text('pan', 'PAN')}
          {text('phone', 'Phone')}
          {text('email', 'Email')}
          {text('address', 'Address')}
          {text('city', 'City')}
          {text('state', 'State')}
          {text('pin', 'PIN')}
          <FormField label="Financial year starts" htmlFor="cs-fy">
            <select id="cs-fy" value={form.financialYearStart} onChange={(e) => set({ financialYearStart: e.target.value })} className={controlClass}>
              {FINANCIAL_YEAR_STARTS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Date format" htmlFor="cs-df">
            <select id="cs-df" value={form.dateFormat} onChange={(e) => set({ dateFormat: e.target.value })} className={controlClass}>
              {DATE_FORMATS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Decimal places" htmlFor="cs-dec">
            <select id="cs-dec" value={form.decimals} onChange={(e) => set({ decimals: e.target.value })} className={controlClass}>
              {DECIMAL_OPTIONS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Logo" htmlFor="cs-logo" hint="PNG or JPG under 200 KB">
            <input id="cs-logo" type="file" accept="image/png,image/jpeg" onChange={(e) => onLogo(e.target.files?.[0])} className="text-[13px]" />
          </FormField>
          {form.logo && (
            <div className="flex items-center gap-3">
              <img src={form.logo} alt="Company logo" className="h-12 w-12 rounded-lg border border-[#E5E7EB] object-contain" />
              <button type="button" className="text-[12px] font-semibold text-[#B91C1C]" onClick={() => set({ logo: '' })}>
                Remove
              </button>
            </div>
          )}
        </div>
        <p className="text-[12px] text-[#4B5563]">Preview: {preview}</p>
        <div className="flex justify-end">
          <button type="button" className={buttonPrimary} onClick={save}>
            Save settings
          </button>
        </div>
      </PanelBody>
    </Panel>
  );
}

function makePreview(form) {
  const n = new Intl.NumberFormat('en-IN', { minimumFractionDigits: form.decimals === '0' ? 0 : 2, maximumFractionDigits: form.decimals === '0' ? 0 : 2 }).format(123456.5);
  const d = form.dateFormat === 'YYYY-MM-DD' ? '2026-04-01' : form.dateFormat === 'DD-MMM-YYYY' ? '01-Apr-2026' : '01/04/2026';
  return `${d} · ₹${n}`;
}

export function VoucherSettingsPage() {
  const { state, books, fmt, run, isAdmin } = useFinance();
  const [prefixes, setPrefixes] = useState(state.config.prefixes);
  const [opening, setOpening] = useState({ amount: String(state.config.openingCash ?? 0), date: state.config.openingCashDate || todayIso(), reason: '' });
  const [errors, setErrors] = useState([]);
  const [msg, setMsg] = useState('');
  const labels = { cashReceived: 'Cash received', cashPaid: 'Cash paid', contributionDue: 'New amount', adjustment: 'Adjustment', reversal: 'Reversal', settlement: 'Settlement' };
  const hasCash = books.cashBook.length > 0;
  return (
    <PageStack>
      <FormErrors errors={errors} />
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
        <PanelHeader title="Entry numbering" description="Prefixes for new entries. Existing entry numbers never change." />
        <PanelBody className="space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {Object.keys(DEFAULT_PREFIXES).map((k) => (
              <FormField key={k} label={labels[k] || k} htmlFor={`vp-${k}`} hint={`Next: ${svc.nextVoucherNo({ ...state, config: { ...state.config, prefixes: { ...state.config.prefixes, [k]: prefixes[k] } } }, k)}`}>
                <input id={`vp-${k}`} value={prefixes[k] || ''} onChange={(e) => setPrefixes({ ...prefixes, [k]: e.target.value.toUpperCase() })} className={controlClass} disabled={!isAdmin} />
              </FormField>
            ))}
          </div>
          {isAdmin && (
            <div className="flex justify-end">
              <button type="button" className={buttonPrimary} onClick={() => { const r = run(svc.setVoucherPrefixes, prefixes); if (!r.ok) return setErrors(r.errors); setErrors([]); setMsg('Entry prefixes saved.'); }}>
                Save prefixes
              </button>
            </div>
          )}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Cash at start" description={`Company Cash in Hand at the start of the books. Current cash: ${fmt.money(books.totals.currentCash)}.`} />
        <PanelBody className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <FormField label="Cash at start (₹)" htmlFor="oc-amt">
              <input id="oc-amt" inputMode="decimal" value={opening.amount} onChange={(e) => setOpening({ ...opening, amount: e.target.value })} className={controlClass} disabled={!isAdmin} />
            </FormField>
            <FormField label="As on" htmlFor="oc-date">
              <input id="oc-date" type="date" value={opening.date} onChange={(e) => setOpening({ ...opening, date: e.target.value })} className={controlClass} disabled={!isAdmin} />
            </FormField>
            {hasCash && (
              <FormField label="Reason (required — cash records exist)" htmlFor="oc-reason">
                <input id="oc-reason" value={opening.reason} onChange={(e) => setOpening({ ...opening, reason: e.target.value })} className={controlClass} disabled={!isAdmin} />
              </FormField>
            )}
          </div>
          {isAdmin && (
            <div className="flex justify-end">
              <button type="button" className={buttonPrimary} onClick={() => { const r = run(svc.setOpeningCash, opening); if (!r.ok) return setErrors(r.errors); setErrors([]); setMsg('Cash at start saved. All balances were recalculated.'); }}>
                Save opening cash
              </button>
            </div>
          )}
        </PanelBody>
      </Panel>
    </PageStack>
  );
}

export function CategoriesPage() {
  const { settings, saveSettings } = useFinance();
  const lists = [
    ['expenseCategories', 'Expense categories', 'Used for company cash payments that are not to a party.'],
    ['contributionCategories', 'Contribution categories', 'Offered when recording contribution dues.'],
  ];
  return (
    <PageStack>
      <Notice tone="info" title="Fixed accounting categories">
        Receipts are always Contribution or Other. Payments are Expense, Pay back to party, Settle-up or Other. Those drive the accounts and cannot be renamed. The lists below are descriptive labels you can change.
      </Notice>
      {lists.map(([key, title, hint]) => (
        <ListEditor key={key} title={title} hint={hint} values={settings[key] || []} onSave={(values) => saveSettings({ ...settings, [key]: values }, `Changed ${title.toLowerCase()}.`)} />
      ))}
      <Panel>
        <PanelHeader title="Built-in categories" />
        <PanelBody className="flex flex-wrap gap-2">
          {Object.values(VISIBLE_CATEGORY_LABELS).map((l) => (
            <Pill key={l}>{l}</Pill>
          ))}
          {Object.entries(CREDIT_LABELS).filter(([k]) => k !== 'excess_advance_return').map(([, l]) => (
            <Pill key={l} tone="purple">
              {l}
            </Pill>
          ))}
        </PanelBody>
      </Panel>
    </PageStack>
  );
}

function ListEditor({ title, hint, values, onSave }) {
  const [items, setItems] = useState(values);
  const [draft, setDraft] = useState('');
  const dirty = JSON.stringify(items) !== JSON.stringify(values);
  return (
    <Panel>
      <PanelHeader title={title} description={hint} />
      <PanelBody className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {items.map((v) => (
            <span key={v} className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1 text-[12px]">
              {v}
              <button type="button" aria-label={`Remove ${v}`} className="text-[#9CA3AF] hover:text-[#B91C1C]" onClick={() => setItems(items.filter((x) => x !== v))}>
                ×
              </button>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <input aria-label={`New ${title}`} value={draft} onChange={(e) => setDraft(e.target.value)} className={`${controlClass} max-w-xs`} placeholder="Add a label" />
          <button type="button" className={buttonSecondary} onClick={() => { const v = draft.trim(); if (v && !items.includes(v)) setItems([...items, v]); setDraft(''); }}>
            Add
          </button>
          {dirty && (
            <button type="button" className={buttonPrimary} onClick={() => onSave(items)}>
              Save
            </button>
          )}
        </div>
      </PanelBody>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Import / export                                                     */
/* ------------------------------------------------------------------ */

/** The importer type whose columns best match the file: every required column found, then the most columns found. */
function detectTarget(headers, currentId) {
  let best = null;
  for (const t of IMPORT_TARGETS) {
    const m = autoMap(t, headers);
    if (!t.fields.filter((f) => f.required).every((f) => m[f.key])) continue;
    const score = Object.keys(m).length * 10 + (t.id === currentId ? 1 : 0);
    if (!best || score > best.score) best = { id: t.id, score };
  }
  return best?.id || null;
}

const EXPORT_PARTS = [
  { id: 'totals', label: 'Totals', hint: 'Cash in, cash out and what is left to get and return' },
  { id: 'transactions', label: 'Entries', hint: 'Every entry that matches the filters' },
  { id: 'partywise', label: 'Party-wise totals', hint: 'Cash in, cash out and what is left, for each party' },
  { id: 'parties', label: 'Parties list', hint: 'Code, name, contact, group and status' },
];

export function ImportExportPage() {
  const { state, books, fmt, run, logEvent, can, settings } = useFinance();
  const { parties, groups } = usePartyMaps();
  const fileRef = useRef(null);
  const [targetId, setTargetId] = useState('parties');
  const [sheet, setSheet] = useState(null);
  const [mapping, setMapping] = useState({});
  const [result, setResult] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');
  const target = IMPORT_TARGETS.find((t) => t.id === targetId);
  const [ex, setEx] = useState({ from: '', to: '', partyId: '', groupId: '', category: '', direction: '', status: 'Posted' });
  const [parts, setParts] = useState(['totals', 'transactions', 'partywise', 'parties']);
  const setE = (patch) => setEx((x) => ({ ...x, ...patch }));
  const togglePart = (id) => setParts((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));

  /** Read the file, pick the matching type, match the columns by name and preview straight away. */
  const onFile = async (file) => {
    setError('');
    setResult(null);
    setSummary(null);
    if (!file) return;
    try {
      const parsed = await readSpreadsheetFile(file);
      if (!parsed.headers.length) throw new Error('No header row found.');
      const found = detectTarget(parsed.headers, targetId);
      const useId = found || targetId;
      const useTarget = IMPORT_TARGETS.find((t) => t.id === useId);
      const auto = autoMap(useTarget, parsed.headers);
      setTargetId(useId);
      setSheet({ ...parsed, name: file.name, matched: Boolean(found) });
      setMapping(auto);
      if (found) setResult(validateImport(state, useId, parsed.rows, auto));
      else setError('The column names in this file do not match any import type. Choose the type and match the columns below.');
    } catch (e) {
      setError(e.message);
      setSheet(null);
    }
  };
  const validate = () => setResult(validateImport(state, targetId, sheet.rows, mapping));
  const changeType = (id) => {
    setTargetId(id);
    setResult(null);
    setSummary(null);
    if (sheet) {
      const m = autoMap(IMPORT_TARGETS.find((t) => t.id === id), sheet.headers);
      setMapping(m);
      setResult(validateImport(state, id, sheet.rows, m));
    }
  };
  const confirm = () => {
    const r = run((s, input, actor) => {
      const out = applyImport(s, input.targetId, input.rows, actor);
      return { state: out.state, record: out };
    }, { targetId, rows: result.valid });
    if (!r.ok) return setError(r.errors.map((e) => e.message).join(' '));
    const out = r.record;
    logEvent({ module: 'Import', action: 'Import completed', recordId: sheet.name, description: `Imported ${out.posted.length} ${target.label.toLowerCase()} from ${sheet.name}; ${out.failed.length} refused, ${result.invalid.length} invalid and ${result.duplicates.length} duplicate row(s) skipped.` });
    setSummary({ ...out, invalid: result.invalid.length, duplicates: result.duplicates.length });
    setResult(null);
  };

  /* ---- Export with filters ---- */
  const groupOf = (partyId) => parties.get(partyId)?.groupId || '';
  const matching = useMemo(
    () =>
      state.transactions
        .filter((t) => {
          if (ex.from && t.date < ex.from) return false;
          if (ex.to && t.date > ex.to) return false;
          if (ex.partyId && !t.allocations.some((a) => a.partyId === ex.partyId) && !(t.groupId && groupOf(ex.partyId) === t.groupId)) return false;
          if (ex.groupId && t.groupId !== ex.groupId && !t.allocations.some((a) => groupOf(a.partyId) === ex.groupId)) return false;
          if (ex.category && t.category !== ex.category) return false;
          if (ex.direction === 'none' ? t.direction : ex.direction && t.direction !== ex.direction) return false;
          if (ex.status && txStatus(t) !== ex.status) return false;
          return true;
        })
        .sort((a, b) => (a.date === b.date ? a.seq - b.seq : a.date < b.date ? -1 : 1)),
    [state.transactions, ex, parties], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const cashInSum = sum(matching.filter((t) => t.direction === 'in'), (t) => t.amount);
  const cashOutSum = sum(matching.filter((t) => t.direction === 'out'), (t) => t.amount);
  const scopeParties = state.parties.filter((p) => (!ex.partyId || p.id === ex.partyId) && (!ex.groupId || p.groupId === ex.groupId));
  const filterLine = [ex.from && `From ${fmt.date(ex.from)}`, ex.to && `To ${fmt.date(ex.to)}`, ex.partyId && parties.get(ex.partyId)?.name, ex.groupId && groups.get(ex.groupId)?.name, ex.category && CATEGORY_LABELS[ex.category], ex.direction && { in: 'Cash received', out: 'Cash paid', none: 'No cash' }[ex.direction], ex.status && ({ Posted: 'Recorded', Reversed: 'Cancelled by another entry', Reversal: 'Cancelling entry', Draft: 'Draft' }[ex.status])].filter(Boolean).join(' · ') || 'No filters (everything)';

  const exportFiltered = () => {
    const sheets = [];
    const positions = scopeParties.map((p) => calculateSettlement(books, p.id)).filter(Boolean);
    const narrowed = Boolean(ex.partyId || ex.groupId);
    if (parts.includes('totals')) {
      sheets.push({
        name: 'Totals',
        rows: [
          ['Item', 'Amount'],
          ['Filters', filterLine],
          ['Entries', matching.length],
          ['Cash in', cashInSum],
          ['Cash out', cashOutSum],
          ['Cash in minus cash out', sub(cashInSum, cashOutSum)],
          ['We have to get (today)', narrowed ? sum(positions, (x) => x.amountToCollect) : books.totals.grossContributionReceivable],
          ['We have to return (today)', narrowed ? sum(positions, (x) => x.amountToPay) : books.totals.totalCredits],
          ...(narrowed ? [] : [['Cash in hand (today)', books.totals.currentCash], ['Receipts not yet split (today)', books.totals.unallocatedReceipts]]),
        ],
      });
    }
    if (parts.includes('transactions')) {
      sheets.push({
        name: 'Entries',
        rows: [['Date', 'Entry', 'Party', 'Category', 'Cash in', 'Cash out', 'Description', 'Entered by', 'Status'], ...matching.map((t) => [t.date, t.voucherNo, partyNames(t, parties, groups), CATEGORY_LABELS[t.category] || t.category, t.direction === 'in' ? t.amount : '', t.direction === 'out' ? t.amount : '', t.description, t.createdBy, txStatus(t)])],
      });
    }
    if (parts.includes('partywise')) {
      sheets.push({
        name: 'Party-wise totals',
        rows: [
          ['Code', 'Party', 'Cash in', 'Cash out', 'We have to get (today)', 'We have to return (today)'],
          ...scopeParties.map((p) => {
            const mine = matching.filter((t) => t.allocations.some((a) => a.partyId === p.id));
            const part = (dir) => sum(mine.filter((t) => t.direction === dir), (t) => sum(t.allocations.filter((a) => a.partyId === p.id), (a) => a.amount));
            const pos = calculateSettlement(books, p.id);
            return [p.code, p.name, part('in'), part('out'), pos?.amountToCollect || 0, pos?.amountToPay || 0];
          }),
        ],
      });
    }
    if (parts.includes('parties')) {
      sheets.push({ name: 'Parties', rows: [['Code', 'Name', 'Type', 'Mobile', 'Email', 'City', 'Group', 'Status'], ...scopeParties.map((p) => [p.code, p.name, p.type, p.mobile, p.email, p.city, groups.get(p.groupId)?.name || '', p.status])] });
    }
    if (!sheets.length) return setError('Tick at least one thing to export.');
    downloadBytes(buildMultiSheetXlsx(sheets.map((x) => ({ ...x, rows: [[settings.businessName], [filterLine], ...x.rows] }))), `ledgerflow-export-${todayIso()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    logEvent({ module: 'Export', action: 'Workbook exported', recordId: 'Filtered export', description: `Exported ${sheets.map((x) => x.name).join(', ')}. Filters: ${filterLine}.` });
  };
  const template = () => {
    const headers = templateHeaders(targetId);
    downloadBytes(new TextEncoder().encode(`${headers.join(',')}\n`), `ledgerflow-${targetId}-template.csv`, 'text/csv');
  };
  return (
    <PageStack>
      {error && <Notice tone="error" title={error} onClose={() => setError('')} />}
      {can('importRecords') && (
        <Panel>
          <PanelHeader title="Import" description="Choose an Excel (.xlsx) or CSV file. If its column names match ours, they are matched automatically and you go straight to the preview. Nothing is saved until you confirm, and nothing is ever saved twice." />
          <PanelBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormField label="File" htmlFor="im-file">
                <input ref={fileRef} id="im-file" type="file" accept=".xlsx,.csv" onChange={(e) => onFile(e.target.files?.[0])} className="text-[13px]" />
              </FormField>
              <FormField label="Import type" htmlFor="im-type">
                <select id="im-type" value={targetId} onChange={(e) => changeType(e.target.value)} className={controlClass}>
                  {IMPORT_TARGETS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="flex items-end">
                <button type="button" className={buttonSecondary} onClick={template}>
                  Download template
                </button>
              </div>
            </div>
            {sheet && (
              <>
                <p className="text-[13px] text-[#4B5563]">
                  {sheet.name}: {sheet.rows.length} rows, {Object.keys(mapping).length} of {sheet.headers.length} columns matched to {target.label.toLowerCase()}.
                </p>
                <details className="rounded-xl border border-[#E5E7EB]" open={!sheet.matched}>
                  <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-semibold">Change how the columns are matched</summary>
                  <div className="space-y-3 p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {target.fields.map((f) => (
                        <FormField key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} htmlFor={`map-${f.key}`}>
                          <select id={`map-${f.key}`} value={mapping[f.key] || ''} onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value })} className={controlClass}>
                            <option value="">Not in file</option>
                            {sheet.headers.map((h) => (
                              <option key={h}>{h}</option>
                            ))}
                          </select>
                        </FormField>
                      ))}
                    </div>
                    <div className="flex justify-end">
                      <button type="button" className={buttonPrimary} onClick={validate}>
                        Check the file again
                      </button>
                    </div>
                  </div>
                </details>
              </>
            )}
            {result && (
              <div className="space-y-3">
                <FigureGrid>
                  <FigureCard label="Valid rows" value={String(result.valid.length)} tone="in" />
                  <FigureCard label="Invalid rows" value={String(result.invalid.length)} tone={result.invalid.length ? 'out' : undefined} />
                  <FigureCard label="Duplicate rows" value={String(result.duplicates.length)} tone={result.duplicates.length ? 'pending' : undefined} />
                </FigureGrid>
                <ImportRows title="Valid — will be imported" rows={result.valid} fields={target.fields} />
                <ImportRows title="Invalid — will be skipped" rows={result.invalid} fields={target.fields} showErrors />
                <ImportRows title="Duplicates — will be skipped" rows={result.duplicates} fields={target.fields} showErrors />
                <div className="flex justify-end gap-2">
                  <button type="button" className={buttonSecondary} onClick={() => setResult(null)}>
                    Cancel
                  </button>
                  <button type="button" className={buttonPrimary} disabled={!result.valid.length} onClick={confirm}>
                    Confirm import of {result.valid.length} row(s)
                  </button>
                </div>
              </div>
            )}
            {summary && (
              <Notice tone={summary.failed.length ? 'warning' : 'success'} title={`Import summary: ${summary.posted.length} imported`}>
                {summary.failed.length} refused by the books, {summary.invalid} invalid, {summary.duplicates} duplicate.{' '}
                {summary.failed.map((f) => `Row ${f.rowNo}: ${f.errors.join('; ')}`).join(' ')}
              </Notice>
            )}
          </PanelBody>
        </Panel>
      )}
      {can('exportExcel') && (
        <Panel>
          <PanelHeader title="Export" description="Choose what you need with the filters, tick what to include, and download one Excel file." actions={<button type="button" className={buttonPrimary} onClick={exportFiltered}>Download Excel</button>} />
          <PanelBody className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FormField label="From" htmlFor="ex-from">
                <input id="ex-from" type="date" value={ex.from} onChange={(e) => setE({ from: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="To" htmlFor="ex-to">
                <input id="ex-to" type="date" value={ex.to} onChange={(e) => setE({ to: e.target.value })} className={controlClass} />
              </FormField>
              <FormField label="Party" htmlFor="ex-party">
                <PartySelect id="ex-party" value={ex.partyId} onChange={(partyId) => setE({ partyId })} parties={state.parties} includeInactive placeholder="All parties" />
              </FormField>
              <FormField label="Group" htmlFor="ex-group">
                <select id="ex-group" value={ex.groupId} onChange={(e) => setE({ groupId: e.target.value })} className={controlClass}>
                  <option value="">All groups</option>
                  {[...state.groups].sort((a, b) => a.name.localeCompare(b.name)).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Category" htmlFor="ex-cat">
                <select id="ex-cat" value={ex.category} onChange={(e) => setE({ category: e.target.value })} className={controlClass}>
                  <option value="">All categories</option>
                  {Object.entries(VISIBLE_CATEGORY_LABELS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Cash" htmlFor="ex-dir">
                <select id="ex-dir" value={ex.direction} onChange={(e) => setE({ direction: e.target.value })} className={controlClass}>
                  <option value="">Received and paid</option>
                  <option value="in">Cash received</option>
                  <option value="out">Cash paid</option>
                  <option value="none">No cash (dues, adjustments)</option>
                </select>
              </FormField>
              <FormField label="Status" htmlFor="ex-status">
                <select id="ex-status" value={ex.status} onChange={(e) => setE({ status: e.target.value })} className={controlClass}>
                  <option value="">Any</option>
                  <option value="Posted">Recorded</option>
                  <option value="Draft">Draft</option>
                  <option value="Reversed">Cancelled by another entry</option>
                  <option value="Reversal">Cancelling entry</option>
                </select>
              </FormField>
              <div className="flex items-end">
                <button type="button" className={buttonSecondary} onClick={() => setEx({ from: '', to: '', partyId: '', groupId: '', category: '', direction: '', status: 'Posted' })}>
                  Clear filters
                </button>
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#111827]">Include in the file</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {EXPORT_PARTS.map((x) => (
                  <label key={x.id} className="flex items-start gap-2 rounded-xl border border-[#E5E7EB] p-3 text-[13px]">
                    <input type="checkbox" checked={parts.includes(x.id)} onChange={() => togglePart(x.id)} className="mt-0.5" />
                    <span>
                      <span className="block font-medium text-[#111827]">{x.label}</span>
                      <span className="text-[12px] text-[#6B7280]">{x.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-[12px] text-[#6B7280]">
              {matching.length} entries match · cash in <Money value={cashInSum} tone="in" /> · cash out <Money value={cashOutSum} tone="out" />
            </p>
          </PanelBody>
        </Panel>
      )}
    </PageStack>
  );
}

function ImportRows({ title, rows, fields, showErrors }) {
  if (!rows.length) return null;
  const cols = fields.filter((f) => rows.some((r) => r.values[f.key]));
  return (
    <details className="rounded-xl border border-[#E5E7EB]" open={showErrors}>
      <summary className="cursor-pointer px-4 py-2.5 text-[13px] font-semibold">
        {title} ({rows.length})
      </summary>
      <Table head={<><Th>Row</Th>{cols.map((c) => <Th key={c.key}>{c.label}</Th>)}{showErrors && <Th>Problem</Th>}</>}>
        {rows.slice(0, 200).map((r) => (
          <tr key={r.rowNo}>
            <Td>{r.rowNo}</Td>
            {cols.map((c) => (
              <Td key={c.key}>{r.values[c.key]}</Td>
            ))}
            {showErrors && <Td className="text-[#B91C1C]">{r.errors.join('; ')}</Td>}
          </tr>
        ))}
      </Table>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Backup / restore                                                    */
/* ------------------------------------------------------------------ */

export function BackupPage() {
  const { state, settings, users, requests, ownerEmail, actor, fmt, logEvent, replaceState, saveUsers, saveRequests, setSettingsDirect, isAdmin } = useFinance();
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const snapshot = loadSafetySnapshot();
  const backup = () => {
    const b = buildBackup({ state, settings, users, requests, ownerEmail, createdBy: actor.name });
    downloadJson(b, backupFileName());
    logEvent({ module: 'Backup', action: 'Backup downloaded', recordId: backupFileName(), description: `Downloaded a version 2 backup with ${state.transactions.length} transactions.` });
    setMsg('Backup downloaded.');
  };
  const choose = async (file) => {
    setError('');
    if (!file) return;
    try {
      setPending(await readBackup(file));
    } catch (e) {
      setError(e.message);
    }
  };
  const restore = (reason) => {
    const safety = buildBackup({ state, settings, users, requests, ownerEmail, createdBy: actor.name });
    if (!saveSafetySnapshot(safety)) {
      setPending(null);
      return setError('Could not save a safety snapshot of the current books in this browser, so the restore was not started. Download a backup first and free up browser storage.');
    }
    const audit = [...(pending.state.audit || []), { id: `aud_${Date.now().toString(36)}`, at: new Date().toISOString(), user: actor.name, userEmail: actor.email, module: 'Backup', action: 'Restored', recordId: pending.backup.createdAt, previous: { transactions: state.transactions.length, parties: state.parties.length }, next: { transactions: pending.state.transactions.length, parties: pending.state.parties.length }, description: `Restored the backup made ${pending.summary.createdAt} by ${pending.summary.createdBy || 'unknown'}. A safety snapshot of the previous books was kept.`, reason }];
    try {
      replaceState({ ...pending.state, audit });
    } catch (e) {
      setPending(null);
      return setError(e.errors ? e.errors[0].message : e.message);
    }
    if (pending.settings) setSettingsDirect({ ...settings, ...pending.settings });
    if (pending.users.length) saveUsers(pending.users);
    saveRequests(pending.requests);
    if (pending.ownerEmail && !ownerEmail) saveOwnerEmail(pending.ownerEmail);
    setPending(null);
    setMsg('Backup restored and every balance recalculated. The previous books are kept as a safety snapshot.');
  };
  return (
    <PageStack>
      {error && <Notice tone="error" title={error} onClose={() => setError('')} />}
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
        <PanelHeader title="Backup" description="A version 2 JSON file with parties, groups, transactions (with allocations), settle-ups, cash verifications, day closings, audit events, settings and users. Ledgers, credits and the cash register are recalculated from these." actions={<button type="button" className={buttonPrimary} onClick={backup}>Download backup</button>} />
      </Panel>
      {isAdmin && (
        <Panel>
          <PanelHeader title="Restore" description="The file is checked first. Nothing is replaced until you confirm, and a safety snapshot of the current books is saved before the restore." />
          <PanelBody className="space-y-4">
            <input type="file" accept="application/json,.json" aria-label="Backup file" onChange={(e) => choose(e.target.files?.[0])} className="text-[13px]" />
            {pending && (
              <div className="space-y-3 rounded-xl border border-[#E5E7EB] p-4 text-[13px]">
                <p>
                  Backup made {fmt.dateTime(pending.summary.createdAt)} by {pending.summary.createdBy || 'unknown'}: {pending.summary.parties} parties, {pending.summary.groups} groups, {pending.summary.transactions} transactions, {pending.summary.settlements} settlements, {pending.summary.users} users. Cash after restore: {fmt.money(pending.summary.currentCash)}.
                </p>
                {pending.summary.mismatches.length > 0 && <Notice tone="warning" title="Recalculated figures differ from the ones saved in the backup">{pending.summary.mismatches.join(', ')}. The recalculated figures will be used.</Notice>}
                <p>Your current books ({state.parties.length} parties, {state.transactions.length} transactions) will be replaced.</p>
                <RestoreConfirm onConfirm={restore} onCancel={() => setPending(null)} />
              </div>
            )}
            {snapshot && (
              <p className="text-[12px] text-[#6B7280]">
                Safety snapshot from {fmt.dateTime(snapshot.createdAt)} is kept in this browser.{' '}
                <button type="button" className="font-semibold text-[#0F3D2E] underline" onClick={() => downloadJson(snapshot, `ledgerflow-safety-snapshot-${todayIso()}.json`)}>
                  Download it
                </button>
              </p>
            )}
          </PanelBody>
        </Panel>
      )}
    </PageStack>
  );
}

function RestoreConfirm({ onConfirm, onCancel }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex justify-end gap-2">
        <button type="button" className={buttonSecondary} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={buttonDanger} onClick={() => setOpen(true)}>
          Restore this backup
        </button>
      </div>
      {open && <ConfirmDialog title="Replace the current books?" message="A safety snapshot is saved first. All balances are recalculated from the restored records." needReason danger confirmLabel="Restore" onClose={() => setOpen(false)} onConfirm={(r) => { setOpen(false); onConfirm(r); }} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

export function AuditPage() {
  const { state, fmt } = useFinance();
  const [f, setF] = useState({ from: '', to: '', user: '', module: '', record: '', q: '' });
  const [open, setOpen] = useState(null);
  const all = state.audit || [];
  const usersList = [...new Set(all.map((a) => a.user))].sort();
  const modules = [...new Set(all.map((a) => a.module))].sort();
  const list = [...all]
    .reverse()
    .filter((a) => (!f.from || a.at.slice(0, 10) >= f.from) && (!f.to || a.at.slice(0, 10) <= f.to) && (!f.user || a.user === f.user) && (!f.module || a.module === f.module) && (!f.record || String(a.recordId || '').toLowerCase().includes(f.record.toLowerCase())) && (!f.q || `${a.action} ${a.description} ${a.reason}`.toLowerCase().includes(f.q.toLowerCase())));
  const set = (p) => setF((x) => ({ ...x, ...p }));
  return (
    <PageStack>
      <Notice tone="info" title="Recorded in this browser">
        These are the real actions taken in the app. No IP address or device is recorded. The log is stored locally and is not tamper-proof until a backend stores it.
      </Notice>
      <FilterPanel>
        <FormField label="From" htmlFor="au-from">
          <input id="au-from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="To" htmlFor="au-to">
          <input id="au-to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="User" htmlFor="au-user">
          <select id="au-user" value={f.user} onChange={(e) => set({ user: e.target.value })} className={controlClass}>
            <option value="">Everyone</option>
            {usersList.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Activity" htmlFor="au-mod">
          <select id="au-mod" value={f.module} onChange={(e) => set({ module: e.target.value })} className={controlClass}>
            <option value="">All</option>
            {modules.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </FormField>
        <FormField label="Record ID" htmlFor="au-rec">
          <input id="au-rec" value={f.record} onChange={(e) => set({ record: e.target.value })} className={controlClass} />
        </FormField>
        <FormField label="Search" htmlFor="au-q">
          <input id="au-q" value={f.q} onChange={(e) => set({ q: e.target.value })} className={controlClass} />
        </FormField>
      </FilterPanel>
      <Panel>
        <PanelHeader title={`Audit history (${list.length})`} actions={<ExportMenu title="Audit log" getTables={() => [{ title: 'Audit log', columns: [{ label: 'Event ID' }, { label: 'Date and time' }, { label: 'User' }, { label: 'Module' }, { label: 'Action' }, { label: 'Record' }, { label: 'Description' }, { label: 'Reason' }], rows: list.map((a) => [a.id, fmt.dateTime(a.at), a.user, a.module, a.action, a.recordId || '', a.description || '', a.reason || '']) }]} />} />
        <Table head={<><Th>When</Th><Th>User</Th><Th>Module</Th><Th>Action</Th><Th>Record</Th><Th mobile="wide">Description</Th></>}>
          {list.length === 0 ? (
            <EmptyRow colSpan={6}>No events match.</EmptyRow>
          ) : (
            list.slice(0, 500).map((a) => (
              <tr key={a.id} className="cursor-pointer hover:bg-[#F9FAFB]" onClick={() => setOpen(a)}>
                <Td className="whitespace-nowrap">{fmt.dateTime(a.at)}</Td>
                <Td>{a.user}</Td>
                <Td>{a.module}</Td>
                <Td>{a.action}</Td>
                <Td className="font-mono text-[12px]">{a.recordId}</Td>
                <Td className="max-w-md truncate">{a.description}</Td>
              </tr>
            ))
          )}
        </Table>
      </Panel>
      {open && (
        <Dialog title={`${open.module}: ${open.action}`} onClose={() => setOpen(null)}>
          <dl className="space-y-2 text-[13px]">
            {[
              ['Event ID', open.id],
              ['Date and time', fmt.dateTime(open.at)],
              ['User', `${open.user}${open.userEmail ? ` (${open.userEmail})` : ''}`],
              ['Record ID', open.recordId],
              ['Description', open.description],
              ['Reason', open.reason || '—'],
              ['Previous value', open.previous ? JSON.stringify(open.previous, null, 1) : '—'],
              ['New value', open.next ? JSON.stringify(open.next, null, 1) : '—'],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-3 gap-3">
                <dt className="text-[#6B7280]">{k}</dt>
                <dd className="col-span-2 whitespace-pre-wrap break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}
    </PageStack>
  );
}

/* ------------------------------------------------------------------ */
/* Data management                                                     */
/* ------------------------------------------------------------------ */

export function DataManagementPage() {
  const { state, run, replaceState, actor, isAdmin, fmt, logEvent, requests, saveRequests } = useFinance();
  const [preview, setPreview] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const record = migrationRecord();
  const empty = state.parties.length === 0 && state.transactions.length === 0;

  const doMigration = () => {
    try {
      const next = applyMigration(state, preview, actor.name);
      replaceState(next);
      markMigrationDone({ at: new Date().toISOString(), by: actor.name, parties: preview.counts.partiesToCreate, vouchers: preview.counts.vouchers, ledgerLines: preview.counts.standaloneLines });
      logEvent({ module: 'Administration', action: 'Old data migrated', recordId: 'Migration v2', description: `Copied ${preview.counts.partiesToCreate} parties from the old app and archived ${preview.counts.vouchers} entries for review. The old data is unchanged.` });
      setPreview(null);
      setMsg('Migration done. Old balances are marked for review on each party; old entries are in the legacy review list below. Nothing old was deleted.');
    } catch (e) {
      setError(e.errors ? e.errors[0].message : e.message);
    }
  };

  return (
    <PageStack>
      {error && <Notice tone="error" title={error} onClose={() => setError('')} />}
      {msg && <Notice tone="success" title={msg} onClose={() => setMsg('')} />}
      <Panel>
        <PanelHeader title="Bring in data from the old LedgerFlow" description="Reads the old parties, account lines and entries without changing them. You see a preview before anything is written." />
        <PanelBody className="space-y-4">
          {record && <Notice tone="info" title={`Migrated on ${fmt.dateTime(record.at)}`}>{`${record.parties ?? 0} parties copied, ${record.vouchers ?? 0} entries archived for review.`}</Notice>}
          <button type="button" className={buttonSecondary} onClick={() => setPreview(previewMigration(state))}>
            Preview migration
          </button>
          {preview && (
            <div className="space-y-3 text-[13px]">
              {!preview.hasLegacy ? (
                <p>No old LedgerFlow data was found in this browser.</p>
              ) : (
                <>
                  <p>
                    {preview.counts.partiesToCreate} of {preview.counts.parties} parties will be created ({preview.counts.legacyBalances} with an old balance to review). {preview.counts.vouchers} old entries and {preview.counts.standaloneLines} standalone account lines will be kept for review (not saved as cash). Old balances are kept as “legacy review” notes, never as opening balances.
                  </p>
                  {preview.warnings.map((w) => (
                    <Notice key={w} tone="warning" title={w} />
                  ))}
                  <Table head={<><Th>Code</Th><Th>Name</Th><Th>Action</Th><Th>Note</Th></>}>
                    {preview.partyRows.slice(0, 100).map((r, i) => (
                      <tr key={i}>
                        <Td>{r.code}</Td>
                        <Td>{r.old?.name}</Td>
                        <Td>{r.action}</Td>
                        <Td>{r.note}</Td>
                      </tr>
                    ))}
                  </Table>
                  <Table head={<><Th>Old entry type</Th><Th>Suggested handling</Th></>}>
                    {Object.entries(VOUCHER_MAPPING).map(([k, v]) => (
                      <tr key={k}>
                        <Td>{k}</Td>
                        <Td>{v}</Td>
                      </tr>
                    ))}
                  </Table>
                  {isAdmin && (
                    <div className="flex justify-end">
                      <button type="button" className={buttonPrimary} onClick={doMigration} disabled={preview.alreadyDone}>
                        {preview.alreadyDone ? 'Already migrated' : 'Apply migration'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </PanelBody>
      </Panel>
      {(state.legacy || []).length > 0 && <LegacyReview />}
      <Panel>
        <PanelHeader title="Sample data" description="Dummy records for trying the screens. Only possible while the books are empty; remove them later with Delete all financial data." />
        <PanelBody className="space-y-3">
          <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonPrimary}
            disabled={!empty || !isAdmin}
            onClick={() => {
              try {
                const { state: demo } = buildCustomerDemoState(actor, { date: todayIso() });
                replaceState({ ...demo, audit: [...(state.audit || []), ...(demo.audit || [])] });
                setMsg('Demo data loaded: 10 parties and 12 transactions.');
              } catch (e) {
                setError(e.errors ? e.errors[0].message : e.message);
              }
            }}
          >
            Load demo data (10 parties)
          </button>
          <button
            type="button"
            className={buttonSecondary}
            disabled={!isAdmin}
            onClick={() => {
              const demoEmail = 'demo.request@example.com';
              if ((requests || []).some((r) => (r.email || '').toLowerCase() === demoEmail)) return setMsg('The demo request is already waiting in Users & Access.');
              saveRequests([{ fullName: 'Demo Person', name: 'Demo Person', email: demoEmail, requestedAt: new Date().toISOString() }, ...(requests || [])]);
              logEvent({ module: 'Users', action: 'Demo access request added', recordId: demoEmail, description: 'Added a sample access request for demonstration. It gives no access until accepted.' });
              setMsg('Demo request added. Open Administration → Users & Access to accept it.');
            }}
          >
            Add demo access request
          </button>
          </div>
          <p className="text-[12px] text-[#6B7280]">The 10-party demo has ten named parties, ₹1,00,000 opening cash, contributions received (one group receipt not yet split), one extra payment paid back in cash, two expenses and a monthly charge, over the past 9 days.</p>
          {!empty && <p className="mt-2 text-[12px] text-[#6B7280]">The books already have records, so sample data cannot be loaded. To load it, first use Delete all financial data below (download a backup first if you need the old records).</p>}
          {empty && !isAdmin && <p className="mt-2 text-[12px] text-[#6B7280]">Only the Admin can load sample data.</p>}
        </PanelBody>
      </Panel>
      {isAdmin && (
        <Panel>
          <PanelHeader title="Delete all financial data" description="Removes parties, groups, transactions, settle-ups, verifications and day closings. The audit log is kept and records the deletion. Export what you need first." />
          <PanelBody>
            <button type="button" className={buttonDanger} onClick={() => setConfirm(true)}>
              Delete all financial data
            </button>
          </PanelBody>
        </Panel>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete all financial data?"
          message="This cannot be undone from inside the app. Export what you need first."
          needReason
          danger
          typeToConfirm="DELETE DATA"
          confirmLabel="Delete everything"
          onClose={() => setConfirm(false)}
          onConfirm={(reason) => {
            const r = run((s, input, a) => svc.resetFinancialData(s, a, { reason: input.reason }), { reason });
            setConfirm(false);
            if (!r.ok) return setError(r.errors[0].message);
            setMsg('All financial data deleted. The audit log records it.');
          }}
        />
      )}
    </PageStack>
  );
}

function LegacyReview() {
  const { state, replaceState, fmt, logEvent } = useFinance();
  const legacy = state.legacy || [];
  const mark = (id, reviewStatus) => {
    const item = legacy.find((x) => x.id === id);
    replaceState({ ...state, legacy: legacy.map((x) => (x.id === id ? { ...x, reviewStatus, reviewedAt: new Date().toISOString() } : x)) });
    logEvent({ module: 'Administration', action: 'Legacy record reviewed', recordId: item?.oldNumber || id, description: `Marked old record ${item?.oldNumber || item?.oldType || id} as ${reviewStatus}. No cash record was created by this.` });
  };
  return (
    <Panel>
      <PanelHeader title={`Legacy review (${legacy.filter((x) => x.reviewStatus === 'Pending review').length} pending)`} description="Old entries kept for reference. They are not in the cash books. Re-enter any that belong in the books with the cash forms, then mark them reviewed." />
      <Table head={<><Th>Old entry</Th><Th>Date</Th><Th>Type</Th><Th align="right">Amount</Th><Th>Suggestion</Th><Th>Status</Th><Th /></>}>
        {legacy.slice(0, 300).map((x) => (
          <tr key={x.id}>
            <Td className="font-mono text-[12px]">{x.oldNumber || '—'}</Td>
            <Td>{fmt.date(x.date)}</Td>
            <Td>
              {x.oldType}
              {x.oldMode ? ` (${x.oldMode})` : ''}
            </Td>
            <Td align="right">{fmt.money(x.amount)}</Td>
            <Td className="max-w-xs text-[12px]">{x.suggestionLabel}</Td>
            <Td>
              <StatusPill status={x.reviewStatus} />
            </Td>
            <Td align="right">
              {x.reviewStatus === 'Pending review' && (
                <div className="flex justify-end gap-3 text-[12px] font-semibold">
                  <button type="button" className="text-[#0F3D2E]" onClick={() => mark(x.id, 'Re-entered')}>
                    Re-entered
                  </button>
                  <button type="button" className="text-[#6B7280]" onClick={() => mark(x.id, 'Not needed')}>
                    Not needed
                  </button>
                </div>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </Panel>
  );
}
