// Server-side draw making and match planning for the admin (PURE: no I/O). The engines in src/lib/competition decide the draw and the
// bracket; this file only turns database rows into engine input and engine output into the rows the RPCs take.
//
// Conventions (also what makes a draw reproducible from its stored seed and slots):
// - knockout: slot position = draw line (1..N, a power of two); a null entry is a bye. Match numbers follow the bracket's match order
//   (round by round, top to bottom), so bracket match k is competition match number k. Bye and empty matches get no row.
// - round robin: slot order is the circle order (seeded entries by seed, then the others in seeded-random order); matches are the
//   circle-method rounds numbered 1, 2, 3 ... in order.
// - groups + knockout: slots in group order (A first) with the group letter; each group's round robin numbered on from the last group.
//   The knockout after the groups is made from the final group standings (planKnockout), numbered on from the last group match.
import { BYE, applyResult, createBracket, type Bracket } from '../../competition/brackets';
import { bracketSizeFor, groupsThenKnockout, MAX_BRACKET_SIZE, roundRobin, singleElimination } from '../../competition/draws';
import { knockoutQualifierLines } from '../../competition/draws/groups-knockout';
import { knockoutLinesAfterGroups } from '../../competition/public/knockout-lines';
import { computeStandings, type StandingResult, type Standings } from '../../competition/public/standings';
import { bwfMaxSeeds, shuffle } from '../../competition/draws/bracket';
import { seededRandom, type Entry, type MatchResult, type RoundCode, type Side } from '../../competition/types';
import type { CompEntryRow, CompEventRow, CompGameRow, CompMatchRow, CompPlayerRef, CompSlotRow, MakeKnockoutMatch, PlaceChoice, SaveMatchRecord } from './types';

export const DECIDED_OR_ABANDONED = new Set(['completed', 'walkover', 'retired', 'abandoned']);
const EDITABLE = new Set(['scheduled', 'ready', 'postponed']);

export interface DrawOptions {
  seed: number;
  separateClubs: boolean;
  /** Default false: a softer rule after the clubs. */
  separateDistricts?: boolean;
  seeds: number;
  groupCount?: number | null;
  advancePerGroup?: number | null;
}

export type DrawPlan = { ok: true; slots: CompSlotRow[]; notes: string[] } | { ok: false; reasons: string[] };

/** The club of an entry for draw separation: the academy of a singles player, or of a pair whose two players share one. */
function clubOf(entry: CompEntryRow, players: ReadonlyMap<string, CompPlayerRef>): string | null {
  const clubs = entry.players.map((id) => players.get(id)?.academy?.trim().toLowerCase() || null);
  const first = clubs[0] ?? null;
  return first !== null && clubs.every((c) => c === first) ? first : null;
}

/** The district of an entry for draw separation, the same way as the club. Only confirmed adults have one here. */
function districtOf(entry: CompEntryRow, players: ReadonlyMap<string, CompPlayerRef>): string | null {
  const districts = entry.players.map((id) => players.get(id)?.district?.trim().toLowerCase() || null);
  const first = districts[0] ?? null;
  return first !== null && districts.every((d) => d === first) ? first : null;
}

function toEngineEntries(entries: readonly CompEntryRow[], players: ReadonlyMap<string, CompPlayerRef>, seeds: number): Entry[] {
  return entries.map((e) => ({
    id: e.id,
    players: [...e.players],
    ...(e.seed !== null && e.seed <= seeds ? { seed: e.seed } : {}),
    club: clubOf(e, players),
    district: districtOf(e, players),
  }));
}

