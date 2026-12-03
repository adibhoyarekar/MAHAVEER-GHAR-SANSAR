/**
 * Minimal .xlsx / .csv reader. The app writes workbooks by hand rather than
 * pulling in a spreadsheet library, so it reads them by hand too: unzip the
 * package, pull the first worksheet and the shared-string table, and hand
 * back plain rows of strings.
 */

function findEndOfCentralDirectory(view) {
  for (let i = view.byteLength - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) return i;
  }
  throw new Error('Not a valid .xlsx file (no zip directory found).');
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error(
      'This browser cannot read compressed .xlsx files. Save the sheet as CSV and import that instead.'
    );
  }
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const eocd = findEndOfCentralDirectory(view);
  const entryCount = view.getUint16(eocd + 10, true);
  let pointer = view.getUint32(eocd + 16, true);

  const decoder = new TextDecoder();
  const files = new Map();

  for (let i = 0; i < entryCount; i += 1) {
    if (view.getUint32(pointer, true) !== 0x02014b50) break;
    const method = view.getUint16(pointer + 10, true);
    const compressedSize = view.getUint32(pointer + 20, true);
    const nameLength = view.getUint16(pointer + 28, true);
    const extraLength = view.getUint16(pointer + 30, true);
    const commentLength = view.getUint16(pointer + 32, true);
    const localOffset = view.getUint32(pointer + 42, true);
    const name = decoder.decode(
      bytes.subarray(pointer + 46, pointer + 46 + nameLength)
    );

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const raw = bytes.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) {
      files.set(name, decoder.decode(raw));
    } else if (method === 8) {
      files.set(name, decoder.decode(await inflateRaw(raw)));
    }

    pointer += 46 + nameLength + extraLength + commentLength;
  }

  return files;
}

function columnIndexFromRef(ref) {
  const letters = (ref.match(/^[A-Z]+/) || ['A'])[0];
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  return Array.from(doc.getElementsByTagName('si')).map((si) =>
    Array.from(si.getElementsByTagName('t'))
      .map((t) => t.textContent || '')
      .join('')
  );
}

function parseSheet(xml, sharedStrings) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const rows = [];

  Array.from(doc.getElementsByTagName('row')).forEach((rowEl) => {
    const cells = [];
    Array.from(rowEl.getElementsByTagName('c')).forEach((cellEl) => {
      const ref = cellEl.getAttribute('r') || '';
      const type = cellEl.getAttribute('t');
      const index = ref ? columnIndexFromRef(ref) : cells.length;

      let value = '';
      if (type === 'inlineStr') {
        value = Array.from(cellEl.getElementsByTagName('t'))
          .map((t) => t.textContent || '')
          .join('');
      } else {
        const v = cellEl.getElementsByTagName('v')[0];
        const raw = v ? v.textContent || '' : '';
        value = type === 's' ? (sharedStrings[Number(raw)] ?? '') : raw;
      }

      while (cells.length < index) cells.push('');
      cells[index] = value.trim();
    });
    rows.push(cells);
  });

  return rows;
}

/** Splits one CSV line, honouring quoted fields and escaped quotes. */
function splitCsvLine(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsv(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map(splitCsvLine);
}

function normalizeHeader(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Picks the header row. Exports written by this app carry a title and filter
 * block above the real headers, so the row matching the most expected column
 * names wins; failing that, the first non-empty row.
 */
function findHeaderRow(grid, expectedHeaders = []) {
  const wanted = new Set(expectedHeaders.map(normalizeHeader));
  let best = -1;
  let bestScore = 0;

  grid.slice(0, 15).forEach((row, index) => {
    const score = row.filter(
      (cell) => cell && wanted.has(normalizeHeader(cell))
    ).length;
    if (score > bestScore) {
      bestScore = score;
      best = index;
    }
  });

  if (bestScore >= 2) return best;
  return grid.findIndex((row) => row.some((cell) => cell && cell.trim() !== ''));
}

/**
 * Reads a user-supplied .xlsx or .csv File into `{ headers, rows }`, where
 * each row is an object keyed by the header text of its column.
 */
export async function readSpreadsheetFile(file, expectedHeaders = []) {
  const name = (file.name || '').toLowerCase();
  let grid;

  if (name.endsWith('.csv') || file.type === 'text/csv') {
    grid = parseCsv(await file.text());
  } else if (name.endsWith('.xlsx')) {
    const files = await unzip(await file.arrayBuffer());
    const sheetName =
      [...files.keys()].find((key) => /^xl\/worksheets\/sheet1\.xml$/.test(key)) ||
      [...files.keys()].find((key) => key.startsWith('xl/worksheets/'));
    if (!sheetName) throw new Error('No worksheet found in the workbook.');
    grid = parseSheet(
      files.get(sheetName),
      parseSharedStrings(files.get('xl/sharedStrings.xml'))
    );
  } else {
    throw new Error('Unsupported file. Choose a .xlsx or .csv file.');
  }

  const headerIndex = findHeaderRow(grid, expectedHeaders);
  if (headerIndex === -1) throw new Error('The file is empty.');

  const headers = grid[headerIndex].map((cell) => cell.trim());
  const rows = grid
    .slice(headerIndex + 1)
    .filter((cells) => cells.some((cell) => cell && cell.trim() !== ''))
    .map((cells) => {
      const record = {};
      headers.forEach((header, index) => {
        if (header) record[header] = (cells[index] ?? '').trim();
      });
      return record;
    });

  return { headers, rows };
}
