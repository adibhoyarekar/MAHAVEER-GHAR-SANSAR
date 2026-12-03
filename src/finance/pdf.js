/**
 * A small PDF writer: titled, paginated tables and full-page images, with
 * no third-party library. Uses the built-in Helvetica font, which has no ₹
 * glyph, so amounts are written as "Rs.".
 */

const A4_LANDSCAPE = { w: 842, h: 595 };

function esc(text) {
  return String(text ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/[−–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

// Approximate Helvetica widths (per 1000 units) for fitting text in cells.
function textWidth(text, size) {
  let units = 0;
  for (const ch of String(text)) {
    if ('il.,:;|!\'`'.includes(ch)) units += 278;
    else if ('mwMW'.includes(ch)) units += 833;
    else if (ch >= 'A' && ch <= 'Z') units += 667;
    else if (ch === ' ') units += 278;
    else units += 556;
  }
  return (units / 1000) * size;
}

function fit(text, width, size) {
  let s = String(text ?? '');
  if (textWidth(s, size) <= width) return s;
  while (s.length > 1 && textWidth(`${s}...`, size) > width) s = s.slice(0, -1);
  return `${s}...`;
}

/**
 * doc = {
 *   title, subtitle, company: [lines], generatedBy,
 *   sections: [{ heading, columns: [{label, align}], rows: [[...]], summary: [[label, value]] } |
 *              { heading, image: { jpegBytes, width, height } }]
 * }
 */
export function buildPdf(doc) {
  const page = A4_LANDSCAPE;
  const margin = 36;
  const pages = [];
  let ops = [];
  let y = 0;

  const text = (x, yy, s, size = 9, bold = false) => {
    ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${esc(s)}) Tj ET`);
  };
  const line = (x1, y1, x2, y2, gray = 0.8) => {
    ops.push(`${gray} G 0.5 w ${x1} ${y1} m ${x2} ${y2} l S 0 G`);
  };
  const rect = (x, yy, w, h, gray) => {
    ops.push(`${gray} g ${x} ${yy} ${w} ${h} re f 0 g`);
  };

  const images = [];
  const newPage = () => {
    if (ops.length) pages.push({ ops, images: [...pageImages] });
    ops = [];
    pageImages.length = 0;
    y = page.h - margin;
    text(margin, y - 4, doc.title || 'Report', 14, true);
    const right = (doc.company || []).slice(0, 2);
    right.forEach((l, i) => {
      const w = textWidth(l, i === 0 ? 10 : 8);
      text(page.w - margin - w, y - 2 - i * 11, l, i === 0 ? 10 : 8, i === 0);
    });
    y -= 20;
    if (doc.subtitle) {
      text(margin, y, doc.subtitle, 9);
      y -= 14;
    }
    line(margin, y, page.w - margin, y, 0.6);
    y -= 16;
  };
  const pageImages = [];
  const footer = () => {
    // Footers are added after pagination, see below.
  };
  footer();
  newPage();

  for (const section of doc.sections || []) {
    if (section.image) {
      if (y < page.h - margin - 60) newPage();
      if (section.heading) {
        text(margin, y, section.heading, 11, true);
        y -= 16;
      }
      const maxW = page.w - margin * 2;
      const maxH = y - margin - 20;
      const ratio = Math.min(maxW / section.image.width, maxH / section.image.height);
      const w = section.image.width * ratio;
      const h = section.image.height * ratio;
      const name = `Im${images.length + 1}`;
      images.push({ name, ...section.image });
      pageImages.push(name);
      ops.push(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${margin} ${(y - h).toFixed(2)} cm /${name} Do Q`);
      y -= h + 16;
      continue;
    }

    if (y < margin + 60) newPage();
    if (section.heading) {
      text(margin, y, section.heading, 11, true);
      y -= 16;
    }
    if (section.summary && section.summary.length) {
      let x = margin;
      for (const [label, value] of section.summary) {
        const w = Math.max(textWidth(label, 8), textWidth(value, 10)) + 18;
        if (x + w > page.w - margin) {
          x = margin;
          y -= 28;
        }
        text(x, y, label, 8);
        text(x, y - 12, value, 10, true);
        x += w;
      }
      y -= 30;
    }
    if (!section.columns) continue;

    const usable = page.w - margin * 2;
    const natural = section.columns.map((c, i) => {
      const longest = Math.max(textWidth(c.label, 8), ...section.rows.slice(0, 200).map((r) => textWidth(r[i] ?? '', 8)));
      return Math.min(Math.max(longest + 10, 40), 220);
    });
    const total = natural.reduce((a, b) => a + b, 0);
    const widths = natural.map((w) => (w / total) * usable);

    const header = () => {
      rect(margin, y - 4, usable, 16, 0.93);
      let x = margin;
      section.columns.forEach((c, i) => {
        const label = fit(c.label, widths[i] - 8, 8);
        const tx = c.align === 'right' ? x + widths[i] - 4 - textWidth(label, 8) : x + 4;
        text(tx, y, label, 8, true);
        x += widths[i];
      });
      y -= 16;
    };
    header();
    if (!section.rows.length) {
      text(margin + 4, y, 'No records for the selected filters.', 9);
      y -= 14;
    }
    section.rows.forEach((row, ri) => {
      if (y < margin + 24) {
        newPage();
        header();
      }
      const bold = section.boldRows && section.boldRows.includes(ri);
      let x = margin;
      section.columns.forEach((c, i) => {
        const value = fit(row[i] ?? '', widths[i] - 8, 8);
        const tx = c.align === 'right' ? x + widths[i] - 4 - textWidth(value, 8) : x + 4;
        text(tx, y, value, 8, bold);
        x += widths[i];
      });
      line(margin, y - 4, margin + usable, y - 4, 0.9);
      y -= 14;
    });
    y -= 14;
  }
  pages.push({ ops, images: [...pageImages] });

  // Footer on every page.
  const stamp = `Generated ${new Date().toLocaleString('en-IN')}${doc.generatedBy ? ` by ${doc.generatedBy}` : ''}`;
  pages.forEach((p, i) => {
    p.ops.push(`BT /F1 7 Tf ${margin} 20 Td (${esc(stamp)}) Tj ET`);
    const label = `Page ${i + 1} of ${pages.length}`;
    p.ops.push(`BT /F1 7 Tf ${(page.w - margin - textWidth(label, 7)).toFixed(2)} 20 Td (${esc(label)}) Tj ET`);
  });

  return serialize(pages, images, page);
}

