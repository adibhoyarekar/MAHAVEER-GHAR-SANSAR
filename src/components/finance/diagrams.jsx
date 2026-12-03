/**
 * Interactive SVG diagrams: money flow, party relationship, Sankey,
 * waterfall, step flows and the transaction timeline. All are drawn from
 * data produced by src/finance/viz.js. The frame adds zoom, pan, fit,
 * reset, full screen and PNG / SVG / PDF export.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Expand, Minimize2, Minus, Plus, RotateCcw, Scan, Image as ImageIcon, FileCode2, FileText } from 'lucide-react';
import { useFinance } from '../../finance/FinanceContext.jsx';
import { FLOW_STYLES } from '../../finance/viz.js';
import { buildPdf } from '../../finance/pdf.js';
import { companyLines, slug } from '../../finance/exporters.js';
import { downloadBytes } from '../../utils/exportExcel.js';
import { ChartEmpty } from './charts.jsx';

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, sans-serif";

/* ------------------------------------------------------------------ */
/* Export helpers                                                      */
/* ------------------------------------------------------------------ */

function svgMarkup(svg, box) {
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('viewBox', `0 0 ${box.w} ${box.h}`);
  clone.setAttribute('width', box.w);
  clone.setAttribute('height', box.h);
  clone.setAttribute('font-family', FONT);
  const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  bg.setAttribute('width', box.w);
  bg.setAttribute('height', box.h);
  bg.setAttribute('fill', '#FFFFFF');
  clone.insertBefore(bg, clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

async function rasterize(svg, box, scale = 2) {
  const markup = svgMarkup(svg, box);
  const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('The diagram could not be drawn as an image.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(box.w * scale);
    canvas.height = Math.round(box.h * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function dataUrlBytes(dataUrl) {
  const bin = atob(dataUrl.split(',')[1]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** JPEG image of an SVG for embedding in a PDF. */
export async function svgToJpeg(svg, box) {
  const canvas = await rasterize(svg, box, 2);
  return { jpegBytes: dataUrlBytes(canvas.toDataURL('image/jpeg', 0.92)), width: canvas.width, height: canvas.height };
}

/* ------------------------------------------------------------------ */
/* Frame                                                               */
/* ------------------------------------------------------------------ */

const toolBtn = 'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F9FAFB] focus:outline-none focus:ring-2 focus:ring-[#0F3D2E]/20';
const toolText = 'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-[12px] font-semibold text-[#374151] hover:bg-[#F9FAFB]';

export function DiagramFrame({ title, width, height, children, caption, filterLine, minHeight = 280 }) {
  const { settings, user, can, logEvent } = useFinance();
  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, w: width, h: height });
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  const drag = useRef(null);

  useEffect(() => {
    setView({ x: 0, y: 0, w: width, h: height });
  }, [width, height]);

  const zoom = (factor) =>
    setView((v) => {
      const w = Math.min(width * 4, Math.max(width / 6, v.w * factor));
      const h = (w / v.w) * v.h;
      return { x: v.x + (v.w - w) / 2, y: v.y + (v.h - h) / 2, w, h };
    });
  const fit = useCallback(() => setView({ x: 0, y: 0, w: width, h: height }), [width, height]);

  const onPointerDown = (e) => {
    if (e.target.closest('[data-clickable]')) return;
    drag.current = { x: e.clientX, y: e.clientY, view };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!drag.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const k = drag.current.view.w / rect.width;
    setView({ ...drag.current.view, x: drag.current.view.x - (e.clientX - drag.current.x) * k, y: drag.current.view.y - (e.clientY - drag.current.y) * k });
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onWheel = (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.15 : 0.87);
  };

  const toggleFull = async () => {
    const el = wrapRef.current;
    if (!full) {
      setFull(true);
      try {
        if (el?.requestFullscreen) await el.requestFullscreen();
      } catch {
        /* the overlay is used instead */
      }
    } else {
      setFull(false);
      if (document.fullscreenElement) document.exitFullscreen?.();
    }
  };
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const box = { w: width, h: height };
  const name = slug(title);
  const record = (format) => logEvent({ module: 'Visual Analytics', action: `Exported ${format}`, recordId: title, description: `Exported diagram "${title}" as ${format}${filterLine ? ` (${filterLine})` : ''}.` });
  const exportSvg = () => {
    const markup = svgMarkup(svgRef.current, box);
    downloadBytes(new TextEncoder().encode(markup), `${name}.svg`, 'image/svg+xml');
    record('SVG');
  };
  const exportPng = async () => {
    try {
      const canvas = await rasterize(svgRef.current, box, 2);
      canvas.toBlob((blob) => {
        if (!blob) return setError('PNG export failed in this browser.');
        blob.arrayBuffer().then((buf) => downloadBytes(new Uint8Array(buf), `${name}.png`, 'image/png'));
      }, 'image/png');
      record('PNG');
    } catch (e) {
      setError(e.message);
    }
  };
  const exportPdfFile = async () => {
    try {
      const image = await svgToJpeg(svgRef.current, box);
      const bytes = buildPdf({ title, subtitle: filterLine, company: companyLines(settings), generatedBy: user.name, sections: [{ image }] });
      downloadBytes(bytes, `${name}.pdf`, 'application/pdf');
      record('PDF');
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div ref={wrapRef} className={full ? 'fixed inset-0 z-50 flex flex-col bg-white p-4' : 'relative'}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <button type="button" className={toolBtn} onClick={() => zoom(0.8)} aria-label="Zoom in" title="Zoom in">
          <Plus className="h-4 w-4" />
        </button>
        <button type="button" className={toolBtn} onClick={() => zoom(1.25)} aria-label="Zoom out" title="Zoom out">
          <Minus className="h-4 w-4" />
        </button>
        <button type="button" className={toolBtn} onClick={fit} aria-label="Fit to screen" title="Fit to screen">
          <Scan className="h-4 w-4" />
        </button>
        <button type="button" className={toolBtn} onClick={fit} aria-label="Reset view" title="Reset view">
          <RotateCcw className="h-4 w-4" />
        </button>
        <button type="button" className={toolBtn} onClick={toggleFull} aria-label={full ? 'Exit full screen' : 'Full screen'} title={full ? 'Exit full screen' : 'Full screen'}>
          {full ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
        </button>
        <span className="mx-1 hidden h-5 w-px bg-[#E5E7EB] sm:block" />
        {can('exportPdf') || can('exportExcel') ? (
          <>
            <button type="button" className={toolText} onClick={exportPng}>
              <ImageIcon className="h-3.5 w-3.5" /> PNG
            </button>
            <button type="button" className={toolText} onClick={exportSvg}>
              <FileCode2 className="h-3.5 w-3.5" /> SVG
            </button>
            {can('exportPdf') && (
              <button type="button" className={toolText} onClick={exportPdfFile}>
                <FileText className="h-3.5 w-3.5" /> PDF
              </button>
            )}
          </>
        ) : null}
        <span className="ml-auto hidden text-[11px] text-[#6B7280] md:block">Drag to pan · Ctrl + scroll to zoom</span>
        <span className="w-full text-[11px] text-[#6B7280] sm:hidden">Swipe sideways to see the whole diagram, or open it full screen.</span>
      </div>
      {error && <p className="mb-2 text-[12px] text-[#B91C1C]">{error}</p>}
      <div className={`rounded-xl border border-[#E5E7EB] bg-white ${full ? 'flex-1 overflow-auto' : 'overflow-x-auto overflow-y-hidden'}`}>
        <svg
          ref={svgRef}
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
          width="100%"
          height={full ? '100%' : undefined}
          className="block max-sm:min-w-[680px]"
          style={{ minHeight, maxHeight: full ? 'none' : 640, touchAction: 'pan-x pan-y', fontFamily: FONT, cursor: drag.current ? 'grabbing' : 'grab' }}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
          onWheel={onWheel}
          role="img"
          aria-label={title}
        >
          {children}
        </svg>
      </div>
      {caption && <p className="mt-2 text-[12px] leading-relaxed text-[#6B7280]">{caption}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function ArrowDefs() {
  return (
    <defs>
      {Object.entries(FLOW_STYLES).map(([key, s]) => (
        <marker key={key} id={`arrow-${key}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={s.color} />
        </marker>
      ))}
      <marker id="arrow-neutral" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="#6B7280" />
      </marker>
    </defs>
  );
}

function trunc(s, n) {
  const t = String(s || '');
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

function AmountLabel({ x, y, text, color }) {
  const w = text.length * 6.4 + 10;
  return (
    <g pointerEvents="none">
      <rect x={x - w / 2} y={y - 9} width={w} height={18} rx="9" fill="white" stroke={color} strokeWidth="1" />
      <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="600" fill={color}>
        {text}
      </text>
    </g>
  );
}

export function FlowLegend({ keys }) {
  const list = (keys || Object.keys(FLOW_STYLES)).map((k) => ({ key: k, ...FLOW_STYLES[k] }));
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-[#4B5563]">
      {list.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="22" y2="4" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} />
          </svg>
          {s.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Money flow: Company Cash in the centre                              */
/* ------------------------------------------------------------------ */

export function MoneyFlowDiagram({ flow, title = 'Money flow', centerLabel = 'Company Cash', onNodeClick, onEdgeClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const [hover, setHover] = useState(null);
  if (!flow.nodes.length) return <ChartEmpty>No cash moved for the selected filters.</ChartEmpty>;

  const left = flow.nodes.filter((n) => n.cashIn >= n.cashOut).sort((a, b) => b.cashIn - a.cashIn);
  const right = flow.nodes.filter((n) => n.cashIn < n.cashOut).sort((a, b) => b.cashOut - a.cashOut);
  const nodeW = 200;
  const nodeH = 62;
  const gap = 18;
  const rows = Math.max(left.length, right.length, 1);
  const W = 1000;
  const H = Math.max(360, rows * (nodeH + gap) + 60);
  const cx = W / 2;
  const cy = H / 2;
  const cW = 190;
  const cH = 96;
  const pos = new Map();
  const place = (list, x) => {
    const total = list.length * (nodeH + gap) - gap;
    const y0 = (H - total) / 2;
    list.forEach((n, i) => pos.set(n.id, { x, y: y0 + i * (nodeH + gap) }));
  };
  place(left, 24);
  place(right, W - 24 - nodeW);
  const maxEdge = Math.max(...flow.edges.map((e) => e.amount), 1);

  const edgesByNode = new Map();
  for (const e of flow.edges) {
    if (!edgesByNode.has(e.nodeId)) edgesByNode.set(e.nodeId, []);
    edgesByNode.get(e.nodeId).push(e);
  }

  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={caption}>
      <ArrowDefs />
      {flow.edges.map((e) => {
        const p = pos.get(e.nodeId);
        if (!p) return null;
        const list = edgesByNode.get(e.nodeId);
        const idx = list.indexOf(e);
        const offset = (idx - (list.length - 1) / 2) * 14;
        const onLeft = p.x < cx;
        const nx = onLeft ? p.x + nodeW : p.x;
        const ny = p.y + nodeH / 2 + offset;
        const kx = onLeft ? cx - cW / 2 : cx + cW / 2;
        const ky = cy + offset * 1.4;
        const style = FLOW_STYLES[e.flow];
        const [x1, y1, x2, y2] = e.direction === 'in' ? [nx, ny, kx, ky] : [kx, ky, nx, ny];
        const mx = (x1 + x2) / 2;
        const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
        const width = 1.5 + (e.amount / maxEdge) * 9;
        const dim = hover && hover !== e.nodeId && hover !== e.id;
        return (
          <g key={e.id} data-clickable opacity={dim ? 0.18 : 1} className="cursor-pointer" onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)} onClick={() => onEdgeClick && onEdgeClick(e)}>
            <title>{`${style.label}: ${fmt.money(e.amount)} — ${e.txIds.length} record(s). Click to open.`}</title>
            <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(width, 14)} />
            <path d={d} fill="none" stroke={style.color} strokeWidth={width} strokeDasharray={style.dash} markerEnd={`url(#arrow-${e.flow})`} opacity="0.85" />
            <AmountLabel x={(x1 + x2) / 2} y={(y1 + y2) / 2} text={fmt.money(e.amount)} color={style.color} />
          </g>
        );
      })}
      <g>
        <rect x={cx - cW / 2} y={cy - cH / 2} width={cW} height={cH} rx="16" fill="#0F3D2E" />
        <text x={cx} y={cy - 18} textAnchor="middle" fontSize="13" fontWeight="700" fill="white">
          {centerLabel}
        </text>
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fill="#A7F3D0">
          In {fmt.money(flow.totalIn)}
        </text>
        <text x={cx} y={cy + 20} textAnchor="middle" fontSize="11" fill="#FECACA">
          Out {fmt.money(flow.totalOut)}
        </text>
        <text x={cx} y={cy + 36} textAnchor="middle" fontSize="10" fill="#D1FAE5">
          Net {fmt.money(flow.totalIn - flow.totalOut)}
        </text>
      </g>
      {flow.nodes.map((n) => {
        const p = pos.get(n.id);
        const dim = hover && hover !== n.id && !(edgesByNode.get(n.id) || []).some((e) => e.id === hover);
        const badges = [];
        if (n.contributionOutstanding > 0) badges.push({ t: `Due ${fmt.money(n.contributionOutstanding)}`, c: '#B91C1C' });
        if (n.advanceOutstanding > 0) badges.push({ t: `Adv ${fmt.money(n.advanceOutstanding)}`, c: '#C2410C' });
        if (n.credit > 0) badges.push({ t: `Credit ${fmt.money(n.credit)}`, c: '#6D28D9' });
        if (n.pending) badges.push({ t: 'Allocation pending', c: '#C2410C' });
        return (
          <g key={n.id} data-clickable transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.3 : 1} className="cursor-pointer" onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => onNodeClick && onNodeClick(n)}>
            <title>{`${n.label}\nCash in ${fmt.money(n.cashIn)} · Cash out ${fmt.money(n.cashOut)}${n.groupOutstanding !== undefined ? `\nGroup due remaining ${fmt.money(n.groupOutstanding)}` : ''}`}</title>
            <rect width={nodeW} height={nodeH} rx="12" fill={n.pending ? '#FFF7ED' : 'white'} stroke={n.pending ? '#FDBA74' : '#D1D5DB'} strokeDasharray={n.pending ? '5 3' : ''} />
            <text x="12" y="20" fontSize="12.5" fontWeight="600" fill="#111827">
              {trunc(n.label, 26)}
            </text>
            <text x="12" y="36" fontSize="10.5" fill="#4B5563">
              {n.cashIn > 0 ? `In ${fmt.money(n.cashIn)}` : ''}
              {n.cashIn > 0 && n.cashOut > 0 ? ' · ' : ''}
              {n.cashOut > 0 ? `Out ${fmt.money(n.cashOut)}` : ''}
            </text>
            <text x="12" y="52" fontSize="10" fill="#6B7280">
              {badges.slice(0, 2).map((b, i) => (
                <tspan key={b.t} fill={b.c} dx={i ? 8 : 0}>
                  {b.t}
                </tspan>
              ))}
              {n.groupOutstanding !== undefined && !badges.length ? <tspan fill="#B91C1C">Group due {fmt.money(n.groupOutstanding)}</tspan> : null}
            </text>
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Party relationship: parties around Company Cash                     */
/* ------------------------------------------------------------------ */

export function RelationshipDiagram({ flow, books, parties, title = 'Party relationships', onNodeClick, onEdgeClick, filterLine }) {
  const { fmt } = useFinance();
  const nodes = parties.map((p) => {
    const s = books.parties.get(p.id);
    const n = flow.nodes.find((x) => x.partyId === p.id);
    return {
      id: `party:${p.id}`,
      partyId: p.id,
      label: p.name,
      cashIn: n?.cashIn || 0,
      cashOut: n?.cashOut || 0,
      due: Math.max(s?.contribution.outstanding || 0, 0),
      adv: Math.max(s?.advance.outstanding || 0, 0),
      credit: s?.totalCredit || 0,
    };
  });
  const pools = flow.nodes.filter((n) => n.groupId);
  const all = [...nodes, ...pools.map((g) => ({ ...g, pool: true }))];
  if (!all.length) return <ChartEmpty>No parties to show.</ChartEmpty>;
  const W = 900;
  const H = Math.max(560, Math.min(1100, 300 + all.length * 18));
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) / 2 - 80;
  const maxFlow = Math.max(...all.map((n) => n.cashIn + n.cashOut), 1);
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption="Line colour: green = money mostly received from the party, red = money mostly paid to the party, grey = no cash yet. Ring: red = owes contribution, orange = advance outstanding, purple = holds credit.">
      <ArrowDefs />
      {all.map((n, i) => {
        const a = (i / all.length) * Math.PI * 2 - Math.PI / 2;
        const x = cx + R * Math.cos(a);
        const y = cy + R * Math.sin(a);
        const total = n.cashIn + n.cashOut;
        const color = total === 0 ? '#9CA3AF' : n.cashIn >= n.cashOut ? FLOW_STYLES.contribution.color : FLOW_STYLES.advance.color;
        const ring = n.due > 0 ? '#B91C1C' : n.adv > 0 ? '#C2410C' : n.credit > 0 ? '#6D28D9' : n.pool ? '#C2410C' : '#D1D5DB';
        const r = 16 + (total / maxFlow) * 10;
        return (
          <g key={n.id}>
            <g data-clickable className="cursor-pointer" onClick={() => onEdgeClick && onEdgeClick(n)}>
              <title>{`${n.label}: received ${fmt.money(n.cashIn)}, paid ${fmt.money(n.cashOut)}. Click for records.`}</title>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="transparent" strokeWidth="12" />
              <line x1={cx} y1={cy} x2={x} y2={y} stroke={color} strokeWidth={1 + (total / maxFlow) * 5} opacity="0.7" strokeDasharray={n.pool ? '5 4' : ''} />
            </g>
            <g data-clickable className="cursor-pointer" onClick={() => onNodeClick && onNodeClick(n)}>
              <title>{`${n.label}\nContribution due ${fmt.money(n.due || 0)}\nAdvance outstanding ${fmt.money(n.adv || 0)}\nCredit ${fmt.money(n.credit || 0)}`}</title>
              <circle cx={x} cy={y} r={r} fill="white" stroke={ring} strokeWidth="3" />
              <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill="#111827">
                {trunc(n.label, 3).toUpperCase()}
              </text>
              <text x={x} y={y + r + 14} textAnchor="middle" fontSize="10.5" fill="#374151">
                {trunc(n.label, 18)}
              </text>
            </g>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="58" fill="#0F3D2E" />
      <text x={cx} y={cy - 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="white">
        Company Cash
      </text>
      <text x={cx} y={cy + 14} textAnchor="middle" fontSize="11" fill="#D1FAE5">
        {fmt.money(books.totals.currentCash)}
      </text>
    </DiagramFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Sankey                                                              */
/* ------------------------------------------------------------------ */

export function SankeyDiagram({ data, title = 'Sankey money flow', onLinkClick, filterLine }) {
  const { fmt } = useFinance();
  const [hover, setHover] = useState(null);
  if (!data.sources.length && !data.targets.length) return <ChartEmpty>No cash moved for the selected filters.</ChartEmpty>;
  const W = 1000;
  const totalL = data.sources.reduce((a, s) => a + s.amount, 0);
  const totalR = data.targets.reduce((a, s) => a + s.amount, 0);
  const total = Math.max(totalL, totalR, 1);
  const n = Math.max(data.sources.length, data.targets.length);
  const gap = 10;
  const H = Math.max(380, n * 34 + 80);
  const usable = H - 60 - gap * (n - 1);
  const scale = usable / total;
  const colW = 16;
  const lx = 210;
  const rx = W - 210 - colW;
  const cxL = W / 2 - 40;
  const cxR = W / 2 + 40;
  const centerH = Math.max(totalL, totalR) * scale;
  const cTop = (H - centerH) / 2;

  const lay = (list) => {
    const heights = list.map((s) => Math.max(2, s.amount * scale));
    const used = heights.reduce((a, b) => a + b, 0) + gap * (list.length - 1);
    let y = (H - used) / 2;
    return list.map((s, i) => {
      const out = { ...s, y, h: heights[i] };
      y += heights[i] + gap;
      return out;
    });
  };
  const L = lay(data.sources);
  const R = lay(data.targets);
  let cl = cTop;
  let cr = cTop;
  const colorOf = (s) => (s.flow === 'opening' ? '#6B7280' : s.flow === 'closing' ? '#0F3D2E' : FLOW_STYLES[s.flow]?.color || '#6B7280');

  const band = (x1, y1, h1, x2, y2, h2) => {
    const mx = (x1 + x2) / 2;
    return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2} L${x2},${y2 + h2} C${mx},${y2 + h2} ${mx},${y1 + h1} ${x1},${y1 + h1} Z`;
  };

  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={`Left side adds up to ${fmt.money(totalL)} (cash received${data.opening ? ' plus opening cash' : ''}); right side adds up to ${fmt.money(totalR)} (cash paid${data.closing > 0 ? ' plus cash still in hand' : ''}). Unallocated group receipts appear as the group, not as invented member amounts.`}>
      {L.map((s) => {
        const h = s.amount * scale;
        const d = band(lx + colW, s.y, s.h, cxL, cl, h);
        cl += h;
        const c = colorOf(s);
        const dim = hover && hover !== s.id;
        return (
          <g key={s.id} data-clickable className="cursor-pointer" opacity={dim ? 0.25 : 1} onMouseEnter={() => setHover(s.id)} onMouseLeave={() => setHover(null)} onClick={() => onLinkClick && onLinkClick(s)}>
            <title>{`${s.label} → Company Cash: ${fmt.money(s.amount)}`}</title>
            <path d={d} fill={c} opacity="0.35" />
            <rect x={lx} y={s.y} width={colW} height={s.h} fill={c} rx="2" />
            <text x={lx - 8} y={s.y + s.h / 2 + 4} textAnchor="end" fontSize="11" fill="#111827">
              {trunc(s.label, 22)} · {fmt.money(s.amount)}
            </text>
          </g>
        );
      })}
      <rect x={cxL} y={cTop} width={cxR - cxL} height={centerH} fill="#0F3D2E" rx="6" />
      <text x={W / 2} y={cTop - 10} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0F3D2E">
        Company Cash
      </text>
      {R.map((t) => {
        const h = t.amount * scale;
        const d = band(cxR, cr, h, rx, t.y, t.h);
        cr += h;
        const c = colorOf(t);
        const dim = hover && hover !== t.id;
        return (
          <g key={t.id} data-clickable className="cursor-pointer" opacity={dim ? 0.25 : 1} onMouseEnter={() => setHover(t.id)} onMouseLeave={() => setHover(null)} onClick={() => onLinkClick && onLinkClick(t)}>
            <title>{`Company Cash → ${t.label}: ${fmt.money(t.amount)}`}</title>
            <path d={d} fill={c} opacity="0.35" />
            <rect x={rx} y={t.y} width={colW} height={t.h} fill={c} rx="2" />
            <text x={rx + colW + 8} y={t.y + t.h / 2 + 4} fontSize="11" fill="#111827">
              {trunc(t.label, 22)} · {fmt.money(t.amount)}
            </text>
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Waterfall                                                           */
/* ------------------------------------------------------------------ */

export function WaterfallDiagram({ data, title = 'Cash balance waterfall', onBarClick, filterLine, labelFor = (b) => b.label }) {
  const { fmt } = useFinance();
  if (data.bars.length <= 2 && data.opening === 0 && data.closing === 0) return <ChartEmpty>No cash moved for the selected period.</ChartEmpty>;
  const bw = 46;
  const gap = 16;
  const W = Math.max(640, data.bars.length * (bw + gap) + 100);
  const H = 360;
  const pad = { l: 64, t: 24, b: 60 };
  const values = data.bars.flatMap((b) => [b.start, b.end]);
  const max = Math.max(...values, 1);
  const min = Math.min(0, ...values);
  const sy = (v) => pad.t + (1 - (v - min) / (max - min || 1)) * (H - pad.t - pad.b);
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption="Opening cash, plus each receipt (green), minus each payment (red), gives closing cash. Click a bar to see its vouchers.">
      <line x1={pad.l} x2={W - 10} y1={sy(0)} y2={sy(0)} stroke="#9CA3AF" />
      {data.bars.map((b, i) => {
        const x = pad.l + i * (bw + gap);
        const top = sy(Math.max(b.start, b.end));
        const h = Math.max(2, Math.abs(sy(b.start) - sy(b.end)));
        const color = b.kind === 'in' ? '#047857' : b.kind === 'out' ? '#B91C1C' : '#0F3D2E';
        const next = data.bars[i + 1];
        return (
          <g key={b.id}>
            {next && <line x1={x + bw} x2={x + bw + gap} y1={sy(b.end)} y2={sy(b.end)} stroke="#9CA3AF" strokeDasharray="3 3" />}
            <g data-clickable className={b.txIds.length ? 'cursor-pointer' : ''} onClick={() => b.txIds.length && onBarClick && onBarClick(b)}>
              <title>{`${labelFor(b)}: ${b.kind === 'in' ? '+' : b.kind === 'out' ? '−' : ''}${fmt.money(b.amount)}${b.kind !== 'total' ? `\nBalance after: ${fmt.money(b.end)}` : ''}`}</title>
              <rect x={x} y={top} width={bw} height={h} rx="4" fill={color} opacity={b.kind === 'total' ? 1 : 0.85} />
              <text x={x + bw / 2} y={top - 6} textAnchor="middle" fontSize="10" fontWeight="600" fill={color}>
                {b.kind === 'in' ? '+' : b.kind === 'out' ? '−' : ''}
                {fmt.money(b.amount)}
              </text>
              <text x={x + bw / 2} y={H - pad.b + 16} textAnchor="end" fontSize="10" fill="#4B5563" transform={`rotate(-35 ${x + bw / 2} ${H - pad.b + 16})`}>
                {trunc(labelFor(b), 14)}
              </text>
            </g>
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Step flows: contribution, advance, settlement                       */
/* ------------------------------------------------------------------ */

/**
 * steps: [{ label, amount, op: 'start' | 'add' | 'sub' | 'total', tone, txIds?, note? }]
 * branch: optional [{ label, amount, tone, note }] shown separately (credits),
 * never folded into the main total.
 */
export function StepFlowDiagram({ title, steps, branch = [], onStepClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const boxW = 168;
  const boxH = 70;
  const gap = 44;
  const W = Math.max(720, steps.length * (boxW + gap) + 40);
  const H = branch.length ? 300 : 170;
  const tones = { in: '#047857', out: '#B91C1C', pending: '#C2410C', credit: '#6D28D9', neutral: '#374151', brand: '#0F3D2E' };
  const sign = (op) => (op === 'add' ? '+ ' : op === 'sub' ? '− ' : op === 'total' ? '= ' : '');
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={caption} minHeight={180}>
      <ArrowDefs />
      {steps.map((s, i) => {
        const x = 20 + i * (boxW + gap);
        const y = 30;
        const c = tones[s.tone] || tones.neutral;
        return (
          <g key={s.label}>
            {i > 0 && <line x1={x - gap + 4} y1={y + boxH / 2} x2={x - 6} y2={y + boxH / 2} stroke="#6B7280" strokeWidth="1.5" markerEnd="url(#arrow-neutral)" />}
            <g data-clickable className={s.txIds?.length ? 'cursor-pointer' : ''} onClick={() => s.txIds?.length && onStepClick && onStepClick(s)}>
              <title>{`${s.label}: ${fmt.money(s.amount)}${s.note ? `\n${s.note}` : ''}`}</title>
              <rect x={x} y={y} width={boxW} height={boxH} rx="12" fill={s.op === 'total' ? c : 'white'} stroke={c} strokeWidth="1.5" />
              <text x={x + 12} y={y + 24} fontSize="11.5" fill={s.op === 'total' ? 'white' : '#4B5563'}>
                {trunc(s.label, 24)}
              </text>
              <text x={x + 12} y={y + 50} fontSize="17" fontWeight="700" fill={s.op === 'total' ? 'white' : c}>
                {sign(s.op)}
                {fmt.money(s.amount)}
              </text>
            </g>
          </g>
        );
      })}
      {branch.map((b, i) => {
        const anchorIdx = b.from ?? 1;
        const ax = 20 + anchorIdx * (boxW + gap) + boxW / 2;
        const x = 20 + (anchorIdx + i) * (boxW + gap);
        const y = 170;
        const c = tones[b.tone] || tones.credit;
        return (
          <g key={b.label}>
            <path d={`M${ax},100 C${ax},140 ${x + boxW / 2},130 ${x + boxW / 2},${y - 4}`} fill="none" stroke={c} strokeWidth="1.5" strokeDasharray="5 4" markerEnd="url(#arrow-refund)" />
            <g data-clickable className={b.txIds?.length ? 'cursor-pointer' : ''} onClick={() => b.txIds?.length && onStepClick && onStepClick(b)}>
              <title>{`${b.label}: ${fmt.money(b.amount)}${b.note ? `\n${b.note}` : ''}`}</title>
              <rect x={x} y={y} width={boxW} height={boxH} rx="12" fill="#F5F3FF" stroke={c} strokeWidth="1.5" strokeDasharray="5 3" />
              <text x={x + 12} y={y + 24} fontSize="11.5" fill="#5B21B6">
                {trunc(b.label, 24)}
              </text>
              <text x={x + 12} y={y + 50} fontSize="17" fontWeight="700" fill={c}>
                {fmt.money(b.amount)}
              </text>
            </g>
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline                                                            */
/* ------------------------------------------------------------------ */

export function TimelineDiagram({ events, title = 'Transaction timeline', onEventClick, filterLine, limit = 200 }) {
  const { fmt } = useFinance();
  if (!events.length) return <ChartEmpty>No transactions for the selected filters.</ChartEmpty>;
  const list = events.slice(-limit);
  const rowH = 46;
  const W = 900;
  const H = list.length * rowH + 30;
  const lineX = 120;
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} minHeight={Math.min(H, 420)} caption={events.length > limit ? `Showing the latest ${limit} of ${events.length} records. Narrow the dates to see earlier ones.` : undefined}>
      <line x1={lineX} y1="10" x2={lineX} y2={H - 10} stroke="#E5E7EB" strokeWidth="2" />
      {list.map((e, i) => {
        const y = 24 + i * rowH;
        const color = e.direction === 'in' ? '#047857' : e.direction === 'out' ? '#B91C1C' : e.kind === 'adjustment' ? '#6D28D9' : '#1D4ED8';
        const arrow = e.direction === 'in' ? '↓ in' : e.direction === 'out' ? '↑ out' : 'no cash';
        return (
          <g key={e.id} data-clickable className="cursor-pointer" onClick={() => onEventClick && onEventClick(e)} opacity={e.reversed || e.reversal ? 0.55 : 1}>
            <title>{`${e.voucherNo} · ${e.category}\n${e.party}\n${e.description || ''}\nClick for details`}</title>
            <rect x="4" y={y - 16} width={W - 8} height={rowH - 6} fill="transparent" />
            <text x={lineX - 14} y={y} textAnchor="end" fontSize="11" fontWeight="600" fill="#111827">
              {fmt.date(e.date)}
            </text>
            <text x={lineX - 14} y={y + 14} textAnchor="end" fontSize="10" fill="#6B7280">
              {e.time || ''}
            </text>
            <circle cx={lineX} cy={y + 2} r="7" fill="white" stroke={color} strokeWidth="3" />
            <text x={lineX + 18} y={y} fontSize="12" fontWeight="600" fill="#111827">
              {trunc(e.party, 40)}
            </text>
            <text x={lineX + 18} y={y + 15} fontSize="10.5" fill="#4B5563">
              {e.voucherNo} · {e.category} · {trunc(e.description, 50)}
              {e.reversed ? ' · reversed' : ''}
              {e.reversal ? ' · reversal' : ''}
            </text>
            <text x={W - 16} y={y} textAnchor="end" fontSize="13" fontWeight="700" fill={color}>
              {e.direction === 'out' ? '−' : e.direction === 'in' ? '+' : ''}
              {fmt.money(e.amount)}
            </text>
            <text x={W - 16} y={y + 15} textAnchor="end" fontSize="10" fill={color}>
              {arrow}
            </text>
          </g>
        );
      })}
    </DiagramFrame>
  );
}
