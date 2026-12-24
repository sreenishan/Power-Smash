// D-144: add many entries at once. The organizer pastes a list (or picks a CSV file): one entry per line, "Name" for singles or
// "Name 1, Name 2" for doubles, with an optional seed number at the end. PURE: parsing and deciding what each line will do; the screen
// looks the names up and sends one ordinary add-entry request per line (the server checks each one again).
import { normalizeName } from '../../../lib/parser/normalize';
import { newPlayerNameProblem } from '../../../lib/admin/competition/validate';

export const BULK_MAX_LINES = 200;

export interface BulkLine {
  line: number;
  names: string[];
  seed: number | null;
  problem: string | null;
}

const HEADER = /^(name|player|players|player ?1|player name)\b/i;

/** Split one line: tabs, commas, semicolons, " & ", " / " and " and " separate the fields; quotes around a field are removed. */
function fields(raw: string): string[] {
  return raw
    .split(/\t|,|;|\s&\s|\s\/\s|\sand\s/i)
    .map((f) => f.trim().replace(/^"(.*)"$/s, '$1').trim())
    .filter((f) => f !== '');
}

export function parseBulkEntries(text: string, playersPerEntry: 1 | 2): { lines: BulkLine[]; tooMany: boolean } {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const lines: BulkLine[] = [];
  const seen = new Map<string, number>();
  let first = true;
  raw.forEach((r, i) => {
    if (r.trim() === '') return;
    const isFirst = first;
    first = false;
    // a header row has no seed number and a header word such as "Name" or "Player 1" (a real player is rarely named "Player ...")
    if (isFirst && HEADER.test(r.trim()) && !/\d/.test(r.replace(/player ?[12]/gi, ''))) return;
    const f = fields(r);
    let seed: number | null = null;
    const last = f[f.length - 1];
    if (last !== undefined && /^\d{1,3}$/.test(last)) {
      seed = Number(last);
      f.pop();
    }
    const out: BulkLine = { line: i + 1, names: f, seed, problem: null };
    if (seed !== null && (seed < 1 || seed > 256)) out.problem = 'A seed is a number from 1 to 256.';
    else if (f.length !== playersPerEntry) out.problem = playersPerEntry === 1 ? 'Write one player name on this line.' : 'Write two player names on this line, with a comma between them.';
    else {
      for (const n of f) {
        const p = newPlayerNameProblem(n);
        if (p) { out.problem = p; break; }
      }
    }
    if (out.problem === null) {
      const keys = f.map((n) => normalizeName(n) ?? n.toLowerCase());
      if (playersPerEntry === 2 && keys[0] === keys[1]) out.problem = 'The same player is written twice on this line.';
      for (const k of keys) {
        const at = seen.get(k);
        if (out.problem === null && at !== undefined) out.problem = `This player is already on line ${at} of the list.`;
      }
      if (out.problem === null) keys.forEach((k) => seen.set(k, i + 1));
    }
    lines.push(out);
  });
  return { lines: lines.slice(0, BULK_MAX_LINES), tooMany: lines.length > BULK_MAX_LINES };
}

/** A player found by the search, with the name it was found by. */
export interface FoundPlayer { id: string; displayName: string }

export type NameMatch = { kind: 'existing'; id: string; displayName: string } | { kind: 'new'; name: string } | { kind: 'several'; count: number };

/** Exact name matches only (the same normalised name): one = that player, none = a new player, more = ask the owner to pick by hand. */
export function matchName(typed: string, found: readonly FoundPlayer[]): NameMatch {
  const t = normalizeName(typed);
  const same = found.filter((p) => normalizeName(p.displayName) === t);
  if (same.length === 1) return { kind: 'existing', id: same[0]!.id, displayName: same[0]!.displayName };
  if (same.length === 0) return { kind: 'new', name: typed.trim() };
  return { kind: 'several', count: same.length };
}

export type LinePlan =
  | { line: number; label: string; action: 'add'; players: NameMatch[]; seed: number | null }
  | { line: number; label: string; action: 'skip'; why: string };

/** What each line will do, given the name matches and the players and seeds already in this event. */
export function planBulkEntries(lines: readonly BulkLine[], matches: ReadonlyMap<string, NameMatch>, entered: ReadonlySet<string>, takenSeeds: ReadonlySet<number> = new Set()): LinePlan[] {
  const seeds = new Set(takenSeeds);
  return lines.map((l) => {
    const label = l.names.join(' & ') || `Line ${l.line}`;
    if (l.problem) return { line: l.line, label, action: 'skip', why: l.problem };
    const players = l.names.map((n) => matches.get(normalizeName(n) ?? n) ?? ({ kind: 'new', name: n.trim() } as NameMatch));
    const several = players.find((p) => p.kind === 'several');
    if (several) return { line: l.line, label, action: 'skip', why: 'Several players have this name. Add this entry by hand and pick the right one.' };
    if (players.some((p) => p.kind === 'existing' && entered.has(p.id))) return { line: l.line, label, action: 'skip', why: 'Already entered in this event.' };
    // one seed number, one entry: said before anything is added, because the player would be made and the entry then refused
    if (l.seed !== null && seeds.has(l.seed)) return { line: l.line, label, action: 'skip', why: `Seed ${l.seed} is already used. Change the number in the list.` };
    if (l.seed !== null) seeds.add(l.seed);
    return { line: l.line, label, action: 'add', players, seed: l.seed };
  });
}
