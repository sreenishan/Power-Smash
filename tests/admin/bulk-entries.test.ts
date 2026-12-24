// D-144: adding many entries at once (fictional names only).
import { describe, expect, it } from 'vitest';
import { matchName, parseBulkEntries, planBulkEntries, type NameMatch } from '../../src/admin/screens/competition/bulk-entries';

describe('parseBulkEntries', () => {
  it('reads singles with an optional seed, skips a header and empty lines', () => {
    const { lines } = parseBulkEntries('Name,Seed\nAsha Kumar, 1\n\nBala Murugan\n', 1);
    expect(lines.map((l) => [l.names, l.seed, l.problem])).toEqual([[['Asha Kumar'], 1, null], [['Bala Murugan'], null, null]]);
  });
  it('reads doubles split by comma, tab, & or /', () => {
    const { lines } = parseBulkEntries('Asha Kumar, Bala Murugan\nChitra Devi\tDeepa Raj\nEzhil Arasu & Farid Khan 2\nGita Nair / Hari Prasad', 2);
    expect(lines.map((l) => l.names)).toEqual([['Asha Kumar', 'Bala Murugan'], ['Chitra Devi', 'Deepa Raj'], ['Ezhil Arasu', 'Farid Khan 2']].concat([['Gita Nair', 'Hari Prasad']]));
  });
  it('flags wrong counts, phone numbers, repeated players and bad seeds', () => {
    const { lines } = parseBulkEntries('Asha Kumar\nBala, Chitra Devi, Deepa\nRavi 9100000000\nasha  kumar\nDeepa Raj, 300', 1);
    expect(lines[0]!.problem).toBeNull();
    expect(lines[1]!.problem).toMatch(/one player/);
    expect(lines[2]!.problem).toMatch(/no phone/);
    expect(lines[3]!.problem).toMatch(/already on line 1/);
    expect(lines[4]!.problem).toMatch(/1 to 256/);
  });
  it('caps the list', () => {
    const r = parseBulkEntries(Array.from({ length: 205 }, (_, i) => `Player Number ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`).join('\n'), 1);
    expect(r.tooMany).toBe(true);
    expect(r.lines).toHaveLength(200);
  });
});

describe('matchName and planBulkEntries', () => {
  it('uses one exact match, makes a new player for none, and refuses several', () => {
    expect(matchName('asha kumar', [{ id: 'p1', displayName: 'Asha Kumar' }, { id: 'p2', displayName: 'Asha Kumari' }])).toEqual({ kind: 'existing', id: 'p1', displayName: 'Asha Kumar' });
    expect(matchName('Asha K', [{ id: 'p1', displayName: 'Asha Kumar' }])).toEqual({ kind: 'new', name: 'Asha K' });
    expect(matchName('Asha Kumar', [{ id: 'p1', displayName: 'Asha Kumar' }, { id: 'p3', displayName: 'Asha  Kumar' }])).toEqual({ kind: 'several', count: 2 });
  });
  it('flags a seed that is taken in the event or used twice in the list', () => {
    const { lines } = parseBulkEntries('Asha Kumar, 1\nBala Murugan, 2\nChitra Devi, 2\nDeepa Raj', 1);
    const plan = planBulkEntries(lines, new Map(), new Set(), new Set([1]));
    expect(plan.map((p) => p.action)).toEqual(['skip', 'add', 'skip', 'add']);
    expect(plan[0]).toMatchObject({ why: expect.stringMatching(/Seed 1 is already used/) });
  });
  it('skips lines already entered or ambiguous', () => {
    const { lines } = parseBulkEntries('Asha Kumar\nBala Murugan\nChitra Devi', 1);
    const m = new Map<string, NameMatch>([
      ['asha kumar', { kind: 'existing', id: 'p1', displayName: 'Asha Kumar' }],
      ['bala murugan', { kind: 'several', count: 2 }],
    ]);
    const plan = planBulkEntries(lines, m, new Set(['p1']));
    expect(plan.map((p) => p.action)).toEqual(['skip', 'skip', 'add']);
    expect(plan[2]).toMatchObject({ players: [{ kind: 'new', name: 'Chitra Devi' }] });
  });
});
