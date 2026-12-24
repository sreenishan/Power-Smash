// D-168: read an organizer's player list from an Excel (.xlsx), Word (.docx) or CSV/text file, in the browser, with no package and
// without sending the file anywhere. PURE (no DOM), loaded only when a file is picked. The result is the same plain text the owner could
// have pasted (bulk-entries.ts), so it can be read and corrected before anything is added.
//  - .xlsx and .docx are ZIP files with XML inside: the ZIP directory is read here and unpacked with the browser's DecompressionStream.
//  - A list with a heading row uses only the name, partner, seed and event columns; the others (phone, club, ...) are never kept.

/** One sheet of a workbook, one table of a document, or a plain text. */
export interface FilePart {
  name: string;
  rows: string[][];
}

export const ENTRY_FILE_MAX_BYTES = 5_000_000;
/** One unpacked part: a list of 200 players is far below this, a "zip bomb" is not. */
const MAX_UNPACKED = 20_000_000;
const MAX_ROWS = 5_000;

/** A problem the owner can do something about; the message is shown as it is. */
export class EntryFileError extends Error {}

const OLD_FORMAT = 'This is an old Excel or Word file (.xls or .doc), or it has a password. Open it, choose "Save as", pick .xlsx or .docx without a password, and try again.';
const NOT_READABLE = 'This file could not be read. Use an Excel (.xlsx), Word (.docx) or CSV file, or paste the list.';

// ----------------------------------------------------------------------------- ZIP

interface ZipItem { method: number; flags: number; packed: number; offset: number }

function zipItems(b: Uint8Array): Map<string, ZipItem> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // the end record is 22 bytes plus a comment of up to 65,535
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new EntryFileError(NOT_READABLE);
  const out = new Map<string, ZipItem>();
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new EntryFileError(NOT_READABLE);
    const nameLength = v.getUint16(at + 28, true);
    const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLength));
    out.set(name, { flags: v.getUint16(at + 8, true), method: v.getUint16(at + 10, true), packed: v.getUint32(at + 20, true), offset: v.getUint32(at + 42, true) });
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}

async function unpack(b: Uint8Array, item: ZipItem): Promise<string> {
  if (item.flags & 1) throw new EntryFileError(OLD_FORMAT);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const start = item.offset + 30 + v.getUint16(item.offset + 26, true) + v.getUint16(item.offset + 28, true);
  const data = b.slice(start, start + item.packed);
  if (item.method === 0) return new TextDecoder().decode(data);
  if (item.method !== 8) throw new EntryFileError(NOT_READABLE);
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_UNPACKED) {
      await reader.cancel();
      throw new EntryFileError('That file is too big. Use a file with only the player list.');
    }
    text += decoder.decode(value, { stream: true });
  }
}

// ----------------------------------------------------------------------------- XML (only what these two formats need)

type Token = { open: string; attrs: string; empty: boolean } | { close: string } | { text: string };