/** The draw of an event from its CONFIRMED entries, or every reason it cannot be made (plain English). */
export function planDraw(event: CompEventRow, confirmed: readonly CompEntryRow[], players: ReadonlyMap<string, CompPlayerRef>, opts: DrawOptions): DrawPlan {
  if (confirmed.length < 2) return { ok: false, reasons: [`A draw needs at least 2 confirmed entries; this event has ${confirmed.length}. Confirm the entries first.`] };
  if (!Number.isInteger(opts.seeds) || opts.seeds < 0) return { ok: false, reasons: ['The number of seeds must be a whole number, 0 or more.'] };
  const entries = toEngineEntries(confirmed, players, opts.seeds);

  if (event.format === 'knockout') {
    if (confirmed.length > MAX_BRACKET_SIZE) return { ok: false, reasons: [`A knockout draw holds at most ${MAX_BRACKET_SIZE} entries.`] };
    const size = bracketSizeFor(confirmed.length);
    if (opts.seeds > size / 2) return { ok: false, reasons: [`A draw of ${size} lines can have at most ${size / 2} seeds.`] };
    const out = singleElimination(entries, { seed: opts.seed, separateClubs: opts.separateClubs, separateDistricts: opts.separateDistricts === true, maxSeeds: opts.seeds });
    if (!out.ok) return { ok: false, reasons: out.refusals.map((r) => r.message) };
    const d = out.draw;
    const notes: string[] = [`A knockout draw of ${d.bracketSize} lines for ${d.entryCount} entries.`];
    if (d.byes.length > 0) notes.push(`${d.byes.length} ${d.byes.length === 1 ? 'entry goes' : 'entries go'} straight to the next round (a bye).`);
    if (opts.separateClubs && d.separation.unresolved.length > 0) {
      notes.push(`${d.separation.unresolved.length} first-round ${d.separation.unresolved.length === 1 ? 'match pairs' : 'matches pair'} two players of one club; they could not be kept apart.`);
    }
    const sameDistrict = opts.separateDistricts === true ? d.districtSeparation.unresolved.length : 0;
    if (sameDistrict > 0) {
      notes.push(`${sameDistrict} first-round ${sameDistrict === 1 ? 'match pairs' : 'matches pair'} two players of one district. You can swap places by hand.`);
    }
    // a note, never a refusal: a small local event may use more seeds than the BWF regulations allow
    const seeded = entries.filter((e) => e.seed !== undefined).length;
    const bwf = bwfMaxSeeds(confirmed.length);
    if (seeded > bwf) notes.push(`This draw uses ${seeded} seeds. The BWF allows up to ${bwf} for ${confirmed.length} entries.`);
    return { ok: true, slots: d.lines.map((l) => ({ position: l.line, entryId: l.entryId, group: null })), notes };
  }

  if (event.format === 'round_robin') {
    // circle order: seeds by seed, then everyone else sorted by id and shuffled with the recorded seed (so the seed reproduces it)
    const seeded = entries.filter((e) => e.seed !== undefined).sort((a, b) => (a.seed ?? 0) - (b.seed ?? 0));
    const rest = shuffle(entries.filter((e) => e.seed === undefined).sort((a, b) => (a.id < b.id ? -1 : 1)), seededRandom(opts.seed));
    const order = [...seeded, ...rest];
    const rr = roundRobin(order, { roundCode: 'league' });
    if (!rr.ok) return { ok: false, reasons: rr.refusals.map((r) => r.message) };
    return { ok: true, slots: order.map((e, i) => ({ position: i + 1, entryId: e.id, group: null })), notes: [`Everyone plays everyone: ${rr.draw.matchCount} matches in ${rr.draw.rounds.length} rounds.`] };
  }

  // groups + knockout
  const groupCount = opts.groupCount ?? 0;
  const advance = opts.advancePerGroup ?? 0;
  const g = groupsThenKnockout(entries, groupCount, advance, { seed: opts.seed });
  if (!g.ok) return { ok: false, reasons: g.refusals.map((r) => r.message) };
  const slots: CompSlotRow[] = [];
  for (const group of g.draw.groups) for (const id of group.entryIds) slots.push({ position: slots.length + 1, entryId: id, group: group.name });
  const notes = [
    `${g.draw.groups.length} groups: ${g.draw.groups.map((x) => `group ${x.name} has ${x.entryIds.length}`).join(', ')}.`,
    `The top ${advance} of each group go to the knockout. When every group result is confirmed, the knockout is made by itself, or press "Make the knockout" on this tab.`,
  ];
  return { ok: true, slots, notes };
}

// ----------------------------------------------------------------------------- matches from a draw

export interface PlannedMatch {
  matchNumber: number;
  roundCode: RoundCode;
  groupLabel: string | null;
  sideA: string | null;
  sideB: string | null;
}

export interface MatchSyncPlan {
  creates: SaveMatchRecord[];
  updates: { id: string; record: SaveMatchRecord; expectedRevision: number; advanced: { side: Side; entryId: string }[] }[];
  problems: string[];
}

/** The knockout bracket of a draw with every CONFIRMED result applied (winners advance only on a confirmed result). */
export function bracketFor(slots: readonly CompSlotRow[], matches: readonly CompMatchRow[]): { bracket: Bracket | null; problems: string[] } {
  return bracketForLines([...slots].sort((a, b) => a.position - b.position).map((s) => s.entryId ?? BYE), matches);
}

