/**
 * Excel, CSV, PDF and Print output for any table on screen. Every export
 * receives the rows the screen is currently showing (after filters), so
 * what is downloaded matches what was seen.
 *
 * A "table" is { title, columns: [{ label, align }], rows: [[cell, ...]],
 * summary?: [[label, value]] }. Cells are plain strings or numbers.
 */

import { buildMultiSheetXlsx, downloadBytes } from '../utils/exportExcel.js';
import { buildPdf } from './pdf.js';

function stamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

export function slug(text) {
  return String(text || 'export').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'export';
}

export function companyLines(settings = {}) {
  const lines = [settings.businessName || 'Company'];
  const second = [settings.city, settings.state].filter(Boolean).join(', ');
  const ids = [settings.gstin ? `GSTIN ${settings.gstin}` : '', settings.pan ? `PAN ${settings.pan}` : ''].filter(Boolean).join('  ');
  if (second || ids) lines.push([second, ids].filter(Boolean).join('  ·  '));
  return lines;
}

/** Excel: one sheet per table, with the company and filter lines on top. */
export function exportExcel(fileTitle, tables, { settings, filterLine } = {}) {
  const sheets = tables.map((t) => {
    const rows = [];
    const bold = [];
    rows.push([settings?.businessName || 'Company']);
    bold.push(0);
    rows.push([t.title]);
    bold.push(1);
    if (filterLine) rows.push([filterLine]);
    rows.push([]);
    if (t.summary && t.summary.length) {
      for (const [label, value] of t.summary) rows.push([label, value]);
      rows.push([]);
    }
    bold.push(rows.length);
    rows.push(t.columns.map((c) => c.label));
    for (const r of t.rows) rows.push(r.map((cell) => (typeof cell === 'number' ? cell : cell ?? '')));
    if (t.totalRow) {
      bold.push(rows.length);
      rows.push(t.totalRow);
    }
    return {
      name: t.sheetName || t.title,
      rows,
      boldRows: bold,
      colWidths: t.columns.map((c, i) => Math.min(48, Math.max(12, c.label.length + 2, ...t.rows.slice(0, 100).map((r) => String(r[i] ?? '').length + 2)))),
    };
  });
  const bytes = buildMultiSheetXlsx(sheets);
  downloadBytes(bytes, `${slug(fileTitle)}-${stamp()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

function csvCell(value) {
  const s = String(value ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV: one file for the first table (CSV has no sheets). */
export function exportCsv(fileTitle, table) {
  const lines = [table.columns.map((c) => csvCell(c.label)).join(',')];
  for (const r of table.rows) lines.push(r.map(csvCell).join(','));
  if (table.totalRow) lines.push(table.totalRow.map(csvCell).join(','));
  const bytes = new TextEncoder().encode(`﻿${lines.join('\r\n')}`);
  downloadBytes(bytes, `${slug(fileTitle)}-${stamp()}.csv`, 'text/csv;charset=utf-8');
}

/** PDF: every table as a section, company details in the header. */
export function exportPdf(fileTitle, tables, { settings, filterLine, generatedBy, images = [] } = {}) {
  const bytes = buildPdf({
    title: fileTitle,
    subtitle: filterLine,
    company: companyLines(settings),
    generatedBy,
    sections: [
      ...images.map((img) => ({ heading: img.heading, image: img })),
      ...tables.map((t) => ({
        heading: tables.length > 1 || t.title !== fileTitle ? t.title : '',
        columns: t.columns,
        rows: t.totalRow ? [...t.rows, t.totalRow] : t.rows,
        boldRows: t.totalRow ? [t.rows.length] : [],
        summary: t.summary,
      })),
    ],
  });
  downloadBytes(bytes, `${slug(fileTitle)}-${stamp()}.pdf`, 'application/pdf');
}

function htmlEscape(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

/** Print: opens a clean printable page with the same tables. */
export function printTables(fileTitle, tables, { settings, filterLine, generatedBy } = {}) {
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) return false;
  const company = companyLines(settings);
  const body = tables
    .map(
      (t) => `
      <h2>${htmlEscape(t.title)}</h2>
      ${t.summary && t.summary.length ? `<div class="sum">${t.summary.map(([l, v]) => `<div><span>${htmlEscape(l)}</span><b>${htmlEscape(v)}</b></div>`).join('')}</div>` : ''}
      <table><thead><tr>${t.columns.map((c) => `<th class="${c.align === 'right' ? 'r' : ''}">${htmlEscape(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${t.rows.length ? t.rows.map((r) => `<tr>${r.map((cell, i) => `<td class="${t.columns[i]?.align === 'right' ? 'r' : ''}">${htmlEscape(cell)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${t.columns.length}">No records for the selected filters.</td></tr>`}
      ${t.totalRow ? `<tr class="tot">${t.totalRow.map((cell, i) => `<td class="${t.columns[i]?.align === 'right' ? 'r' : ''}">${htmlEscape(cell)}</td>`).join('')}</tr>` : ''}
      </tbody></table>`
    )
    .join('');
  win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${htmlEscape(fileTitle)}</title>
  <style>
    body{font:12px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#111827;margin:28px}
    header{display:flex;justify-content:space-between;border-bottom:1px solid #9CA3AF;padding-bottom:8px;margin-bottom:12px}
    h1{font-size:18px;margin:0} h2{font-size:14px;margin:18px 0 8px}
    .co{text-align:right} .co b{display:block;font-size:13px}
    table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #E5E7EB;padding:5px 6px;text-align:left;vertical-align:top}
    th{background:#F3F4F6;font-weight:600} .r{text-align:right;font-variant-numeric:tabular-nums} .tot td{font-weight:700;border-top:1px solid #9CA3AF}
    .sum{display:flex;flex-wrap:wrap;gap:18px;margin-bottom:10px} .sum span{display:block;color:#6B7280;font-size:11px}
    footer{margin-top:18px;color:#6B7280;font-size:10px}
    @media print{body{margin:10mm} a{display:none}}
  </style></head><body>
  <header><div><h1>${htmlEscape(fileTitle)}</h1>${filterLine ? `<div>${htmlEscape(filterLine)}</div>` : ''}</div>
  <div class="co"><b>${htmlEscape(company[0])}</b>${company[1] ? htmlEscape(company[1]) : ''}</div></header>
  ${body}
  <footer>Printed ${htmlEscape(new Date().toLocaleString('en-IN'))}${generatedBy ? ` by ${htmlEscape(generatedBy)}` : ''}</footer>
  <script>window.onload=function(){window.print()}</script>
  </body></html>`);
  win.document.close();
  return true;
}