function decodeXml(s: string): string {
  return s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (all, hex?: string, dec?: string, word?: string) => {
    if (word) return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[word.toLowerCase()] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

/** Tags without their namespace prefix ("w:tbl" and "x:row" read as "tbl" and "row"). */
function* tokens(xml: string): Generator<Token> {
  let at = 0;
  while (at < xml.length) {
    const lt = xml.indexOf('<', at);
    if (lt < 0) break;
    if (lt > at) yield { text: decodeXml(xml.slice(at, lt)) };
    if (xml.startsWith('<!--', lt)) { const e = xml.indexOf('-->', lt); at = e < 0 ? xml.length : e + 3; continue; }
    // a ">" inside a quoted attribute does not end the tag
    let gt = lt + 1;
    let quote = '';
    for (; gt < xml.length; gt++) {
      const c = xml[gt]!;
      if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    const tag = xml.slice(lt + 1, gt);
    at = gt + 1;
    if (tag.startsWith('?') || tag.startsWith('!')) continue;
    const local = (s: string) => s.slice(s.indexOf(':') + 1);
    if (tag.startsWith('/')) { yield { close: local(tag.slice(1).trim()) }; continue; }
    const m = /^(\S+?)(?=[\s/]|$)([\s\S]*?)(\/?)$/.exec(tag);
    if (m) yield { open: local(m[1]!), attrs: m[2]!, empty: m[3] === '/' };
  }
}

function attr(attrs: string, name: string): string | null {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? decodeXml(m[1] ?? m[2] ?? '') : null;
}

// ----------------------------------------------------------------------------- Excel

function sharedStrings(xml: string): string[] {
  const out: string[] = [];
  let text = '';
  let inText = false;
  let phonetic = false;
  for (const t of tokens(xml)) {
    if ('open' in t) {
      if (t.open === 'si') { text = ''; if (t.empty) out.push(''); }
      else if (t.open === 't') inText = !t.empty;
      else if (t.open === 'rPh') phonetic = !t.empty;
    } else if ('close' in t) {
      if (t.close === 'si') out.push(text);
      else if (t.close === 't') inText = false;
      else if (t.close === 'rPh') phonetic = false;
    } else if (inText && !phonetic) text += t.text;
  }
  return out;
}

/** "B12" is column 1. */
function columnOf(ref: string | null): number | null {
  const m = /^([A-Z]{1,3})\d+$/.exec(ref ?? '');
  return m ? [...m[1]!].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : null;
}

function sheetRows(xml: string, strings: readonly string[]): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let col = -1;
  let type = '';
  let value = '';
  let reading = false;
  for (const t of tokens(xml)) {
    if ('open' in t) {
      if (t.open === 'row') { row = []; col = -1; }
      else if (t.open === 'c') { col = columnOf(attr(t.attrs, 'r')) ?? col + 1; type = attr(t.attrs, 't') ?? 'n'; value = ''; }
      else if (t.open === 'v' || t.open === 't') reading = !t.empty;
    } else if ('close' in t) {
      if (t.close === 'v' || t.close === 't') reading = false;
      else if (t.close === 'c' && col < 200) {
        while (row.length < col) row.push('');
        row[col] = clean(type === 's' ? strings[Number(value)] ?? '' : type === 'e' ? '' : value);
      } else if (t.close === 'row') { rows.push(row); if (rows.length >= MAX_ROWS) break; }
    } else if (reading) value += t.text;
  }
  return rows;
}

async function readWorkbook(b: Uint8Array, items: Map<string, ZipItem>): Promise<FilePart[]> {
  const read = async (path: string) => { const i = items.get(path); return i ? unpack(b, i) : ''; };
  const targets = new Map<string, string>();
  for (const t of tokens(await read('xl/_rels/workbook.xml.rels'))) {
    if ('open' in t && t.open === 'Relationship') {
      const target = attr(t.attrs, 'Target') ?? '';
      targets.set(attr(t.attrs, 'Id') ?? '', target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    }
  }
  const strings = sharedStrings(await read('xl/sharedStrings.xml'));
  const parts: FilePart[] = [];
  for (const t of tokens(await read('xl/workbook.xml'))) {
    // a hidden sheet is left out: the owner cannot see what is in it
    if (!('open' in t) || t.open !== 'sheet' || (attr(t.attrs, 'state') ?? 'visible') !== 'visible') continue;
    const path = targets.get(attr(t.attrs, '[\\w.-]+:id') ?? '');
    if (path) parts.push({ name: attr(t.attrs, 'name') ?? 'Sheet', rows: sheetRows(await read(path), strings) });
  }
  return parts;
}

// ----------------------------------------------------------------------------- Word

function documentParts(xml: string): FilePart[] {
  const tables: FilePart[] = [];
  const text: string[][] = [];
  let depth = 0;
  let skip = 0;
  let inText = false;
  let rows: string[][] = [];
  let row: string[] = [];
  let cell: string[] = [];
  let para = '';
  for (const t of tokens(xml)) {
    if ('open' in t) {
      // the "fallback" copy of a text box repeats the same words
      if (t.open === 'Fallback' && !t.empty) skip += 1;
      if (skip > 0) continue;
      if (t.open === 'tbl') { depth += 1; if (depth === 1) rows = []; }
      else if (t.open === 'tr' && depth === 1) row = [];
      else if (t.open === 'tc' && depth === 1) cell = [];
      else if (t.open === 'p') { para = ''; if (t.empty && depth === 0) text.push([]); }
      else if (t.open === 't') inText = !t.empty;
      else if (t.open === 'tab') para += '\t';
      else if (t.open === 'br' || t.open === 'cr') para += '\n';
    } else if ('close' in t) {
      if (t.close === 'Fallback') { skip = Math.max(0, skip - 1); continue; }
      if (skip > 0) continue;
      if (t.close === 't') inText = false;
      else if (t.close === 'p') {
        if (depth > 0) cell.push(para);
        else for (const line of para.split('\n')) text.push(line.split('\t').map(clean));
        para = '';
      } else if (t.close === 'tc' && depth === 1) row.push(clean(cell.filter((p) => p.trim() !== '').join('\n')));
      else if (t.close === 'tr' && depth === 1) { if (rows.length < MAX_ROWS) rows.push(row); }
      else if (t.close === 'tbl') { if (depth === 1) tables.push({ name: `Table ${tables.length + 1}`, rows }); depth = Math.max(0, depth - 1); }
    } else if (inText && skip === 0) para += t.text;
  }
  return [...tables, { name: 'Text outside the tables', rows: text.slice(0, MAX_ROWS) }];
}

// ----------------------------------------------------------------------------- CSV and plain text

function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  if (b.includes(0)) throw new EntryFileError(NOT_READABLE);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch {
    // Excel on Windows still writes a plain "CSV" in the old Western code page
    return new TextDecoder('windows-1252').decode(b);
  }
}

export function csvRows(text: string): string[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const count = (c: string) => first.split(c).length;
  const sep = ['\t', ';', ','].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => { row.push(clean(cell)); rows.push(row); row = []; cell = ''; };
  for (let i = 0; i < text.length && rows.length < MAX_ROWS; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && cell.trim() === '') { cell = ''; quoted = true; }
    else if (c === sep) { row.push(clean(cell)); cell = ''; }
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length > 0) endRow();
  return rows;
}

// ----------------------------------------------------------------------------- the file

/** Spaces tidied, line breaks inside a cell kept (a pair is often written on two lines of one cell). */
function clean(s: string): string {
  return s.split('\n').map((l) => l.replace(/[\s\u200b\ufeff]+/g, ' ').trim()).filter((l) => l !== '').join('\n');
}

/** Every sheet or table with something in it. Throws EntryFileError with a sentence for the owner. */
export async function readEntryFile(b: Uint8Array): Promise<FilePart[]> {
  if (b.length > ENTRY_FILE_MAX_BYTES) throw new EntryFileError('That file is too big. Use a file with only the player list.');
  const starts = (...x: number[]) => x.every((n, i) => b[i] === n);
  let parts: FilePart[];
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new EntryFileError(OLD_FORMAT);
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new EntryFileError('A PDF cannot be read here. Ask for the Excel or Word file, or copy the names and paste them.');
  if (starts(0x50, 0x4b)) {
    try {
      const items = zipItems(b);
      const doc = items.get('word/document.xml');
      if (items.has('xl/workbook.xml')) parts = await readWorkbook(b, items);
      else if (doc) parts = documentParts(await unpack(b, doc));
      else throw new EntryFileError(NOT_READABLE);
    } catch (e) {
      throw e instanceof EntryFileError ? e : new EntryFileError(NOT_READABLE);
    }
  } else parts = [{ name: 'List', rows: csvRows(decodeText(b)) }];
  const filled = parts.map((p) => ({ name: p.name, rows: p.rows.filter((r) => r.some((c) => c !== '')) })).filter((p) => p.rows.length > 0);
  if (filled.length === 0) throw new EntryFileError('No text was found in this file.');
  return filled;
}

// ----------------------------------------------------------------------------- rows to a list

const HEADS = {
  name: /^(names?|players?|(full|players?|participants?)names?|nameof(the)?(players?|participants?)|participants?|(players?|names?)(1|one)|players?(1|one)names?|playersnames?(1|one))$/,
  /** Used only when no column says "name" or "player". */
  pair: /^(pairs?|teams?|(pairs?|teams?)names?)$/,
  partner: /^(partners?|partners?names?|nameof(the)?partner|(players?|names?)(2|two)|players?(2|two)names?|playersnames?(2|two))$/,
  seed: /^(seeds?|seeding|seeded|seed(no|number|position))$/,
  event: /^(events?|category|categories|eventnames?|draws?)$/,
} as const;
const headKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

export interface EntryTable {
  /** Null when the list has no heading row the page understands. */
  columns: { name: number; partner: number | null; seed: number | null; event: number | null } | null;
  rows: string[][];
  /** The different values of the event column, in order; more than one means the owner must choose. */
  events: string[];
  /** Headings of the columns that are not used. */
  unused: string[];
}

export function readTable(rows: readonly string[][]): EntryTable {
  // a title or a date often stands above the heading row
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const keys = rows[i]!.map(headKey);
    const find = (re: RegExp, not = -1) => { const at = keys.findIndex((k, j) => j !== not && re.test(k)); return at < 0 ? null : at; };
    const name = find(HEADS.name) ?? find(HEADS.pair);
    // one lone cell "Players" can be a title of a plain list: it is skipped as a heading all the same
    if (name === null) continue;
    const partner = find(HEADS.partner) ?? find(HEADS.name, name);
    const columns = { name, partner, seed: find(HEADS.seed), event: find(HEADS.event) };
    const used = new Set<number | null>(Object.values(columns));
    const body = rows.slice(i + 1).filter((r) => (r[name] ?? '') !== '' || (partner !== null && (r[partner] ?? '') !== ''));
    const events = columns.event === null ? [] : [...new Map(body.map((r) => r[columns.event!] ?? '').map((e) => [headKey(e), e])).values()];
    return { columns, rows: body, events, unused: rows[i]!.filter((h, j) => h !== '' && !used.has(j)) };
  }
  return { columns: null, rows: rows.map((r) => [...r]), events: [], unused: [] };
}