/** bracketFor over plain lines (an entry id or BYE); match k of the bracket is the stored match number k. */
export function bracketForLines(lines: readonly string[], matches: readonly CompMatchRow[]): { bracket: Bracket | null; problems: string[] } {
  const made = createBracket([...lines]);
  if (!made.ok) return { bracket: null, problems: [made.message] };
  let bracket = made.bracket;
  const problems: string[] = [];
  const byNumber = new Map(matches.map((m) => [m.matchNumber, m]));
  const ids = bracket.matches.map((m) => m.id);
  ids.forEach((id, i) => {
    const row = byNumber.get(i + 1);
    if (!row || !row.confirmed || !DECIDED_OR_ABANDONED.has(row.status)) return;
    const result: MatchResult = { status: row.status as MatchResult['status'], winner: row.winnerSide, games: [], confirmed: true };
    const current = bracket.matches[i];
    const winnerEntry = row.winnerSide === 'A' ? row.sideA : row.winnerSide === 'B' ? row.sideB : null;
    const applied = applyResult(bracket, id, result, winnerEntry ? { winnerEntryId: winnerEntry } : {});
    if (applied.ok) bracket = applied.bracket;
    else if (current?.state !== 'bye' && current?.state !== 'void') problems.push(`Match ${i + 1}: ${applied.message}`);
  });
  return { bracket, problems };
}

/** The matches the draw needs, in match-number order. */
export function plannedMatches(event: CompEventRow, slots: readonly CompSlotRow[], entries: readonly CompEntryRow[], matches: readonly CompMatchRow[]): { planned: PlannedMatch[]; problems: string[] } {
  const ordered = [...slots].sort((a, b) => a.position - b.position);
  if (event.format === 'knockout') {
    const { bracket, problems } = bracketFor(ordered, matches);
    if (!bracket) return { planned: [], problems };
    const planned: PlannedMatch[] = [];
    bracket.matches.forEach((m, i) => {
      if (m.state === 'bye' || m.state === 'void') return;
      planned.push({ matchNumber: i + 1, roundCode: m.round, groupLabel: null, sideA: m.a.kind === 'entry' ? m.a.entryId : null, sideB: m.b.kind === 'entry' ? m.b.entryId : null });
    });
    return { planned, problems };
  }
  const byId = new Map(entries.map((e) => [e.id, e]));
  const engine = (ids: readonly string[]): Entry[] => ids.map((id) => ({ id, players: [...(byId.get(id)?.players ?? [id])] }));
  const planned: PlannedMatch[] = [];
  const problems: string[] = [];
  const groups: { label: string | null; ids: string[] }[] = [];
  for (const s of ordered) {
    if (s.entryId === null) continue;
    const label = event.format === 'groups_knockout' ? s.group : null;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.ids.push(s.entryId);
    else groups.push({ label, ids: [s.entryId] });
  }
  for (const g of groups) {
    const rr = roundRobin(engine(g.ids), { roundCode: g.label === null ? 'league' : 'group' });
    if (!rr.ok) {
      problems.push(...rr.refusals.map((r) => (g.label ? `Group ${g.label}: ${r.message}` : r.message)));
      continue;
    }
    for (const round of rr.draw.rounds) {
      for (const m of round.matches) {
        planned.push({ matchNumber: planned.length + 1, roundCode: g.label === null ? 'league' : 'group', groupLabel: g.label, sideA: m.a, sideB: m.b });
      }
    }
  }
  // D-150: the knockout after the groups, once it has been made (its matches are numbered on from the last group match)
  if (event.format === 'groups_knockout') {
    const lines = storedKnockoutLines(planned.length, matches);
    if (lines) planned.push(...knockoutPlanned(lines, planned.length, matches).planned);
  }
  return { planned, problems };
}

const ROUND_SIZE: Partial<Record<RoundCode, number>> = { F: 2, SF: 4, QF: 8, R16: 16, R32: 32, R64: 64, R128: 128 };

/** The knockout matches of a list of lines, numbered from `offset` + 1 (byes get no row), with every confirmed result applied. */
export function knockoutPlanned(lines: readonly string[], offset: number, matches: readonly CompMatchRow[]): { planned: PlannedMatch[]; problems: string[] } {
  const shifted = matches.filter((m) => m.matchNumber > offset).map((m) => ({ ...m, matchNumber: m.matchNumber - offset }));
  const { bracket, problems } = bracketForLines(lines, shifted);
  if (!bracket) return { planned: [], problems };
  const planned: PlannedMatch[] = [];
  bracket.matches.forEach((m, i) => {
    if (m.state === 'bye' || m.state === 'void') return;
    planned.push({ matchNumber: offset + i + 1, roundCode: m.round, groupLabel: null, sideA: m.a.kind === 'entry' ? m.a.entryId : null, sideB: m.b.kind === 'entry' ? m.b.entryId : null });
  });
  return { planned, problems };
}

