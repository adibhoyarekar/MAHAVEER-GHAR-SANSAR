import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

/**
 * Shared layout primitives for the admin screens.
 *
 * The screens previously each hand-rolled their own spacing and type sizes,
 * which drifted small and crowded. These set one rhythm: generous card
 * padding, a readable 13-14px body size, and stat figures with room to be
 * read at a glance.
 */

export const ink = {
  primary: 'text-[#111827]',
  secondary: 'text-[#4B5563]',
  muted: 'text-[#6B7280]',
  positive: 'text-[#047857]',
  negative: 'text-[#B45309]',
  alert: 'text-[#BE123C]',
};

export function Panel({ children, className = '', tone = 'default' }) {
  const border = tone === 'alert' ? 'border-[#FBCFE1]' : 'border-[#E5E7EB]';
  return (
    <section
      className={`overflow-hidden rounded-2xl border ${border} bg-white ${className}`}
    >
      {children}
    </section>
  );
}

export function PanelHeader({ title, description, actions, tone = 'default' }) {
  const bg = tone === 'alert' ? 'bg-[#FFF1F5]' : '';
  const border = tone === 'alert' ? 'border-[#FBCFE1]' : 'border-[#E5E7EB]';
  const titleInk = tone === 'alert' ? 'text-[#9F1239]' : 'text-[#111827]';
  const descInk = tone === 'alert' ? 'text-[#9F1239]/80' : 'text-[#4B5563]';

  return (
    <div
      className={`flex items-start justify-between gap-3 border-b sm:flex-wrap sm:gap-4 ${border} ${bg} px-4 py-3.5 sm:px-6 sm:py-5`}
    >
      <div className="min-w-0 max-w-2xl flex-1 sm:basis-56">
        <h2 className={`font-display text-base font-semibold ${titleInk}`}>
          {title}
        </h2>
        {description && (
          <p className={`mt-1 text-[12.5px] leading-relaxed sm:mt-1.5 sm:text-[13px] ${descInk}`}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
    </div>
  );
}

export function PanelBody({ children, className = '' }) {
  return <div className={`px-4 py-4 sm:px-6 sm:py-5 ${className}`}>{children}</div>;
}

export function StatGrid({ children, columns = 4 }) {
  const lg = columns === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4';
  return (
    <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${lg}`}>{children}</div>
  );
}

/**
 * One headline figure. The label sits above in sentence case and the value
 * is given real size, so a number can be read without hunting for it.
 */
export function StatCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  const valueInk =
    tone === 'positive'
      ? 'text-[#047857]'
      : tone === 'negative'
        ? 'text-[#B45309]'
        : tone === 'alert'
          ? 'text-[#BE123C]'
          : 'text-[#111827]';
  const surface =
    tone === 'alert' ? 'border-[#FBCFE1] bg-[#FFF1F5]' : 'border-[#E5E7EB] bg-white';

  return (
    <div className={`rounded-2xl border ${surface} p-4 sm:p-5`}>
      <div className="flex items-center gap-2 text-[12px] font-medium text-[#4B5563]">
        {Icon && <Icon className="h-4 w-4 shrink-0 text-[#6B7280]" />}
        <span className="truncate">{label}</span>
      </div>
      <div
        className={`font-display mt-2.5 truncate text-2xl font-bold leading-none tabular-nums sm:text-[30px] ${valueInk}`}
      >
        {value}
      </div>
      {hint && (
        <div className="mt-2.5 text-[12px] leading-snug text-[#6B7280]">{hint}</div>
      )}
    </div>
  );
}

/** Key/value strip for the secondary numbers that sit under a stat grid. */
export function MetaStrip({ items }) {
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-3 rounded-2xl border border-[#E5E7EB] bg-white px-5 py-4 sm:px-6">
      {items.map((item) => (
        <div key={item.label}>
          <div className="text-[12px] text-[#6B7280]">{item.label}</div>
          <div
            className={`mt-1 text-[15px] font-semibold tabular-nums ${
              item.tone === 'positive'
                ? 'text-[#047857]'
                : item.tone === 'negative'
                  ? 'text-[#B45309]'
                  : 'text-[#111827]'
            }`}
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}

export function FieldLabel({ htmlFor, children }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-[12px] font-medium text-[#4B5563]"
    >
      {children}
    </label>
  );
}

export const controlClass =
  'w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-[14px] text-[#111827] placeholder-[#9CA3AF] transition focus:border-[#0F3D2E] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/15';

export function Field({ label, htmlFor, hint, children }) {
  return (
    <div>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {hint && <p className="mt-1.5 text-[12px] text-[#6B7280]">{hint}</p>}
    </div>
  );
}

/** Count filter controls that hold something other than their default. */
function countActive(root) {
  if (!root) return 0;
  let n = 0;
  root.querySelectorAll('input, select').forEach((el) => {
    if (el.type === 'checkbox' || el.type === 'radio') return;
    if (el.tagName === 'SELECT') {
      if (el.selectedIndex > 0) n += 1;
    } else if (el.value) n += 1;
  });
  return n;
}

/**
 * Filter controls. On wide screens they sit open on a grid. On phones they
 * fold behind one "Filters" button showing how many are set, and open as a
 * sheet from the bottom, so the records are the first thing on screen.
 */
export function FilterPanel({ children, footer }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => setActive(countActive(el));
    update();
    el.addEventListener('input', update);
    el.addEventListener('change', update);
    const mo = new MutationObserver(update);
    mo.observe(el, { subtree: true, attributes: true, childList: true });
    return () => {
      el.removeEventListener('input', update);
      el.removeEventListener('change', update);
      mo.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <div className="sm:rounded-2xl sm:border sm:border-[#E5E7EB] sm:bg-[#F9FAFB] sm:p-5">
      <div className="flex items-center gap-2 sm:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[13px] font-semibold ${active ? 'border-[#0F3D2E] bg-[#0F3D2E] text-white' : 'border-[#D1D5DB] bg-white text-[#374151]'}`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters{active ? ` · ${active}` : ''}
        </button>
        {footer && <div className="min-w-0 flex-1 text-[12px] leading-snug text-[#4B5563] [&_button]:hidden">{footer}</div>}
      </div>
      {open && <div className="fixed inset-0 z-40 bg-black/40 sm:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div
        ref={ref}
        role={open ? 'dialog' : undefined}
        aria-label={open ? 'Filters' : undefined}
        className={`${open ? 'fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-3xl bg-white shadow-2xl' : 'hidden'} sm:static sm:z-auto sm:block sm:max-h-none sm:rounded-none sm:bg-transparent sm:shadow-none`}
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 sm:hidden">
          <h2 className="font-display text-[16px] font-bold text-[#111827]">Filters</h2>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close filters" className="rounded-full p-1.5 text-[#6B7280] hover:bg-[#F3F4F6]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="lf-filters grid flex-1 grid-cols-2 gap-3 overflow-y-auto px-5 py-4 sm:gap-4 sm:overflow-visible sm:p-0 lg:grid-cols-3 xl:grid-cols-4">
          {children}
        </div>
        {footer && (
          <div className="hidden sm:mt-4 sm:flex sm:items-center sm:justify-between sm:border-t sm:border-[#E5E7EB] sm:pt-4">{footer}</div>
        )}
        <div className="flex items-center gap-2 border-t border-[#E5E7EB] px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
          {footer && <div className="min-w-0 flex-1 text-[12px] text-[#4B5563]">{footer}</div>}
          <button type="button" onClick={() => setOpen(false)} className="ml-auto rounded-xl bg-[#0F3D2E] px-5 py-2.5 text-[13px] font-semibold text-white">
            Show results
          </button>
        </div>
      </div>
    </div>
  );
}

export const buttonPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#0B2E22] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 disabled:cursor-not-allowed disabled:bg-[#9CA3AF]';

export const buttonSecondary =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20';

export const buttonDanger =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#9F1239] focus:outline-none focus:ring-2 focus:ring-[#BE123C]/30 disabled:cursor-not-allowed disabled:bg-[#FDA4AF]';

/**
 * A data table. On phones each row becomes a card: every cell shows its
 * column name above its value (taken from the header), so nothing scrolls
 * sideways and amounts stay in view.
 */
export function Table({ head, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const table = ref.current;
    if (!table) return;
    const ths = [...table.querySelectorAll('thead th')];
    const labels = ths.map((th) => th.textContent.trim());
    const modes = ths.map((th) => th.getAttribute('data-mobile') || '');
    // Narrow tables (three columns or fewer) fit a phone as they are.
    table.classList.toggle('lf-stack', labels.length > 3);
    table.querySelectorAll('tbody tr').forEach((tr) => {
      [...tr.children].forEach((td, i) => {
        const label = td.colSpan > 1 ? '' : labels[i] || '';
        if (td.getAttribute('data-label') !== label) td.setAttribute('data-label', label);
        const text = td.textContent.trim();
        const empty = td.colSpan === 1 && (text === '' || text === '—' || text === '-') && !td.querySelector('button, input, select, a, svg');
        const mode = empty ? 'empty' : modes[i];
        if (mode) td.setAttribute('data-mobile', mode);
        else td.removeAttribute('data-mobile');
      });
    });
  });
  return (
    <div className="overflow-x-auto max-sm:overflow-visible">
      <table ref={ref} className="lf-table w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">{head}</tr>
        </thead>
        <tbody className="divide-y divide-[#E5E7EB] [&>tr:nth-child(even)]:bg-[#FAFBFA] sm:[&>tr:hover]:bg-[#F3F6F4]">{children}</tbody>
      </table>
    </div>
  );
}

/** `mobile`: 'hide' drops the column from phone cards, 'wide' gives it a full line. */
export function Th({ children, align = 'left', className = '', mobile }) {
  return (
    <th
      scope="col"
      data-mobile={mobile}
      className={`whitespace-nowrap px-3 py-3.5 text-[12px] font-semibold text-[#4B5563] 2xl:px-5 ${
        align === 'right' ? 'text-right' : ''
      } ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, align = 'left', className = '' }) {
  return (
    <td
      className={`px-3 py-4 text-[13px] text-[#374151] 2xl:px-5 ${
        align === 'right' ? 'whitespace-nowrap text-right tabular-nums' : ''
      } ${className}`}
    >
      {children}
    </td>
  );
}

export function EmptyRow({ colSpan, children }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-5 py-14 text-center">
        <p className="text-[14px] text-[#4B5563]">{children}</p>
      </td>
    </tr>
  );
}

export function Badge({ children, tone = 'neutral' }) {
  const tones = {
    neutral: 'bg-[#F3F4F6] text-[#374151]',
    positive: 'bg-[#ECFDF5] text-[#065F46]',
    negative: 'bg-[#FFFBEB] text-[#92400E]',
    alert: 'bg-[#FFF1F2] text-[#9F1239]',
    brand: 'bg-[#0F3D2E]/8 text-[#0F3D2E]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

/** Page-level vertical rhythm for a screen's stacked sections. */
export function PageStack({ children }) {
  return <div className="space-y-4 sm:space-y-6">{children}</div>;
}
