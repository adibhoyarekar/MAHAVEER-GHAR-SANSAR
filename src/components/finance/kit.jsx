/* eslint-disable react-refresh/only-export-components */
/**
 * Shared building blocks for the cash-books screens: status badges, money
 * text, form error lists, party pickers, export menus, confirmation dialogs
 * and the submit guard that stops a form posting twice.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileSpreadsheet, FileText, Printer, X, Info } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { exportCsv, exportExcel, exportPdf, printTables } from '../../finance/exporters.js';
import { Panel, PanelBody, PanelHeader, buttonPrimary, buttonSecondary, controlClass } from '../admin/ui.jsx';

export { Panel, PanelBody, PanelHeader, buttonPrimary, buttonSecondary, controlClass };
export { buttonDanger, Table, Th, Td, EmptyRow, PageStack, FilterPanel, Field } from '../admin/ui.jsx';

/* ---- status colours: green received/settled, red paid/outstanding,
        orange pending/partial, blue draft/info, purple credits ---- */
const TONES = {
  green: 'bg-[#ECFDF5] text-[#065F46] ring-[#A7F3D0]',
  red: 'bg-[#FEF2F2] text-[#991B1B] ring-[#FECACA]',
  orange: 'bg-[#FFF7ED] text-[#9A3412] ring-[#FED7AA]',
  blue: 'bg-[#EFF6FF] text-[#1E40AF] ring-[#BFDBFE]',
  purple: 'bg-[#F5F3FF] text-[#5B21B6] ring-[#DDD6FE]',
  gray: 'bg-[#F3F4F6] text-[#374151] ring-[#E5E7EB]',
};