/**
 * The knockout lines of a groups event, read back from its stored knockout matches (made by competitionMakeKnockout): the first
 * knockout round holds both sides of each played pair; a pair with a bye has no row, and its player already stands in the
 * next-round match. Null when there is no knockout yet or the stored matches do not follow that layout (added by hand).
 */
export function storedKnockoutLines(groupMatches: number, matches: readonly CompMatchRow[]): string[] | null {
  // one rule for the admin and the public draw (a match for third place is no part of the tree)
  return knockoutLinesAfterGroups(groupMatches, matches.filter((m) => m.matchNumber > groupMatches && m.roundCode !== 'group'));
}

/** A place that decides who goes through, but that the results leave open: a tie, or an entry that withdrew. */
export interface OpenPlace {
  group: string;
  place: number;
  why: 'tie' | 'withdrawn';
  /** The entries that may take it. */
  options: string[];
}

/** One group's places up to `advance`: its open places, and how many of the tied entries still playing must be among the choices. */
function openPlacesOf(group: string, st: Standings, confirmed: ReadonlySet<string>, advance: number): { open: OpenPlace[]; tied: { places: number[]; alive: string[] }[] } {
  const open: OpenPlace[] = [];
  const tied: { places: number[]; alive: string[] }[] = [];
  const spare = st.rows.filter((r) => r.position > advance && confirmed.has(r.entryId)).map((r) => r.entryId);
  for (const position of [...new Set(st.rows.map((r) => r.position))].filter((p) => p <= advance)) {
    const block = st.rows.filter((r) => r.position === position).map((r) => r.entryId);
    const alive = block.filter((id) => confirmed.has(id));
    if (block.length === 1 && alive.length === 1) continue;
    const places = block.map((_, k) => position + k).filter((p) => p <= advance);
    // a tie is settled among the tied entries; somebody else only comes in when too few of them are still there
    const options = alive.length >= places.length ? alive : [...alive, ...spare];
    for (const place of places) open.push({ group, place, why: block.length > 1 ? 'tie' : 'withdrawn', options });
    tied.push({ places, alive });
  }
  return { open, tied };
}

/** Every open place of finished groups, for the "Make the knockout" form. */
export function openPlaces(groups: ReadonlyMap<string, Standings>, confirmed: ReadonlySet<string>, advance: number): OpenPlace[] {
  return [...groups].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([label, st]) => (st.complete ? openPlacesOf(label, st, confirmed, advance).open : []));
}

/** The organizer's decision (lots, or a replacement) for every open place, as "A|1" -> entry id, or why it cannot be used. */
function settlePlaces(groups: ReadonlyMap<string, Standings>, confirmed: ReadonlySet<string>, advance: number, choices: readonly PlaceChoice[]): { ok: true; places: Map<string, string> } | { ok: false; reason: string } {
  const places = new Map<string, string>();
  const used = new Set<string>();
  const wanted = new Map(choices.map((c) => [`${c.group}|${c.place}`, c.entryId]));
  if (wanted.size !== choices.length) return { ok: false, reason: 'One place was chosen twice.' };
  for (const [label, st] of groups) {
    const { open, tied } = openPlacesOf(label, st, confirmed, advance);
    for (const o of open) {
      const key = `${label}|${o.place}`;
      const id = wanted.get(key);
      if (id === undefined) {
        return {
          ok: false,
          reason: o.why === 'tie' ? `Group ${label} has a tie for place ${o.place}. Choose who takes it on the Draw tab, for example by drawing lots.` : `The entry in place ${o.place} of group ${label} has withdrawn. Choose who takes the place on the Draw tab.`,
        };
      }
      if (!o.options.includes(id)) return { ok: false, reason: `The entry chosen for place ${o.place} of group ${label} cannot take it. Reload and choose again.` };
      if (used.has(id)) return { ok: false, reason: `One entry was chosen for two places of group ${label}.` };
      used.add(id);
      places.set(key, id);
      wanted.delete(key);
    }
    for (const t of tied) {
      const taken = t.places.filter((p) => t.alive.includes(places.get(`${label}|${p}`) ?? '')).length;
      if (taken < Math.min(t.places.length, t.alive.length)) return { ok: false, reason: `In group ${label} an entry that finished level is still playing, so it goes through before anyone below it.` };
    }
  }
  if (wanted.size > 0) return { ok: false, reason: 'A place was chosen that the group results already decide. Reload and try again.' };
  return { ok: true, places };
}