/** The list as text, one entry per line: "Name, 1" or "Name, Partner, 1". Lines that do not fit are kept, so the check can say why. */
export function tableToList(t: EntryTable, playersPerEntry: 1 | 2, event: string | null = null): string {
  const lines: string[] = [];
  const c = t.columns;
  if (c) {
    for (const r of t.rows) {
      if (event !== null && c.event !== null && headKey(r[c.event] ?? '') !== headKey(event)) continue;
      const one = r[c.name] ?? '';
      const two = c.partner === null ? '' : r[c.partner] ?? '';
      // in a column of its own, "Kumar, Asha" is one person; only a pair in one cell is split
      const single = (s: string) => s.replace(/[\n,;]+/g, ' ').replace(/ +/g, ' ').trim();
      const names = playersPerEntry === 2 && two === '' ? [one.replace(/\n/g, ', ')] : [single(one), ...(two === '' ? [] : [single(two)])];
      const seed = c.seed === null ? '' : (r[c.seed] ?? '').trim();
      const number = /^[^\d]*(\d{1,3})(?:\.0+)?[^\d]*$/.exec(seed)?.[1];
      lines.push([...names, ...(/^(|-+|no|nil|none|n\/?a)$/i.test(seed) ? [] : [number ?? seed])].join(', '));
    }
    return lines.join('\n');
  }
  // no heading row: a first column that only counts 1, 2, 3 is a serial number, not part of the entry
  const counted = t.rows.length > 1 && t.rows.every((r, i) => r.length > 1 && Number((r[0] ?? '').replace(/[.)]$/, '')) === i + 1);
  for (const r of t.rows) {
    const cells = (counted ? r.slice(1) : r).filter((x) => x !== '').map((x) => x.replace(/\n/g, ', '));
    if (cells.length === 0) continue;
    lines.push(cells.join(', ').replace(/^\d{1,3}\s*[.)]\s*/, ''));
  }
  return lines.join('\n');
}