export function Pill({ tone = 'gray', children }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

const STATUS_TONE = {
  Posted: 'green',
  Draft: 'blue',
  Reversed: 'gray',
  Reversal: 'gray',
  Settled: 'green',
  'Partially Settled': 'orange',
  'Pending Approval': 'orange',
  Approved: 'blue',
  Rejected: 'red',
  Cancelled: 'gray',
  Active: 'green',
  Inactive: 'gray',
  Outstanding: 'red',
  'Partly recovered': 'orange',
  Recovered: 'green',
  Available: 'purple',
  Used: 'gray',
  Refunded: 'gray',
  Matched: 'green',
  'Difference recorded': 'orange',
  Closed: 'green',
  Reopened: 'orange',
  'Pending review': 'orange',
  Archived: 'gray',
  'Posted from legacy': 'green',
};

// plain-word names shown on screen; the stored status values stay the same
const STATUS_LABEL = {
  Posted: 'Recorded',
  Reversed: 'Cancelled by another entry',
  Reversal: 'Cancelling entry',
  Settled: 'Fully settled',
  'Pending Approval': 'Waiting for approval',
  Outstanding: 'Balance left',
  'Posted from legacy': 'Recorded from old data',
};

export function StatusPill({ status }) {
  return <Pill tone={STATUS_TONE[status] || 'gray'}>{STATUS_LABEL[status] || status}</Pill>;
}

export function txStatus(t) {
  if (t.reversalOf) return 'Reversal';
  if (t.reversedBy) return 'Reversed';
  return t.status;
}

/** A rupee amount coloured by meaning. */
export function Money({ value, tone, className = '', strong = false }) {
  const { fmt } = useFinance();
  const color = tone === 'in' ? 'text-[#047857]' : tone === 'out' ? 'text-[#B91C1C]' : tone === 'credit' ? 'text-[#6D28D9]' : tone === 'pending' ? 'text-[#C2410C]' : 'text-[#111827]';
  return <span className={`tabular-nums ${strong ? 'font-semibold' : ''} ${color} ${className}`}>{fmt.money(value)}</span>;
}

/* ---- notices ---- */

export function Notice({ tone = 'info', title, children, onClose }) {
  const styles = {
    success: ['border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]', CheckCircle2],
    error: ['border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]', AlertTriangle],
    warning: ['border-[#FED7AA] bg-[#FFF7ED] text-[#9A3412]', AlertTriangle],
    info: ['border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]', Info],
  }[tone];
  const Icon = styles[1];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-2xl border px-4 py-3.5 text-[13px] leading-relaxed ${styles[0]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function TermsHelp() {
  return (
    <details open className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[13px] leading-relaxed text-[#1E3A8A]">
      <summary className="cursor-pointer font-semibold">What these words mean</summary>
      <dl className="mt-2 space-y-1.5">
        <div><dt className="inline font-semibold">To collect: </dt><dd className="inline">money a party still has to give us. We raise a charge for the party, and every payment they make reduces it.</dd></div>
        <div><dt className="inline font-semibold">To return: </dt><dd className="inline">money we owe back to a party, for example when they paid more than was due. We pay it back when the account is settled.</dd></div>
        <div><dt className="inline font-semibold">Paid / Balance left: </dt><dd className="inline">what the party has already paid against the charge, and what is still left to collect.</dd></div>
      </dl>
    </details>
  );
}

export function FormErrors({ errors }) {
  if (!errors || !errors.length) return null;
  return (
    <Notice tone="error" title={errors.length === 1 ? 'Not saved' : `Not saved — ${errors.length} problems`}>
      <ul className="list-disc space-y-0.5 pl-4">
        {errors.map((e, i) => (
          <li key={i}>{e.message}</li>
        ))}
      </ul>
    </Notice>
  );
}

export function fieldError(errors, field) {
  return (errors || []).find((e) => e.field === field || (e.field && field && e.field.startsWith(`${field}.`)))?.message;
}

/** Labelled control with its error under it. */
export function FormField({ label, htmlFor, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[12px] font-medium text-[#4B5563]">
        {label}
        {required && <span className="text-[#B91C1C]"> *</span>}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-[12px] font-medium text-[#B91C1C]">{error}</p> : hint ? <p className="mt-1.5 text-[12px] text-[#6B7280]">{hint}</p> : null}
    </div>
  );
}

export function ReadOnlyField({ label, value, hint }) {
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-medium text-[#4B5563]">{label}</div>
      <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-3.5 py-2.5 text-[14px] text-[#374151]">{value || '—'}</div>
      {hint && <p className="mt-1.5 text-[12px] text-[#6B7280]">{hint}</p>}
    </div>
  );
}

export const errorRing = (error) => (error ? ' border-[#F87171] focus:border-[#DC2626] focus:ring-[#DC2626]/15' : '');

/**
 * Submit guard: runs `action` once, ignores clicks while it runs, and
 * keeps a submission key so a repeated click never posts twice.
 */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const keyRef = useRef(newKey());
  function newKey() {
    return `sub_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
  const submit = async (action) => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 120));
      return await action(keyRef.current);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const renew = () => {
    keyRef.current = newKey();
  };
  return { busy, submit, renew };
}

/* ---- pickers ---- */

export function PartySelect({ id, value, onChange, parties, includeInactive = false, placeholder = 'Choose a party', error, disabled }) {
  const list = parties.filter((p) => includeInactive || p.status !== 'Inactive' || p.id === value).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)} className={controlClass + errorRing(error)} disabled={disabled}>
      <option value="">{placeholder}</option>
      {list.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} ({p.code}){p.status === 'Inactive' ? ' — inactive' : ''}
        </option>
      ))}
    </select>
  );
}

/**
 * Party picker you can type into. Matches name, code, mobile and contact
 * person, so a long list stays easy to use. With `onCreateNew`, a name that
 * is not in the list can be added as a new party by the caller.
 */
export function PartySearchSelect({ id, value, onChange, parties, includeInactive = false, placeholder = 'Search by name, code or mobile', error, disabled, newName = '', onCreateNew, createLabel = 'Add as new individual' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const boxRef = useRef(null);
  const listId = useId();
  const selected = parties.find((p) => p.id === value);
  const text = q.trim().toLowerCase();
  const matches = parties
    .filter((p) => includeInactive || p.status !== 'Inactive' || p.id === value)
    .filter((p) => !text || `${p.name} ${p.code} ${p.mobile || ''} ${p.contactPerson || ''}`.toLowerCase().includes(text))
    .sort((a, b) => a.name.localeCompare(b.name));
  const shown = matches.slice(0, 50);
  const canCreate = Boolean(onCreateNew) && q.trim().length >= 2 && !parties.some((p) => p.name.trim().toLowerCase() === text);
  const options = [...shown.map((p) => ({ kind: 'party', p })), ...(canCreate ? [{ kind: 'new' }] : [])];
  const label = selected ? `${selected.name} (${selected.code})` : newName ? `${newName} (new)` : '';
  const close = () => {
    setOpen(false);
    setQ('');
    setHi(0);
  };
  const choose = (o) => {
    if (!o) return;
    if (o.kind === 'party') onChange(o.p.id);
    else onCreateNew(q.trim());
    close();
  };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHi((h) => Math.min(h + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      choose(options[hi]);
    } else if (e.key === 'Escape') {
      close();
    }
  };
  return (
    <div
      ref={boxRef}
      className="relative"
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget)) close();
      }}
    >
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          disabled={disabled}
          value={open ? q : label}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setHi(0);
          }}
          onKeyDown={onKey}
          className={controlClass + errorRing(error) + (label ? ' pr-9' : '')}
        />
        {label && !disabled && (
          <button type="button" aria-label="Clear party" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(''); close(); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6]">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {open && (
        <ul id={listId} role="listbox" className="mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-[#D1D5DB] bg-white p-1 shadow-lg">
          {options.length === 0 && <li className="px-3 py-2.5 text-[13px] text-[#6B7280]">No party matches “{q.trim()}”.</li>}
          {options.map((o, i) => (
            <li
              key={o.kind === 'party' ? o.p.id : 'new'}
              role="option"
              aria-selected={i === hi}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setHi(i)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-[13px] ${i === hi ? 'bg-[#F0FDF4]' : ''} ${o.kind === 'new' ? 'font-semibold text-[#0F3D2E]' : ''}`}
            >
              {o.kind === 'party' ? (
                <>
                  <span className="min-w-0 flex-1 truncate">{o.p.name}</span>
                  <span className="font-mono text-[11px] text-[#6B7280]">{o.p.code}</span>
                  {o.p.status === 'Inactive' && <span className="text-[11px] text-[#9A3412]">inactive</span>}
                </>
              ) : (
                <span>{createLabel}: “{q.trim()}”</span>
              )}
            </li>
          ))}
          {matches.length > 50 && <li className="px-3 py-2 text-[12px] text-[#6B7280]">Showing the first 50 of {matches.length}. Keep typing to narrow the list.</li>}
        </ul>
      )}
    </div>
  );
}