/**
 * D-150: the knockout lines from the final group standings: group places from knockoutQualifierLines (crossed over for two from
 * each of 2, 4, 8 or 16 groups, D-162), filled with the entry in that place. Refused while a group is unfinished, or two entries share a
 * place that decides who goes through or where and `chosen` ("A|1" -> entry id) does not settle it.
 */
export function knockoutLinesFromStandings(groups: ReadonlyMap<string, Standings>, advancePerGroup: number, chosen: ReadonlyMap<string, string> = new Map()): { ok: true; lines: string[] } | { ok: false; reason: string } {
  const labels = [...groups.keys()].sort();
  const layout = knockoutQualifierLines(labels.length, advancePerGroup);
  if (!layout.ok) return { ok: false, reason: layout.message };
  for (const label of labels) {
    const st = groups.get(label) as Standings;
    if (!st.complete) return { ok: false, reason: `Group ${label} is not finished: confirm every group result first.` };
    if (st.rows.length <= advancePerGroup) return { ok: false, reason: `Group ${label} has only ${st.rows.length}, so fewer than ${st.rows.length} must go through.` };
    const tie = st.rows.find((r) => r.tied && r.position <= advancePerGroup && !chosen.has(`${label}|${r.position}`));
    if (tie) return { ok: false, reason: `Group ${label} has a tie for place ${tie.position}. Choose who takes it on the Draw tab, for example by drawing lots.` };
  }
  const letter = new Map(labels.map((l, i) => [String.fromCharCode(65 + i), l]));
  const lines: string[] = [];
  for (const q of layout.lines) {
    if (q === null) { lines.push(BYE); continue; }
    const label = letter.get(q.group) as string;
    const who = chosen.get(`${label}|${q.position}`) ?? groups.get(label)?.rows.find((r) => r.position === q.position)?.entryId;
    if (!who) return { ok: false, reason: `Group ${label} has nobody in place ${q.position}.` };
    lines.push(who);
  }
  return { ok: true, lines };
}

// ----------------------------------------------------------------------------- making the knockout after the groups (D-150, D-161)

/** Where a groups + knockout event stands: is every group match there and confirmed, and is there a knockout already? */
export function groupStage(event: CompEventRow, slots: readonly CompSlotRow[], entries: readonly CompEntryRow[], matches: readonly CompMatchRow[]) {
  const groupMatches = plannedMatches(event, slots, entries, matches).planned.filter((p) => p.roundCode === 'group').length;
  const rows = matches.filter((m) => m.roundCode === 'group');
  return {
    /** How many group matches the draw needs; the knockout is numbered on from here. */
    groupMatches,
    rows,
    missing: Math.max(0, groupMatches - rows.length),
    unfinished: rows.filter((m) => !m.confirmed || !DECIDED_OR_ABANDONED.has(m.status)).length,
    abandoned: rows.filter((m) => m.confirmed && m.status === 'abandoned').length,
    hasKnockout: matches.some((m) => m.roundCode !== 'group'),
  };
}

/**
 * The knockout matches of a groups event, from its confirmed group results, or the plain reason they cannot be made: a knockout that
 * exists, group matches missing, open or abandoned, or a place left open by a tie or a withdrawn qualifier that `choices` does not settle.
 * admin_make_knockout (0037) checks the state again and stores them all or none.
 */