function serialize(pages, images, page) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(null);
  const pagesId = addObj(null);
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const boldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const imageIds = {};
  for (const img of images) {
    imageIds[img.name] = addObj({
      dict: `<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.jpegBytes.length} >>`,
      stream: img.jpegBytes,
    });
  }
  const pageIds = [];
  for (const p of pages) {
    const content = p.ops.join('\n');
    const contentId = addObj({ dict: `<< /Length ${encoder.encode(content).length} >>`, stream: content });
    const xobjects = p.images.length ? `/XObject << ${p.images.map((n) => `/${n} ${imageIds[n]} 0 R`).join(' ')} >>` : '';
    pageIds.push(
      addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${page.w} ${page.h}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldId} 0 R >> ${xobjects} >> /Contents ${contentId} 0 R >>`)
    );
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  objects.forEach((obj, i) => {
    offsets[i] = length;
    push(`${i + 1} 0 obj\n`);
    if (typeof obj === 'string') {
      push(obj);
    } else {
      push(obj.dict);
      push('\nstream\n');
      push(obj.stream);
      push('\nendstream');
    }
    push('\nendobj\n');
  });
  const xref = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) push(`${String(off).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`);

  const out = new Uint8Array(length);
  let cursor = 0;
  for (const c of chunks) {
    out.set(c, cursor);
    cursor += c.length;
  }
  return out;
}