/** Checkbox list for choosing several parties, with search. */
export function MultiPartyPicker({ parties, value, onChange, max = 400 }) {
  const [q, setQ] = useState('');
  const selected = new Set(value);
  const shown = parties
    .filter((p) => !q || `${p.name} ${p.code}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, max);
  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange([...next]);
  };
  return (
    <div className="rounded-xl border border-[#D1D5DB] bg-white">
      <div className="flex items-center gap-2 border-b border-[#E5E7EB] p-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search parties" aria-label="Search parties" className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-[13px] focus:outline-none" />
        <button type="button" className="text-[12px] font-semibold text-[#0F3D2E]" onClick={() => onChange([...new Set([...value, ...shown.map((p) => p.id)])])}>
          Select shown
        </button>
        <button type="button" className="text-[12px] font-semibold text-[#6B7280]" onClick={() => onChange([])}>
          Clear
        </button>
      </div>
      <div className="max-h-56 overflow-y-auto p-1.5">
        {shown.length === 0 && <p className="px-2 py-3 text-[13px] text-[#6B7280]">No parties match.</p>}
        {shown.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-[#F9FAFB]">
            <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="h-4 w-4 accent-[#0F3D2E]" />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="font-mono text-[11px] text-[#6B7280]">{p.code}</span>
          </label>
        ))}
      </div>
      <div className="border-t border-[#E5E7EB] px-3 py-1.5 text-[12px] text-[#6B7280]">{value.length} selected</div>
    </div>
  );
}

/* ---- attachments (kept as a note of the file name; files stay with the user) ---- */

export function AttachmentField({ value, onChange, error }) {
  const id = useId();
  const [local, setLocal] = useState('');
  return (
    <FormField label="Attachment" htmlFor={id} error={error || local} hint="PDF or image up to 2 MB. Only the file name is stored in this browser.">
      <input
        id={id}
        type="file"
        accept=".pdf,image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return onChange('');
          if (file.size > 2 * 1024 * 1024) {
            setLocal('That file is larger than 2 MB.');
            e.target.value = '';
            return onChange('');
          }
          if (!/pdf|image\//.test(file.type)) {
            setLocal('Choose a PDF or an image.');
            e.target.value = '';
            return onChange('');
          }
          setLocal('');
          onChange(file.name);
        }}
        className="block w-full text-[13px] text-[#374151] file:mr-3 file:rounded-lg file:border-0 file:bg-[#F3F4F6] file:px-3 file:py-2 file:text-[13px] file:font-semibold"
      />
      {value && <p className="mt-1 text-[12px] text-[#374151]">Attached: {value}</p>}
    </FormField>
  );
}

/* ---- export menu ---- */

/**
 * `getTables` returns the tables as currently filtered on screen.
 */
export function ExportMenu({ title, getTables, filterLine, getImages }) {
  const { settings, user, can, logEvent } = useFinance();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const opts = { settings, filterLine, generatedBy: user.name };
  const record = (format) => logEvent({ module: 'Reports', action: `Exported ${format}`, recordId: title, description: `Exported "${title}" as ${format}${filterLine ? ` (${filterLine})` : ''}.` });
  const items = [
    can('exportExcel') && { label: 'Excel (.xlsx)', icon: FileSpreadsheet, run: () => { exportExcel(title, getTables(), opts); record('Excel'); } },
    can('exportExcel') && { label: 'CSV', icon: FileText, run: () => { exportCsv(title, getTables()[0]); record('CSV'); } },
    can('exportPdf') && {
      label: 'PDF',
      icon: FileText,
      run: async () => {
        const images = getImages ? await getImages() : [];
        exportPdf(title, getTables(), { ...opts, images });
        record('PDF');
      },
    },
    can('exportPdf') && { label: 'Print', icon: Printer, run: () => { printTables(title, getTables(), opts); record('Print'); } },
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" className={`${buttonSecondary} max-sm:!px-2.5`} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Export">
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">Export</span>
        <ChevronDown className="hidden h-3.5 w-3.5 sm:block" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-44 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white py-1 shadow-lg">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] text-[#374151] hover:bg-[#F9FAFB]"
              onClick={() => {
                setOpen(false);
                item.run();
              }}
            >
              <item.icon className="h-4 w-4 text-[#6B7280]" />
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---- dialogs ---- */

export function Dialog({ title, children, onClose, footer, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5E7EB] bg-white px-5 py-4">
          <h2 className="font-display text-[15px] font-semibold text-[#111827]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-[#6B7280] hover:bg-[#F3F4F6]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="sticky bottom-0 flex flex-wrap justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 py-4">{footer}</div>}
      </div>
    </div>
  );
}

/** Ask for confirmation (and optionally a reason) before an action. */
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', danger = false, needReason = false, reasonLabel = 'Reason', onConfirm, onClose, busy }) {
  const [reason, setReason] = useState('');
  const id = useId();
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={buttonSecondary} onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || (needReason && !reason.trim())}
            className={danger ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-4 py-2.5 text-[13px] font-semibold text-white disabled:bg-[#FDA4AF]' : buttonPrimary}
            onClick={() => onConfirm(reason.trim())}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-[14px] leading-relaxed text-[#374151]">
        {typeof message === 'string' ? <p>{message}</p> : message}
        {needReason && (
          <FormField label={reasonLabel} htmlFor={id} required>
            <textarea id={id} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={controlClass} />
          </FormField>
        )}
      </div>
    </Dialog>
  );
}

/* ---- small layout helpers ---- */

/** A titled box that keeps one part of a form visibly apart from the next. */
export function FormSection({ title, hint, children }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
      <div className="border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3 sm:px-5">
        <h3 className="font-display text-[13.5px] font-semibold text-[#111827]">{title}</h3>
        {hint && <p className="mt-0.5 text-[12px] leading-relaxed text-[#6B7280]">{hint}</p>}
      </div>
      <div className="space-y-4 px-4 py-4 sm:px-5 sm:py-5">{children}</div>
    </section>
  );
}

/** Pick one of a few big options. Disabled options explain themselves. */
export function ChoiceGroup({ label, options, value, onChange }) {
  const tones = {
    in: 'border-[#047857] bg-[#ECFDF5] ring-[#047857]/20',
    out: 'border-[#B91C1C] bg-[#FEF2F2] ring-[#B91C1C]/20',
    neutral: 'border-[#0F3D2E] bg-[#0F3D2E]/5 ring-[#0F3D2E]/20',
  };
  return (
    <div role="radiogroup" aria-label={label}>
      <div className="mb-2 text-[12px] font-medium text-[#4B5563]">{label}</div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {options.map((o) => {
          const on = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={o.disabled}
              onClick={() => onChange(o.id)}
              className={`rounded-xl border px-4 py-3 text-left transition focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-45 ${on ? `ring-2 ${tones[o.tone || 'neutral']}` : 'border-[#D1D5DB] bg-white hover:border-[#9CA3AF]'}`}
            >
              <span className="block text-[14px] font-semibold text-[#111827]">{o.label}</span>
              <span className="mt-0.5 block text-[12px] leading-snug text-[#4B5563]">{o.disabled ? 'Ask the Admin for access.' : o.hint}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl bg-[#F3F4F6] p-1 [scrollbar-width:none] sm:flex-wrap" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] font-medium transition ${value === t.id ? 'bg-white text-[#111827] shadow-sm' : 'text-[#4B5563] hover:text-[#111827]'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Clickable figure card used across dashboards. */
export function FigureCard({ label, value, hint, tone, icon: Icon, onClick }) {
  const color = tone === 'in' ? 'text-[#047857]' : tone === 'out' ? 'text-[#B91C1C]' : tone === 'credit' ? 'text-[#6D28D9]' : tone === 'pending' ? 'text-[#C2410C]' : 'text-[#111827]';
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-left sm:p-5 ${onClick ? 'transition hover:border-[#0F3D2E]/40 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20' : ''}`}>
      <div className="flex items-start gap-2 text-[12px] font-medium leading-snug text-[#4B5563]">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-[#6B7280]" />}
        <span>{label}</span>
      </div>
      <div title={typeof value === 'string' ? value : undefined} className={`font-display mt-2.5 truncate text-[22px] font-bold leading-none tabular-nums sm:text-[26px] ${color}`}>{value}</div>
      {hint && <div className="mt-1.5 text-[11.5px] leading-snug text-[#6B7280] sm:mt-2 sm:text-[12px]">{hint}</div>}
    </Tag>
  );
}