export function planKnockout(
  event: CompEventRow,
  slots: readonly CompSlotRow[],
  entries: readonly CompEntryRow[],
  matches: readonly CompMatchRow[],
  games: readonly CompGameRow[],
  advancePerGroup: number,
  choices: readonly PlaceChoice[] = [],
): { ok: true; matches: MakeKnockoutMatch[] } | { ok: false; reason: string } {
  const stage = groupStage(event, slots, entries, matches);
  const no = (reason: string) => ({ ok: false as const, reason });
  if (stage.hasKnockout) return no('This event already has knockout matches.');
  if (stage.missing > 0) return no('Some group matches are missing. Press "Update matches" first.');
  if (stage.unfinished > 0) return no(`${stage.unfinished} group ${stage.unfinished === 1 ? 'match has' : 'matches have'} no confirmed result yet.`);
  if (stage.abandoned > 0) return no(`${stage.abandoned} group ${stage.abandoned === 1 ? 'match was' : 'matches were'} abandoned without a winner, so the group order is not final and the knockout cannot be made here.`);
  const standings = groupStandings(slots, stage.rows, games);
  const confirmed = new Set(entries.filter((e) => e.status === 'confirmed').map((e) => e.id));
  // the shape and the group sizes first, so nobody is asked to settle a place that cannot be used anyway
  const every = new Map([...standings].flatMap(([label, st]) => st.rows.map((r, k) => [`${label}|${k + 1}`, r.entryId] as const)));
  const shape = knockoutLinesFromStandings(standings, advancePerGroup, every);
  if (!shape.ok) return shape;
  const settled = settlePlaces(standings, confirmed, advancePerGroup, choices);
  if (!settled.ok) return settled;
  const made = knockoutLinesFromStandings(standings, advancePerGroup, settled.places);
  if (!made.ok) return made;
  const plan = knockoutPlanned(made.lines, stage.groupMatches, []);
  if (plan.problems.length > 0) return no(plan.problems.join(' '));
  return { ok: true, matches: plan.planned.map((p) => ({ roundCode: p.roundCode, matchNumber: p.matchNumber, sideA: p.sideA, sideB: p.sideB })) };
}

/** The standings of every group of a groups draw from its confirmed results (games for the tie rules). */
export function groupStandings(
  slots: readonly CompSlotRow[],
  matches: readonly Pick<CompMatchRow, 'id' | 'roundCode' | 'confirmed' | 'sideA' | 'sideB' | 'status' | 'winnerSide'>[],
  games: readonly CompGameRow[],
): Map<string, Standings> {
  const members = new Map<string, string[]>();
  for (const s of [...slots].sort((a, b) => a.position - b.position)) {
    if (s.group === null || s.entryId === null) continue;
    members.set(s.group, [...(members.get(s.group) ?? []), s.entryId]);
  }
  const gamesOf = new Map<string, CompGameRow[]>();
  for (const g of games) gamesOf.set(g.matchId, [...(gamesOf.get(g.matchId) ?? []), g]);
  const results: StandingResult[] = matches
    .filter((m) => m.roundCode === 'group' && m.confirmed && m.sideA !== null && m.sideB !== null)
    .map((m) => ({ a: m.sideA as string, b: m.sideB as string, status: m.status, winner: m.winnerSide, games: (gamesOf.get(m.id) ?? []).sort((x, y) => x.gameNumber - y.gameNumber).map((g) => ({ a: g.a, b: g.b, finished: g.finished })) }));
  return new Map([...members].map(([label, ids]) => [label, computeStandings(ids, results)]));
}

/** What to create or change so the stored matches follow the draw (and, for a knockout, every confirmed result). Idempotent. */
export function planMatchSync(event: CompEventRow, slots: readonly CompSlotRow[], entries: readonly CompEntryRow[], matches: readonly CompMatchRow[], label: (m: { roundCode: RoundCode; matchNumber: number; groupLabel: string | null }) => string): MatchSyncPlan {
  const { planned, problems } = plannedMatches(event, slots, entries, matches);
  const byNumber = new Map(matches.map((m) => [m.matchNumber, m]));
  const plan: MatchSyncPlan = { creates: [], updates: [], problems: [...problems] };
  for (const p of planned) {
    const row = byNumber.get(p.matchNumber);
    if (!row) {
      plan.creates.push({ eventId: event.id, roundCode: p.roundCode, matchNumber: p.matchNumber, groupLabel: p.groupLabel, sideA: p.sideA, sideB: p.sideB, scheduledAt: null, courtId: null });
      continue;
    }
    if (row.sideA === p.sideA && row.sideB === p.sideB) continue;
    if (row.roundCode !== p.roundCode || row.groupLabel !== p.groupLabel) {
      plan.problems.push(`${label(row)} does not match the draw (it was entered by hand). Check it.`);
      continue;
    }
    if (row.confirmed || !EDITABLE.has(row.status)) {
      plan.problems.push(`${label(row)} already has a result or has started, so its players were not changed. Check it.`);
      continue;
    }
    const advanced: { side: Side; entryId: string }[] = [];
    if (p.sideA !== null && row.sideA !== p.sideA) advanced.push({ side: 'A', entryId: p.sideA });
    if (p.sideB !== null && row.sideB !== p.sideB) advanced.push({ side: 'B', entryId: p.sideB });
    plan.updates.push({
      id: row.id,
      expectedRevision: row.revision,
      record: { eventId: event.id, roundCode: row.roundCode, matchNumber: row.matchNumber, groupLabel: row.groupLabel, sideA: p.sideA, sideB: p.sideB, scheduledAt: row.scheduledAt, courtId: row.courtId },
      advanced,
    });
  }
  return plan;
}

