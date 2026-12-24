// D-168: player lists from Excel, Word and CSV files (fictional names only). The files are made here, byte by byte.
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { csvRows, readEntryFile, readTable, tableToList } from '../../src/admin/screens/competition/entry-file';
import { parseBulkEntries } from '../../src/admin/screens/competition/bulk-entries';

function zip(files: Record<string, string>, opt: { store?: boolean; flags?: number } = {}): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8');
    const data = opt.store ? raw : deflateRawSync(raw);
    const n = Buffer.from(name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(opt.store ? 0 : 8, 8); h.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(opt.flags ?? 0, 8); c.writeUInt16LE(opt.store ? 0 : 8, 10);
    c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    local.push(h, n, data); central.push(c, n);
    at += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(central);
  const end = Buffer.alloc(22);
  const count = Object.keys(files).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, dir, end]));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const cell = (ref: string, v: string | number) => (typeof v === 'number' ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`);
const sheet = (rows: Array<Array<string | number | null>>) =>
  `<?xml version="1.0"?><worksheet><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, j) => (v === null ? '' : cell(`${String.fromCharCode(65 + j)}${i + 1}`, v))).join('')}</row>`).join('')}</sheetData></worksheet>`;
const xlsx = (sheets: Array<{ name: string; xml: string; state?: string }>, extra: Record<string, string> = {}) =>
  zip({
    'xl/workbook.xml': `<workbook xmlns:r="x"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.state ? ` state="${s.state}"` : ''} r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s.xml])),
    ...extra,
  });
const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p>`;
const docx = (body: string) => zip({ 'word/document.xml': `<w:document><w:body>${body}</w:body></w:document>` });
const table = (rows: string[][]) => `<w:tbl>${rows.map((r) => `<w:tr>${r.map((c) => `<w:tc>${c.split('\n').map(para).join('')}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`;
const list = (rows: string[][], n: 1 | 2, event: string | null = null) => tableToList(readTable(rows), n, event);

describe('Excel files', () => {
  it('reads shared strings, skipped cells, entities and split text, and leaves phone numbers out', async () => {
    const strings = '<sst><si><t>Name</t></si><si><r><t>Asha </t></r><r><t>Kumar</t></r><rPh><t>xx</t></rPh></si><si><t>D&#39;Silva &amp; Co</t></si></sst>';
    const xml = '<x:worksheet xmlns:x="m"><x:sheetData><x:row r="1"><x:c r="A1" t="s"><x:v>0</x:v></x:c><x:c r="C1" t="str"><x:v>Mobile</x:v></x:c><x:c r="D1" t="str"><x:v>Seed</x:v></x:c></x:row><x:row r="2"><x:c r="A2" t="s"><x:v>1</x:v></x:c><x:c r="C2"><x:v>9100000000</x:v></x:c><x:c r="D2"><x:v>1</x:v></x:c></x:row><x:row r="3"><x:c r="A3" t="s"><x:v>2</x:v></x:c></x:row></x:sheetData></x:worksheet>';
    const [part] = await readEntryFile(xlsx([{ name: 'MS', xml }], { 'xl/sharedStrings.xml': strings }));
    expect(part!.rows[1]).toEqual(['Asha Kumar', '', '9100000000', '1']);
    const t = readTable(part!.rows);
    expect(t.unused).toEqual(['Mobile']);
    expect(tableToList(t, 1)).toBe("Asha Kumar, 1\nD'Silva & Co");
  });
  it('gives every visible sheet that has text', async () => {
    const one = sheet([['Name'], ['Asha Kumar']]);
    const parts = await readEntryFile(xlsx([{ name: 'Singles & more', xml: one }, { name: 'Old', xml: one, state: 'hidden' }, { name: 'Empty', xml: sheet([]) }, { name: 'Doubles', xml: one }]));
    expect(parts.map((p) => p.name)).toEqual(['Singles & more', 'Doubles']);
  });
  it('reads files packed without compression', async () => {
    const parts = await readEntryFile(zip({ 'word/document.xml': `<w:document>${para('Asha Kumar')}</w:document>` }, { store: true }));
    expect(parts[0]!.rows).toEqual([['Asha Kumar']]);
  });
});

describe('Word files', () => {
  it('reads tables first, then the text, without the numbers in front', async () => {
    const parts = await readEntryFile(docx(para('Vilaiyattu Cup') + table([['S.No', 'Player 1', 'Player 2', 'Seed'], ['1', 'Asha Kumar', 'Bala Murugan', '1'], ['2', 'Chitra Devi', 'Deepa Raj', '-']]) + para('1. Ezhil Arasu') + para('2) Farid Khan')));
    expect(parts.map((p) => p.name)).toEqual(['Table 1', 'Text outside the tables']);
    expect(list(parts[0]!.rows, 2)).toBe('Asha Kumar, Bala Murugan, 1\nChitra Devi, Deepa Raj');
    expect(list(parts[1]!.rows, 1)).toBe('Vilaiyattu Cup\nEzhil Arasu\nFarid Khan');
  });
  it('reads a pair written on two lines of one cell, and a text box only once', async () => {
    const parts = await readEntryFile(docx(table([['Name', 'Seed'], ['Asha Kumar\nBala Murugan', '2']]) + `<mc:AlternateContent><mc:Choice>${para('Gita Nair')}</mc:Choice><mc:Fallback>${para('Gita Nair')}</mc:Fallback></mc:AlternateContent>`));
    expect(list(parts[0]!.rows, 2)).toBe('Asha Kumar, Bala Murugan, 2');
    expect(parts[1]!.rows).toEqual([['Gita Nair']]);
  });
});

describe('CSV and text files', () => {
  it('finds the separator and reads quotes', () => {
    expect(csvRows('Name;Seed\r\n"Kumar; Asha";1\r\n')).toEqual([['Name', 'Seed'], ['Kumar; Asha', '1']]);
    expect(csvRows('a,"b ""c"""')).toEqual([['a', 'b "c"']]);
  });
  it('reads Excel text in UTF-16 and in the old Western code page', async () => {
    const utf16 = new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Name\tSeed\nAsha Kumar\t1', 'utf16le')]));
    expect(list((await readEntryFile(utf16))[0]!.rows, 1)).toBe('Asha Kumar, 1');
    expect((await readEntryFile(new Uint8Array([0x52, 0xe9, 0x61])))[0]!.rows).toEqual([['Réa']]);
  });
});

describe('rows to a list', () => {
  it('finds the heading row under a title and keeps "Kumar, Asha" as one person', () => {
    expect(list([['Players list'], ['24 December'], ['Sl. No.', 'Name of the Player', 'Club', 'Seed No.'], ['1', 'Kumar, Asha', 'Demo Club', '1'], ['2', 'Bala Murugan', 'Demo Club', '']], 1)).toBe('Kumar Asha, 1\nBala Murugan');
  });
  it('prefers the player column to a team column', () => {
    expect(list([['Team', 'Player Name'], ['Demo Club', 'Asha Kumar']], 1)).toBe('Asha Kumar');
    expect(list([['Pair', 'Seed'], ['Asha Kumar / Bala Murugan', '1']], 2)).toBe('Asha Kumar / Bala Murugan, 1');
  });
  it('keeps the events of a mixed list apart', () => {
    const rows = [['Event', 'Name', 'Partner'], ["Men's singles", 'Asha Kumar', ''], ['MD', 'Bala Murugan', 'Chitra Devi'], ["men's  singles", 'Deepa Raj', '']];
    expect(readTable(rows).events).toHaveLength(2);
    expect(list(rows, 1, "Men's singles")).toBe('Asha Kumar\nDeepa Raj');
    expect(list(rows, 2, 'MD')).toBe('Bala Murugan, Chitra Devi');
  });
  it('reads a list with no heading row and drops a serial number column', () => {
    expect(list([['1', 'Asha Kumar', '1'], ['2', 'Bala Murugan', '']], 1)).toBe('Asha Kumar, 1\nBala Murugan');
  });
  it('never loses a seed it cannot read: the check then names the line', () => {
    const text = list([['Name', 'Seed'], ['Asha Kumar', '3/4'], ['Bala Murugan', '[2]'], ['Chitra Devi', '1.0']], 1);
    const { lines } = parseBulkEntries(text, 1);
    expect(lines[0]!.problem).not.toBeNull();
    expect(lines.slice(1).map((l) => [l.names[0], l.seed])).toEqual([['Bala Murugan', 2], ['Chitra Devi', 1]]);
  });
});

describe('files that cannot be read', () => {
  it('says what to do', async () => {
    await expect(readEntryFile(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]))).rejects.toThrow(/Save as/);
    await expect(readEntryFile(new TextEncoder().encode('%PDF-1.7'))).rejects.toThrow(/PDF/);
    await expect(readEntryFile(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]))).rejects.toThrow(/could not be read/);
    await expect(readEntryFile(zip({ 'a.txt': 'x' }))).rejects.toThrow(/could not be read/);
    await expect(readEntryFile(zip({ 'word/document.xml': 'x' }, { flags: 1 }))).rejects.toThrow(/password/);
    await expect(readEntryFile(new Uint8Array())).rejects.toThrow(/No text/);
    await expect(readEntryFile(new Uint8Array(5_000_001))).rejects.toThrow(/too big/);
  });
  it('stops unpacking a huge part', async () => {
    await expect(readEntryFile(zip({ 'word/document.xml': ' '.repeat(21_000_000) }))).rejects.toThrow(/too big/);
  });
});