export function FigureGrid({ children }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{children}</div>;
}

export function DateRange({ from, to, onChange, idPrefix = 'range' }) {
  return (
    <>
      <FormField label="From" htmlFor={`${idPrefix}-from`}>
        <input id={`${idPrefix}-from`} type="date" value={from} onChange={(e) => onChange({ from: e.target.value, to })} className={controlClass} />
      </FormField>
      <FormField label="To" htmlFor={`${idPrefix}-to`}>
        <input id={`${idPrefix}-to`} type="date" value={to} onChange={(e) => onChange({ from, to: e.target.value })} className={controlClass} />
      </FormField>
    </>
  );
}

export function EmptyState({ title, children, action }) {
  return (
    <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
      <p className="font-display text-[15px] font-semibold text-[#111827]">{title}</p>
      {children && <p className="mx-auto mt-1.5 max-w-md text-[13px] leading-relaxed text-[#4B5563]">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function NoAccess() {
  return (
    <EmptyState title="You do not have access to this page">
      Ask the Admin to grant the permission you need. Pages you can open are listed in the sidebar.
    </EmptyState>
  );
}

/** Lookup helpers used by tables. */
export function usePartyMaps() {
  const { state } = useFinance();
  return useMemo(() => {
    const parties = new Map(state.parties.map((p) => [p.id, p]));
    const groups = new Map(state.groups.map((g) => [g.id, g]));
    return { parties, groups };
  }, [state.parties, state.groups]);
}

export function partyNames(t, parties, groups) {
  const names = (t.allocations || []).map((a) => parties.get(a.partyId)?.name || 'Unknown party');
  if (names.length) return names.join(', ');
  if (t.groupId) return `${groups.get(t.groupId)?.name || 'Group'} (unallocated)`;
  return t.payeeName || t.expenseCategory || '—';
}