/** Knockout only: for each match number, the match numbers that feed it (a final waits for both semi-finals). */
export function knockoutFeeders(slots: readonly CompSlotRow[]): Map<number, number[]> {
  return lineFeeders([...slots].sort((a, b) => a.position - b.position).map((s) => s.entryId ?? BYE));
}

/** knockoutFeeders over plain lines (an entry id or BYE). */
function lineFeeders(lines: readonly string[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  const made = createBracket([...lines]);
  if (!made.ok) return out;
  const index = new Map(made.bracket.matches.map((m, i) => [m.id, i + 1]));
  made.bracket.matches.forEach((m, i) => {
    if (m.state === 'bye' || m.state === 'void' || !m.next) return;
    const target = index.get(m.next.matchId);
    if (target === undefined) return;
    out.set(target, [...(out.get(target) ?? []), i + 1]);
  });
  return out;
}

/**
 * For each match number of an event, the match numbers it waits for (the planner and the clash report). In a groups + knockout event
 * the knockout follows its bracket when it was made from the groups; one added by hand waits, round by round, for every match of the
 * round before. A knockout match nothing else feeds waits for the group matches that are still open. A league has no order.
 */
export function eventFeeders(event: CompEventRow, slots: readonly CompSlotRow[], entries: readonly CompEntryRow[], matches: readonly CompMatchRow[]): Map<number, number[]> {
  if (event.format === 'knockout') return knockoutFeeders(slots);
  const out = new Map<number, number[]>();
  if (event.format !== 'groups_knockout') return out;
  const knockout = matches.filter((m) => m.roundCode !== 'group' && m.roundCode !== 'league');
  if (knockout.length === 0) return out;
  const { groupMatches } = groupStage(event, slots, entries, matches);
  const lines = storedKnockoutLines(groupMatches, matches);
  if (lines) {
    for (const [target, from] of lineFeeders(lines)) out.set(target + groupMatches, from.map((n) => n + groupMatches));
  } else {
    // the match for third place is played next to the final
    const size = (m: CompMatchRow): number => ROUND_SIZE[m.roundCode] ?? 2;
    for (const m of knockout) {
      const before = Math.min(...knockout.map(size).filter((s) => s > size(m)));
      out.set(m.matchNumber, knockout.filter((x) => size(x) === before).map((x) => x.matchNumber));
    }
  }
  const open = matches.filter((m) => m.roundCode === 'group' && !m.confirmed).map((m) => m.matchNumber);
  for (const m of knockout) if ((out.get(m.matchNumber) ?? []).length === 0) out.set(m.matchNumber, open);
  return out;
}

// ----------------------------------------------------------------------------- changing a draft draw by hand (D-143)

export type SwapPlan = { ok: true; slots: CompSlotRow[] } | { ok: false; reason: string };

/**
 * Swap what two places of a DRAFT draw hold: two entries change places, or an entry moves into an empty place (a bye) and leaves its
 * own place empty. Each place keeps its group, so in a groups draw a swap moves two entries between groups. Refused when nothing would
 * change or the draw would stop working: a first-round knockout match with nobody in it, a bracket the engine cannot build, or a group
 * left with fewer than two entries. The database checks the result again (admin_save_draw: confirmed entries only, none twice).
 */
export function swapDrawPlaces(format: CompEventRow['format'], slots: readonly CompSlotRow[], a: number, b: number): SwapPlan {
  if (a === b) return { ok: false, reason: 'Pick two different places.' };
  const sorted = [...slots].sort((x, y) => x.position - y.position);
  const ia = sorted.findIndex((s) => s.position === a);
  const ib = sorted.findIndex((s) => s.position === b);
  if (ia < 0 || ib < 0) return { ok: false, reason: 'That place is not in this draw. Open the event again.' };
  const sa = sorted[ia] as CompSlotRow;
  const sb = sorted[ib] as CompSlotRow;
  if (sa.entryId === null && sb.entryId === null) return { ok: false, reason: 'Both places are empty, so nothing would change.' };
  const next = sorted.map((s) => ({ ...s }));
  (next[ia] as CompSlotRow).entryId = sb.entryId;
  (next[ib] as CompSlotRow).entryId = sa.entryId;
  if (format === 'knockout') {
    for (let i = 0; i + 1 < next.length; i += 2) {
      if ((next[i] as CompSlotRow).entryId === null && (next[i + 1] as CompSlotRow).entryId === null) {
        return { ok: false, reason: 'That would leave a first-round match with nobody in it. Move a player into one of its two places instead.' };
      }
    }
    if (!createBracket(next.map((s) => s.entryId ?? BYE)).ok) return { ok: false, reason: 'The draw would not work after that change.' };
  } else if (format === 'groups_knockout') {
    const count = new Map<string, number>();
    for (const s of next) if (s.group !== null && s.entryId !== null) count.set(s.group, (count.get(s.group) ?? 0) + 1);
    for (const s of next) {
      if (s.group !== null && (count.get(s.group) ?? 0) < 2) return { ok: false, reason: `Group ${s.group} would have fewer than two entries.` };
    }
  }
  return { ok: true, slots: next };
}

// ----------------------------------------------------------------------------- double booking on one match changed by hand (D-145)

/** A match set by hand is taken to need this long when nothing else is known (the scheduler asks for the length each time). */
export const CLASH_MINUTES = 30;

/**
 * Why a match set by hand at `scheduledAt` on `courtId` would clash with another match of the same tournament, or null: the same court,
 * or a player of either side already playing, within CLASH_MINUTES of its start. Decided, abandoned, cancelled and postponed matches
 * and matches without a time are ignored.
 */
export function manualClash(
  target: { id: string | null; sideA: string | null; sideB: string | null; scheduledAt: string | null; courtId: string | null },
  others: readonly CompMatchRow[],
  entryPlayers: ReadonlyMap<string, readonly string[]>,
  describe: (m: CompMatchRow) => string,
  minutes = CLASH_MINUTES,
): { field: 'courtId' | 'scheduledAt'; message: string } | null {
  if (target.scheduledAt === null) return null;
  const start = Date.parse(target.scheduledAt);
  const window = minutes * 60_000;
  const players = new Set([target.sideA, target.sideB].flatMap((e) => (e ? [...(entryPlayers.get(e) ?? [])] : [])));
  for (const m of others) {
    if (m.id === target.id || m.scheduledAt === null) continue;
    if (DECIDED_OR_ABANDONED.has(m.status) || m.status === 'cancelled' || m.status === 'postponed') continue;
    const at = Date.parse(m.scheduledAt);
    if (Math.abs(at - start) >= window) continue;
    if (target.courtId !== null && m.courtId === target.courtId) {
      return { field: 'courtId', message: `That court already has ${describe(m)} within ${minutes} minutes of this time. Pick another court or time.` };
    }
    const theirs = [m.sideA, m.sideB].flatMap((e) => (e ? [...(entryPlayers.get(e) ?? [])] : []));
    if (theirs.some((p) => players.has(p))) {
      return { field: 'scheduledAt', message: `A player in this match also plays ${describe(m)} within ${minutes} minutes of this time. Pick another time.` };
    }
  }
  return null;
}

/**
 * D-148: in a published knockout draw, who may stand in a later-round match set by hand: the entries already there (put there by the
 * draw or by an earlier confirmed result) and the winners of the confirmed matches that feed it. Returns the refusal text, or null.
 * Matches no feeder points at (first round) are not checked here.
 */
export function laterRoundSideProblem(
  target: { id: string | null; matchNumber: number; sideA: string | null; sideB: string | null },
  slots: readonly CompSlotRow[],
  matches: readonly CompMatchRow[],
): string | null {
  const from = knockoutFeeders(slots).get(target.matchNumber);
  if (!from || from.length === 0) return null;
  const byNumber = new Map(matches.map((m) => [m.matchNumber, m]));
  const stored = target.id === null ? undefined : matches.find((m) => m.id === target.id);
  const allowed = new Set<string>([stored?.sideA, stored?.sideB].filter((x): x is string => typeof x === 'string'));
  for (const n of from) {
    const f = byNumber.get(n);
    if (!f || !f.confirmed || f.winnerSide === null) continue;
    const w = f.winnerSide === 'A' ? f.sideA : f.sideB;
    if (w) allowed.add(w);
  }
  for (const side of [target.sideA, target.sideB]) {
    if (side !== null && !allowed.has(side)) return 'Only the winner of a confirmed earlier match can play in this match. Confirm the result of the earlier match first.';
  }
  return null;
}
