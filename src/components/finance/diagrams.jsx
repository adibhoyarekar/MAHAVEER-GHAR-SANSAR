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
        <marker key={key} id={`arrow-${key}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={s.color} />
        </marker>
      ))}
      <marker id="arrow-neutral" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse">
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

function MoneyFlowPicture({ flow, title = 'Money flow', centerLabel = 'Company Cash', onNodeClick, onEdgeClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const [hover, setHover] = useState(null);
  if (!flow.nodes.length) return <ChartEmpty>No cash moved for the selected filters.</ChartEmpty>;

  const left = flow.nodes.filter((n) => n.cashIn >= n.cashOut).sort((a, b) => b.cashIn - a.cashIn);
  const right = flow.nodes.filter((n) => n.cashIn < n.cashOut).sort((a, b) => b.cashOut - a.cashOut);
  const nodeW = 220;
  const gap = 22;
  const lane = 22; // vertical room for each arrow, so labels never touch
  const edgesByNode = new Map();
  for (const e of flow.edges) {
    if (!edgesByNode.has(e.nodeId)) edgesByNode.set(e.nodeId, []);
    edgesByNode.get(e.nodeId).push(e);
  }
  const heightOf = (n) => Math.max(66, 34 + (edgesByNode.get(n.id)?.length || 1) * lane);
  const sideTotal = (list) => list.reduce((a, n) => a + heightOf(n), 0) + Math.max(0, list.length - 1) * gap;
  const sideEdges = (list) => list.reduce((a, n) => a + (edgesByNode.get(n.id)?.length || 0), 0);
  const W = 1000;
  const H = Math.max(380, sideTotal(left) + 70, sideTotal(right) + 70, sideEdges(left) * lane + 120, sideEdges(right) * lane + 120);
  const cx = W / 2;
  const cy = H / 2;
  const cW = 200;
  const cH = Math.max(110, Math.max(sideEdges(left), sideEdges(right)) * lane + 40);
  const pos = new Map();
  const place = (list, x) => {
    let y = (H - sideTotal(list)) / 2;
    list.forEach((n) => {
      const h = heightOf(n);
      pos.set(n.id, { x, y, h });
      y += h + gap;
    });
  };
  place(left, 24);
  place(right, W - 24 - nodeW);
  const maxEdge = Math.max(...flow.edges.map((e) => e.amount), 1);
  // every arrow gets its own slot on the Company Cash box, in the order the parties are listed
  const slot = new Map();
  for (const list of [left, right]) {
    const all = list.flatMap((n) => edgesByNode.get(n.id) || []);
    all.forEach((e, i) => slot.set(e.id, { i, n: all.length }));
  }
  const bez = (t, p0, p1, p2, p3) => {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  };

  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={caption}>
      <ArrowDefs />
      {flow.edges.map((e) => {
        const p = pos.get(e.nodeId);
        if (!p) return null;
        const list = edgesByNode.get(e.nodeId);
        const idx = list.indexOf(e);
        const offset = (idx - (list.length - 1) / 2) * lane;
        const onLeft = p.x < cx;
        const nx = onLeft ? p.x + nodeW : p.x;
        const ny = p.y + p.h / 2 + offset;
        const sl = slot.get(e.id);
        const kx = onLeft ? cx - cW / 2 : cx + cW / 2;
        const ky = cy + (sl.i - (sl.n - 1) / 2) * lane;
        const style = FLOW_STYLES[e.flow];
        const [x1, y1, x2, y2] = e.direction === 'in' ? [nx, ny, kx, ky] : [kx, ky, nx, ny];
        const mx = (x1 + x2) / 2;
        const d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
        const width = 1.5 + (e.amount / maxEdge) * 4.5;
        // the label sits close to the party box, where the arrows are furthest apart
        const t = onLeft ? 0.2 : 0.8;
        const lx = bez(t, x1, mx, mx, x2);
        const ly = bez(t, y1, y1, y2, y2);
        const dim = hover && hover !== e.nodeId && hover !== e.id;
        return (
          <g key={e.id} data-clickable opacity={dim ? 0.18 : 1} className="cursor-pointer" onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)} onClick={() => onEdgeClick && onEdgeClick(e)}>
            <title>{`${style.label}: ${fmt.money(e.amount)} — ${e.txIds.length} record(s). Click to open.`}</title>
            <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(width, 14)} />
            <path d={d} fill="none" stroke={style.color} strokeWidth={width} strokeDasharray={style.dash} markerEnd={`url(#arrow-${e.flow})`} opacity="0.85" />
            <AmountLabel x={lx} y={ly} text={fmt.money(e.amount)} color={style.color} />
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
        if (n.contributionOutstanding > 0) badges.push({ t: `Unpaid ${fmt.money(n.contributionOutstanding)}`, c: '#B91C1C' });
        if (n.advanceOutstanding > 0) badges.push({ t: `Advance ${fmt.money(n.advanceOutstanding)}`, c: '#C2410C' });
        if (n.credit > 0) badges.push({ t: `Owed ${fmt.money(n.credit)}`, c: '#6D28D9' });
        if (n.pending) badges.push({ t: 'Split pending', c: '#C2410C' });
        return (
          <g key={n.id} data-clickable transform={`translate(${p.x},${p.y})`} opacity={dim ? 0.3 : 1} className="cursor-pointer" onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onClick={() => onNodeClick && onNodeClick(n)}>
            <title>{`${n.label}\nCash in ${fmt.money(n.cashIn)} · Cash out ${fmt.money(n.cashOut)}${n.groupOutstanding !== undefined ? `\nGroup due remaining ${fmt.money(n.groupOutstanding)}` : ''}`}</title>
            <rect width={nodeW} height={p.h} rx="12" fill={n.pending ? '#FFF7ED' : 'white'} stroke={n.pending ? '#FDBA74' : '#D1D5DB'} strokeDasharray={n.pending ? '5 3' : ''} />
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
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={`Left side adds up to ${fmt.money(totalL)} (cash received${data.opening ? ' plus opening cash' : ''}); right side adds up to ${fmt.money(totalR)} (cash paid${data.closing > 0 ? ' plus cash still in hand' : ''}). Group receipts not yet split appear as the group, not as invented member amounts.`}>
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
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption="Cash at start, plus each receipt (green), minus each payment (red), gives closing cash. Click a bar to see its entries.">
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
function StepFlowPicture({ title, steps, branch = [], onStepClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const perRow = steps.length <= 4 ? steps.length : 3;
  const boxW = 230;
  const boxH = 84;
  const gap = 56;
  const rowGap = 64;
  const rows = Math.ceil(steps.length / perRow);
  const W = perRow * boxW + (perRow - 1) * gap + 56;
  const branchPer = Math.max(1, Math.floor((W - 28 + gap) / (boxW + gap)));
  const branchRows = Math.ceil(branch.length / branchPer);
  const mainBottom = 28 + rows * boxH + (rows - 1) * rowGap;
  const branchTop = mainBottom + rowGap + 20;
  const H = branch.length ? branchTop + branchRows * boxH + (branchRows - 1) * rowGap + 28 : mainBottom + 28;
  const tones = { in: '#047857', out: '#B91C1C', pending: '#C2410C', credit: '#6D28D9', neutral: '#374151', brand: '#0F3D2E' };
  const sign = (op) => (op === 'add' ? '+ ' : op === 'sub' ? '− ' : op === 'total' ? '= ' : '');
  const at = (i) => ({ x: 28 + (i % perRow) * (boxW + gap), y: 28 + Math.floor(i / perRow) * (boxH + rowGap), row: Math.floor(i / perRow) });
  const busY = mainBottom + rowGap / 2 + 10;
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={caption} minHeight={180}>
      <ArrowDefs />
      {steps.map((s, i) => {
        const { x, y } = at(i);
        const c = tones[s.tone] || tones.neutral;
        const prev = i > 0 ? at(i - 1) : null;
        return (
          <g key={s.label}>
            {prev && prev.row === Math.floor(i / perRow) && <line x1={x - gap + 4} y1={y + boxH / 2} x2={x - 6} y2={y + boxH / 2} stroke="#6B7280" strokeWidth="1.8" markerEnd="url(#arrow-neutral)" />}
            {prev && prev.row !== Math.floor(i / perRow) && (
              <path d={`M${prev.x + boxW / 2},${prev.y + boxH} L${prev.x + boxW / 2},${y - rowGap / 2} L${x + boxW / 2},${y - rowGap / 2} L${x + boxW / 2},${y - 6}`} fill="none" stroke="#6B7280" strokeWidth="1.8" markerEnd="url(#arrow-neutral)" />
            )}
            <g data-clickable className={s.txIds?.length ? 'cursor-pointer' : ''} onClick={() => s.txIds?.length && onStepClick && onStepClick(s)}>
              <title>{`${s.label}: ${fmt.money(s.amount)}${s.note ? `\n${s.note}` : ''}`}</title>
              <rect x={x} y={y} width={boxW} height={boxH} rx="12" fill={s.op === 'total' ? c : 'white'} stroke={c} strokeWidth="1.5" />
              <text x={x + 14} y={y + 28} fontSize="13.5" fill={s.op === 'total' ? 'white' : '#4B5563'}>
                {trunc(s.label, 28)}
              </text>
              <text x={x + 14} y={y + 62} fontSize="22" fontWeight="700" fill={s.op === 'total' ? 'white' : c}>
                {sign(s.op)}
                {fmt.money(s.amount)}
              </text>
            </g>
          </g>
        );
      })}
      {branch.map((b, i) => {
        const anchor = at(Math.min(b.from ?? 1, steps.length - 1));
        const ax = anchor.x + boxW / 2;
        const bx = 28 + (i % branchPer) * (boxW + gap);
        const y = branchTop + Math.floor(i / branchPer) * (boxH + rowGap);
        const c = tones[b.tone] || tones.credit;
        const onLastRow = anchor.row === rows - 1;
        const d = onLastRow
          ? `M${ax},${anchor.y + boxH} L${ax},${busY + i * 6} L${bx + boxW / 2},${busY + i * 6} L${bx + boxW / 2},${y - 6}`
          : `M${ax},${anchor.y + boxH} L${ax},${anchor.y + boxH + rowGap / 2} L${W - 14 - i * 6},${anchor.y + boxH + rowGap / 2} L${W - 14 - i * 6},${busY + i * 6} L${bx + boxW / 2},${busY + i * 6} L${bx + boxW / 2},${y - 6}`;
        return (
          <g key={b.label}>
            <path d={d} fill="none" stroke={c} strokeWidth="1.8" strokeDasharray="6 4" markerEnd="url(#arrow-refund)" />
            <g data-clickable className={b.txIds?.length ? 'cursor-pointer' : ''} onClick={() => b.txIds?.length && onStepClick && onStepClick(b)}>
              <title>{`${b.label}: ${fmt.money(b.amount)}${b.note ? `\n${b.note}` : ''}`}</title>
              <rect x={bx} y={y} width={boxW} height={boxH} rx="12" fill="#F5F3FF" stroke={c} strokeWidth="1.5" strokeDasharray="5 3" />
              <text x={bx + 14} y={y + 28} fontSize="13.5" fill="#5B21B6">
                {trunc(b.label, 28)}
              </text>
              <text x={bx + 14} y={y + 62} fontSize="22" fontWeight="700" fill={c}>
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

/* ------------------------------------------------------------------ */
/* Flowcharts: boxes and arrows with a plain-words line in every box   */
/* ------------------------------------------------------------------ */

const FC_TONES = { in: '#047857', out: '#B91C1C', pending: '#C2410C', credit: '#6D28D9', neutral: '#374151', brand: '#0F3D2E', info: '#1D4ED8' };

function wrapText(text, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * nodes: [{ id, col, title, amount?, sub?, tone, dashed?, solid?, raw? }]  (stacked top to bottom inside each column)
 * edges: [{ id, from, to, label?, tone, dashed?, raw? }]
 * columns: optional [{ title }] headings above each column
 */
export function FlowChart({ title, columns = [], nodes, edges = [], onNodeClick, onEdgeClick, filterLine, caption }) {
  const boxW = 210;
  const gapX = 270;
  const lane = 24;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const cols = Math.max(...nodes.map((n) => n.col), 0) + 1;
  // how many arrows leave / enter each box sideways, so the box is tall enough to give each its own lane
  const out = new Map();
  const inn = new Map();
  for (const e of edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b || a.col === b.col) continue;
    out.set(a.id, (out.get(a.id) || 0) + 1);
    inn.set(b.id, (inn.get(b.id) || 0) + 1);
  }
  const lay = nodes.map((n) => {
    const titleLines = wrapText(n.title, 24);
    const subLines = wrapText(n.sub, 30).slice(0, 4);
    const base = 16 + titleLines.length * 17 + (n.amount ? 28 : 0) + subLines.length * 15 + 12;
    const h = Math.max(base, 26 + Math.max(out.get(n.id) || 0, inn.get(n.id) || 0) * lane);
    return { ...n, titleLines, subLines, h };
  });
  const sameCol = new Set(edges.filter((e) => byId.get(e.from)?.col === byId.get(e.to)?.col).map((e) => byId.get(e.from)?.col));
  const gapY = (c) => (sameCol.has(c) ? 52 : 26);
  const colNodes = Array.from({ length: cols }, (_, c) => lay.filter((n) => n.col === c));
  const colH = colNodes.map((list, c) => list.reduce((a, n) => a + n.h, 0) + Math.max(0, list.length - 1) * gapY(c));
  const top = columns.length ? 52 : 24;
  const H = top + Math.max(...colH, 1) + 28;
  const W = cols * boxW + (cols - 1) * gapX + 48;
  const pos = new Map();
  colNodes.forEach((list, c) => {
    let y = top + (Math.max(...colH) - colH[c]) / 2;
    const x = 24 + c * (boxW + gapX);
    for (const n of list) {
      pos.set(n.id, { ...n, x, y });
      y += n.h + gapY(c);
    }
  });
  // lanes along the sides of the boxes
  const sideSlots = new Map();
  const cross = edges.filter((e) => pos.get(e.from) && pos.get(e.to) && pos.get(e.from).col !== pos.get(e.to).col);
  for (const e of cross) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    const ka = `${a.id}:out`;
    const kb = `${b.id}:in`;
    sideSlots.set(ka, [...(sideSlots.get(ka) || []), e.id]);
    sideSlots.set(kb, [...(sideSlots.get(kb) || []), e.id]);
  }
  const slotY = (node, key, id) => {
    const list = sideSlots.get(key) || [];
    const i = list.indexOf(id);
    return node.y + node.h / 2 + (i - (list.length - 1) / 2) * lane;
  };
  // each pair of columns gets its own vertical channels
  const groups = new Map();
  for (const e of cross) {
    const k = `${pos.get(e.from).col}>${pos.get(e.to).col}`;
    groups.set(k, [...(groups.get(k) || []), e]);
  }
  const tonesUsed = [...new Set([...edges.map((e) => e.tone || 'neutral')])];
  return (
    <DiagramFrame title={title} width={W} height={H} filterLine={filterLine} caption={caption} minHeight={200}>
      <defs>
        {tonesUsed.map((t) => (
          <marker key={t} id={`fc-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" fill={FC_TONES[t] || FC_TONES.neutral} />
          </marker>
        ))}
      </defs>
      {columns.map((c, i) => (
        <text key={i} x={24 + i * (boxW + gapX) + boxW / 2} y={28} textAnchor="middle" fontSize="13" fontWeight="600" fill="#6B7280">
          {c.title}
        </text>
      ))}
      {edges.map((e) => {
        const a = pos.get(e.from);
        const b = pos.get(e.to);
        if (!a || !b) return null;
        const color = FC_TONES[e.tone] || FC_TONES.neutral;
        const clickable = onEdgeClick && e.raw;
        let d;
        let lx;
        let ly;
        let anchor = 'start';
        if (a.col === b.col) {
          const down = b.y > a.y;
          const x = a.x + boxW / 2;
          const y1 = down ? a.y + a.h : a.y;
          const y2 = down ? b.y - 3 : b.y + b.h + 3;
          d = `M${x},${y1} L${x},${y2}`;
          lx = x + 12;
          ly = (y1 + y2) / 2 + 4;
        } else {
          const right = b.col > a.col;
          const x1 = right ? a.x + boxW : a.x;
          const x2 = right ? b.x - 3 : b.x + boxW + 3;
          const y1 = slotY(a, `${a.id}:out`, e.id);
          const y2 = slotY(b, `${b.id}:in`, e.id);
          const grp = groups.get(`${a.col}>${b.col}`);
          const k = grp.indexOf(e);
          const n = grp.length;
          const span = gapX - 210;
          const off = 175 + (n > 1 ? (k * span) / (n - 1) : span / 2);
          const mx = right ? x1 + off : x1 - off;
          d = `M${x1},${y1} L${mx},${y1} L${mx},${y2} L${x2},${y2}`;
          lx = right ? x1 + 8 : x1 - 8;
          ly = y1 - 6;
          anchor = right ? 'start' : 'end';
        }
        return (
          <g key={e.id} data-clickable={clickable ? '' : undefined} className={clickable ? 'cursor-pointer' : ''} onClick={() => clickable && onEdgeClick(e.raw)}>
            {e.hint && <title>{e.hint}</title>}
            <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
            <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeDasharray={e.dashed ? '6 4' : undefined} markerEnd={`url(#fc-${e.tone || 'neutral'})`} />
            {e.label && (
              <text x={lx} y={ly} textAnchor={anchor} fontSize="11.5" fontWeight="600" fill={color} stroke="white" strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">
                {e.label}
              </text>
            )}
          </g>
        );
      })}
      {[...pos.values()].map((n) => {
        const c = FC_TONES[n.tone] || FC_TONES.neutral;
        const solid = n.solid;
        const clickable = onNodeClick && n.raw;
        let y = 24;
        return (
          <g key={n.id} data-clickable={clickable ? '' : undefined} className={clickable ? 'cursor-pointer' : ''} transform={`translate(${n.x},${n.y})`} onClick={() => clickable && onNodeClick(n.raw)}>
            <title>{[n.title, n.amount, n.sub].filter(Boolean).join('\n')}</title>
            <rect width={boxW} height={n.h} rx="12" fill={solid ? c : n.dashed ? '#FAF5FF' : 'white'} stroke={c} strokeWidth="1.6" strokeDasharray={n.dashed ? '6 4' : undefined} />
            {n.titleLines.map((t, i) => (
              <text key={`t${i}`} x="14" y={(y += i ? 17 : 0)} fontSize="13.5" fontWeight="600" fill={solid ? 'white' : '#111827'}>
                {t}
              </text>
            ))}
            {n.amount && (
              <text x="14" y={(y += 28)} fontSize="19" fontWeight="700" fill={solid ? 'white' : c}>
                {n.amount}
              </text>
            )}
            {n.subLines.map((t, i) => (
              <text key={`s${i}`} x="14" y={(y += i || n.amount || n.titleLines.length ? 15 + (i ? 0 : 3) : 0)} fontSize="11.5" fill={solid ? 'rgba(255,255,255,0.85)' : '#4B5563'}>
                {t}
              </text>
            ))}
          </g>
        );
      })}
    </DiagramFrame>
  );
}

/** Company Cash flowchart: who paid us -> Company Cash -> who we paid. */
function MoneyFlowChart({ flow, title, centerLabel, onNodeClick, onEdgeClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const nodes = [];
  const edges = [];
  for (const n of flow.nodes) {
    if (n.cashIn > 0) nodes.push({ id: `${n.id}:in`, col: 0, title: n.label, amount: fmt.money(n.cashIn), sub: n.pending ? 'Group money, not yet split among parties' : 'Paid cash to the company', tone: 'in', dashed: n.pending, raw: n });
    if (n.cashOut > 0) nodes.push({ id: `${n.id}:out`, col: 2, title: n.label, amount: fmt.money(n.cashOut), sub: 'Company paid cash to this side', tone: 'out', raw: n });
  }
  nodes.push({
    id: 'company',
    col: 1,
    title: centerLabel,
    amount: fmt.money(flow.totalIn - flow.totalOut),
    sub: `Cash received ${fmt.money(flow.totalIn)} minus cash paid ${fmt.money(flow.totalOut)} = cash left`,
    tone: 'brand',
    solid: true,
  });
  for (const e of flow.edges) {
    const style = FLOW_STYLES[e.flow];
    const id = `${e.nodeId}:${e.direction === 'in' ? 'in' : 'out'}`;
    edges.push({
      id: e.id,
      from: e.direction === 'in' ? id : 'company',
      to: e.direction === 'in' ? 'company' : id,
      label: `${style.label} ${fmt.money(e.amount)}`,
      tone: e.direction === 'in' ? 'in' : 'out',
      dashed: !!style.dash,
      raw: e,
      hint: `${style.label}: ${fmt.money(e.amount)} — ${e.txIds.length} record(s). Click to open.`,
    });
  }
  return (
    <FlowChart
      title={title}
      columns={[{ title: 'Money came from' }, { title: centerLabel }, { title: 'Money went to' }]}
      nodes={nodes}
      edges={edges}
      onNodeClick={(n) => onNodeClick && onNodeClick(n)}
      onEdgeClick={(e) => onEdgeClick && onEdgeClick(e)}
      filterLine={filterLine}
      caption={caption || 'Read left to right. Green arrows bring cash in, red arrows take cash out. Click a box or an arrow to see the records behind it.'}
    />
  );
}

const STEP_HELP = {
  start: 'This is where the count begins.',
  add: 'This is added on top.',
  sub: 'This is taken off.',
  total: 'This is the result.',
};
const OP_WORD = { add: 'plus', sub: 'minus', total: 'gives' };

/** Step-by-step flowchart for contribution, advance and settle-up. */
function StepFlowChart({ title, steps, branch, onStepClick, filterLine, caption }) {
  const { fmt } = useFinance();
  const nodes = steps.map((s, i) => ({ id: `s${i}`, col: 0, title: s.label, amount: fmt.money(s.amount), sub: s.note || STEP_HELP[s.op] || '', tone: s.tone === 'brand' ? 'brand' : s.tone || 'neutral', solid: s.op === 'total', raw: s.txIds?.length ? s : null }));
  const edges = steps.slice(1).map((s, i) => ({ id: `e${i}`, from: `s${i}`, to: `s${i + 1}`, label: OP_WORD[s.op] || 'then', tone: 'neutral' }));
  const extra = branch.length ? [] : null;
  const all = [...nodes];
  const allEdges = [...edges];
  if (extra) {
    branch.forEach((b, i) => {
      all.push({ id: `b${i}`, col: 1, title: b.label, amount: fmt.money(b.amount), sub: b.note || 'Kept apart. It is never mixed into the total on the left.', tone: b.tone || 'credit', dashed: true, raw: b.txIds?.length ? b : null });
      allEdges.push({ id: `be${i}`, from: `s${Math.min(b.from ?? 1, steps.length - 1)}`, to: `b${i}`, label: 'extra', tone: b.tone || 'credit', dashed: true });
    });
  }
  return (
    <FlowChart
      title={title}
      columns={branch.length ? [{ title: 'Main steps' }, { title: 'Kept separate' }] : []}
      nodes={all}
      edges={allEdges}
      onNodeClick={(s) => onStepClick && onStepClick(s)}
      filterLine={filterLine}
      caption={caption || 'Follow the arrows from top to bottom. Each box says what the amount means in plain words.'}
    />
  );
}

function ViewToggle({ value, onChange }) {
  const opts = [['chart', 'Flowchart'], ['picture', 'Picture']];
  return (
    <div className="mb-3 inline-flex rounded-lg bg-[#F3F4F6] p-0.5" role="tablist" aria-label="Diagram style">
      {opts.map(([id, label]) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)} className={`rounded-md px-3 py-1 text-[12.5px] font-medium ${value === id ? 'bg-white text-[#0F3D2E] shadow-sm' : 'text-[#4B5563]'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function MoneyFlowDiagram(props) {
  const [view, setView] = useState('chart');
  if (!props.flow.nodes.length) return <ChartEmpty>No cash moved for the selected filters.</ChartEmpty>;
  const centerLabel = props.centerLabel || 'Company Cash';
  return (
    <div>
      <ViewToggle value={view} onChange={setView} />
      {view === 'chart' ? <MoneyFlowChart {...props} title={props.title || 'Money flow'} centerLabel={centerLabel} /> : <MoneyFlowPicture {...props} />}
    </div>
  );
}

export function StepFlowDiagram(props) {
  const [view, setView] = useState('chart');
  return (
    <div>
      <ViewToggle value={view} onChange={setView} />
      {view === 'chart' ? <StepFlowChart {...props} branch={props.branch || []} /> : <StepFlowPicture {...props} />}
    </div>
  );
}
