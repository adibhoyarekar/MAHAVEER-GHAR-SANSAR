/**
 * SVG charts drawn from real figures. Each mark has a tooltip and, where a
 * handler is given, opens the records behind it when clicked.
 */
import { useEffect, useState } from 'react';
import { useFinance } from '../../finance/FinanceContext.jsx';

export const SERIES = {
  in: '#047857',
  out: '#B91C1C',
  pending: '#C2410C',
  credit: '#6D28D9',
  info: '#1D4ED8',
  neutral: '#6B7280',
  brand: '#0F3D2E',
};

const PALETTE = ['#0F3D2E', '#1D4ED8', '#C2410C', '#6D28D9', '#0E7490', '#B91C1C', '#4D7C0F', '#A16207', '#BE185D', '#475569'];
export const paletteColor = (i) => PALETTE[i % PALETTE.length];

function niceMax(v) {
  if (v <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(v));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function compact(n) {
  const a = Math.abs(n);
  if (a >= 1e7) return `${(n / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${(n / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(Math.round(n * 100) / 100);
}

export function ChartEmpty({ children = 'No records for the selected filters.' }) {
  return <div className="flex h-40 items-center justify-center rounded-xl bg-[#F9FAFB] text-[13px] text-[#6B7280]">{children}</div>;
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-[#4B5563]">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Tooltip box shown near the pointer. */
function Tip({ tip }) {
  if (!tip) return null;
  return (
    <div className="pointer-events-none absolute z-20 max-w-60 rounded-lg bg-[#111827] px-2.5 py-1.5 text-[12px] leading-snug text-white shadow-lg" style={{ left: tip.x + 12, top: tip.y + 12 }}>
      {tip.lines.map((l, i) => (
        <div key={i} className={i === 0 ? 'font-semibold' : ''}>
          {l}
        </div>
      ))}
    </div>
  );
}

/** True on a phone-width screen, so charts can draw at a size where their text stays readable. */
function useNarrow() {
  const query = '(max-width: 639px)';
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setNarrow(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

function useTip() {
  const [tip, setTip] = useState(null);
  const show = (e, lines) => {
    const box = e.currentTarget.ownerSVGElement?.parentElement?.getBoundingClientRect() || e.currentTarget.getBoundingClientRect();
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, lines });
  };
  return { tip, show, hide: () => setTip(null) };
}

/**
 * Grouped vertical bars. data: [{ key, label, values: { seriesKey: n } }]
 */
export function BarChart({ data, series, height = 220, onSelect, ariaLabel }) {
  const { fmt } = useFinance();
  const { tip, show, hide } = useTip();
  if (!data.length) return <ChartEmpty />;
  const max = niceMax(Math.max(...data.flatMap((d) => series.map((s) => d.values[s.key] || 0))));
  const narrow = useNarrow();
  const W = Math.max(narrow ? 300 : 320, data.length * (series.length * 18 + 22) + 50);
  const H = height;
  const pad = { l: 46, r: 8, t: 10, b: 34 };
  const innerH = H - pad.t - pad.b;
  const groupW = (W - pad.l - pad.r) / data.length;
  const barW = Math.min(26, (groupW - 10) / series.length);
  return (
    <div className="relative space-y-2">
      <Legend items={series} />
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: Math.min(W, 640) }} role="img" aria-label={ariaLabel}>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={pad.t + innerH * (1 - f)} y2={pad.t + innerH * (1 - f)} stroke="#E5E7EB" />
              <text x={pad.l - 6} y={pad.t + innerH * (1 - f) + 4} textAnchor="end" fontSize="10" fill="#6B7280">
                {compact(max * f)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x0 = pad.l + i * groupW + (groupW - barW * series.length) / 2;
            return (
              <g key={d.key}>
                {series.map((s, j) => {
                  const v = d.values[s.key] || 0;
                  const h = (v / max) * innerH;
                  return (
                    <rect
                      key={s.key}
                      x={x0 + j * barW + 1}
                      y={pad.t + innerH - h}
                      width={barW - 2}
                      height={Math.max(h, v > 0 ? 1 : 0)}
                      rx="3"
                      fill={s.color}
                      className={onSelect ? 'cursor-pointer' : ''}
                      onMouseMove={(e) => show(e, [d.label, `${s.label}: ${fmt.money(v)}`])}
                      onMouseLeave={hide}
                      onClick={() => onSelect && onSelect(d, s)}
                    />
                  );
                })}
                <text x={pad.l + i * groupW + groupW / 2} y={H - 14} textAnchor="middle" fontSize="10" fill="#4B5563">
                  {String(d.label).length > 12 ? `${String(d.label).slice(0, 11)}…` : d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <Tip tip={tip} />
    </div>
  );
}

/** Horizontal bars: one row per item, optionally stacked parts. */
export function HBarChart({ rows, onSelect, parts, legend }) {
  const { fmt } = useFinance();
  const { tip, show, hide } = useTip();
  if (!rows.length) return <ChartEmpty />;
  const max = Math.max(...rows.map((r) => (parts ? parts.reduce((a, p) => a + (r[p.key] || 0), 0) : r.value)), 0) || 1;
  const rowH = 30;
  const W = 640;
  const labelW = 150;
  const H = rows.length * rowH + 8;
  const legendItems = parts || legend;
  const phone = (
    <ul className="space-y-3 sm:hidden">
      {rows.map((r) => {
        const segs = parts ? parts.map((p) => ({ ...p, v: r[p.key] || 0 })) : [{ key: 'value', color: r.color || SERIES.brand, v: r.value }];
        const total = segs.reduce((a, x) => a + x.v, 0);
        return (
          <li key={r.key || r.label} className={onSelect ? 'cursor-pointer' : ''} onClick={() => onSelect && onSelect(r)}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="min-w-0 truncate font-medium text-[#374151]">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-[#111827]">{fmt.money(total)}</span>
            </div>
            <div className="flex h-2.5 overflow-hidden rounded-full bg-[#F3F4F6]">
              {segs.map((x) => (
                <span key={x.key} style={{ width: `${(x.v / max) * 100}%`, background: x.color }} />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="relative space-y-2">
      {legendItems && <Legend items={legendItems} />}
      {phone}
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" className="max-sm:hidden">
        {rows.map((r, i) => {
          const y = i * rowH + 4;
          let x = labelW;
          const segs = parts ? parts.map((p) => ({ ...p, v: r[p.key] || 0 })) : [{ key: 'value', label: r.label, color: r.color || SERIES.brand, v: r.value }];
          const total = segs.reduce((a, s) => a + s.v, 0);
          return (
            <g key={r.key || r.label} className={onSelect ? 'cursor-pointer' : ''} onClick={() => onSelect && onSelect(r)}>
              <text x={labelW - 8} y={y + 15} textAnchor="end" fontSize="11" fill="#374151">
                {r.label.length > 22 ? `${r.label.slice(0, 21)}…` : r.label}
              </text>
              {segs.map((s) => {
                const w = (s.v / max) * (W - labelW - 90);
                const rect = (
                  <rect key={s.key} x={x} y={y + 4} width={Math.max(w, s.v > 0 ? 2 : 0)} height={rowH - 12} rx="3" fill={s.color} onMouseMove={(e) => show(e, [r.label, `${s.label}: ${fmt.money(s.v)}`])} onMouseLeave={hide} />
                );
                x += w;
                return rect;
              })}
              <text x={x + 6} y={y + 15} fontSize="11" fill="#111827" fontWeight="600">
                {fmt.money(total)}
              </text>
            </g>
          );
        })}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

export function LineChart({ points, color = SERIES.brand, height = 200, onSelect, label = 'Balance' }) {
  const { fmt } = useFinance();
  const { tip, show, hide } = useTip();
  const narrow = useNarrow();
  if (!points.length) return <ChartEmpty />;
  const W = narrow ? 340 : 640;
  const H = height;
  const pad = { l: 46, r: 12, t: 12, b: 28 };
  const ys = points.map((p) => p.y);
  const min = Math.min(0, ...ys);
  const max = niceMax(Math.max(...ys, 1));
  const sx = (i) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (points.length - 1)) * (W - pad.l - pad.r));
  const sy = (v) => pad.t + (1 - (v - min) / (max - min || 1)) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const step = Math.ceil(points.length / (narrow ? 3 : 6));
  return (
    <div className="relative space-y-2">
      <Legend items={[{ label, color }]} />
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label}>
        {[0, 0.5, 1].map((f) => {
          const v = min + (max - min) * f;
          return (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={sy(v)} y2={sy(v)} stroke="#E5E7EB" />
              <text x={pad.l - 6} y={sy(v) + 4} textAnchor="end" fontSize="10" fill="#6B7280">
                {compact(v)}
              </text>
            </g>
          );
        })}
        <path d={`${path} L${sx(points.length - 1)},${sy(min)} L${sx(0)},${sy(min)} Z`} fill={color} opacity="0.08" />
        <path d={path} fill="none" stroke={color} strokeWidth="2" />
        {points.map((p, i) => (
          <g key={p.x}>
            <circle cx={sx(i)} cy={sy(p.y)} r="4" fill="white" stroke={color} strokeWidth="2" className={onSelect ? 'cursor-pointer' : ''} onMouseMove={(e) => show(e, [p.label, `${label}: ${fmt.money(p.y)}`])} onMouseLeave={hide} onClick={() => onSelect && onSelect(p)} />
            {i % step === 0 && (
              <text x={sx(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#4B5563">
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

export function DonutChart({ slices, onSelect, centerLabel, size = 200, count = false }) {
  const { fmt } = useFinance();
  const show$ = (v) => (count ? String(v) : fmt.money(v));
  const { tip, show, hide } = useTip();
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total) return <ChartEmpty />;
  const r = 80;
  const c = 100;
  let angle = -Math.PI / 2;
  return (
    <div className="relative flex flex-col items-center gap-3 sm:flex-row sm:items-center">
      <svg viewBox="0 0 200 200" width={size} height={size} role="img">
        {slices.map((s) => {
          const a = (s.value / total) * Math.PI * 2;
          const x1 = c + r * Math.cos(angle);
          const y1 = c + r * Math.sin(angle);
          angle += a;
          const x2 = c + r * Math.cos(angle);
          const y2 = c + r * Math.sin(angle);
          const large = a > Math.PI ? 1 : 0;
          const d = slices.length === 1 ? `M${c},${c - r} A${r},${r} 0 1 1 ${c - 0.01},${c - r} Z` : `M${c},${c} L${x1},${y1} A${r},${r} 0 ${large} 1 ${x2},${y2} Z`;
          return <path key={s.label} d={d} fill={s.color} stroke="white" strokeWidth="2" className={onSelect ? 'cursor-pointer' : ''} onMouseMove={(e) => show(e, [s.label, show$(s.value), `${((s.value / total) * 100).toFixed(1)}%`])} onMouseLeave={hide} onClick={() => onSelect && onSelect(s)} />;
        })}
        <circle cx={c} cy={c} r="48" fill="white" />
        <text x={c} y={c - 2} textAnchor="middle" fontSize="15" fontWeight="700" fill="#111827">
          {show$(total)}
        </text>
        <text x={c} y={c + 15} textAnchor="middle" fontSize="10" fill="#6B7280">
          {centerLabel}
        </text>
      </svg>
      <div className="space-y-1.5">
        {slices.map((s) => (
          <button key={s.label} type="button" onClick={() => onSelect && onSelect(s)} className="flex w-full items-center gap-2 text-left text-[12px] text-[#374151]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate">{s.label}</span>
            <span className="tabular-nums font-semibold">{show$(s.value)}</span>
          </button>
        ))}
      </div>
      <Tip tip={tip} />
    </div>
  );
}

/** A labelled progress bar, e.g. contribution paid of total due. */
export function Progress({ label, done, total, color = SERIES.in, detail }) {
  const { fmt } = useFinance();
  const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[12px]">
        <span className="font-medium text-[#374151]">{label}</span>
        <span className="tabular-nums text-[#4B5563]">
          {fmt.money(done)} of {fmt.money(total)} · {pct.toFixed(0)}%
        </span>
      </div>
      <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#F3F4F6]" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      {detail && <div className="mt-1 text-[12px] text-[#6B7280]">{detail}</div>}
    </div>
  );
}
