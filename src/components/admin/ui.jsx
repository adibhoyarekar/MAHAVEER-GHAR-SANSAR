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
      className={`flex flex-wrap items-start justify-between gap-4 border-b ${border} ${bg} px-5 py-4 sm:px-6 sm:py-5`}
    >
      <div className="min-w-0 flex-1 basis-56 max-w-2xl">
        <h2 className={`font-display text-base font-semibold ${titleInk}`}>
          {title}
        </h2>
        {description && (
          <p className={`mt-1.5 text-[13px] leading-relaxed ${descInk}`}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function PanelBody({ children, className = '' }) {
  return <div className={`px-5 py-5 sm:px-6 ${className}`}>{children}</div>;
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

/** Filter controls, laid out on a grid with room between them. */
export function FilterPanel({ children, footer }) {
  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:p-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {children}
      </div>
      {footer && (
        <div className="mt-4 flex items-center justify-between border-t border-[#E5E7EB] pt-4">
          {footer}
        </div>
      )}
    </div>
  );
}

export const buttonPrimary =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F3D2E] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#0B2E22] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/30 disabled:cursor-not-allowed disabled:bg-[#9CA3AF]';

export const buttonSecondary =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#374151] transition hover:bg-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20';

export const buttonDanger =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#BE123C] px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-[#9F1239] focus:outline-none focus:ring-2 focus:ring-[#BE123C]/30 disabled:cursor-not-allowed disabled:bg-[#FDA4AF]';

export function Table({ head, children }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB]">{head}</tr>
        </thead>
        <tbody className="divide-y divide-[#F3F4F6]">{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ children, align = 'left', className = '' }) {
  return (
    <th
      scope="col"
      className={`whitespace-nowrap px-5 py-3.5 text-[12px] font-semibold text-[#4B5563] ${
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
      className={`px-5 py-4 text-[13px] text-[#374151] ${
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
  return <div className="space-y-5 sm:space-y-6">{children}</div>;
}
