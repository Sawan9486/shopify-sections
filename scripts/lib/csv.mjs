// Minimal RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes.
// Enough for Shopify's product CSV; no runtime dependency.

/**
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = '';
  let quoted = false;
  let i = 0;
  if (text.charCodeAt(0) === 0xfeff) i = 1;
  for (; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') {
      if (field !== '') throw new Error(`Stray quote in unquoted field at row ${rows.length + 1}`);
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (quoted) throw new Error('Unclosed quote at end of file');
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * @param {string} value
 * @returns {string}
 */
function cell(value) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * @param {string[][]} rows
 * @returns {string}
 */
export function stringifyCsv(rows) {
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

/**
 * Rows as objects keyed by the header row.
 * @param {string} text
 * @returns {{ header: string[], records: Record<string, string>[] }}
 */
export function readRecords(text) {
  const [header = [], ...rest] = parseCsv(text);
  const records = rest
    .filter((r) => r.some((v) => v !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])));
  return { header, records };
}
