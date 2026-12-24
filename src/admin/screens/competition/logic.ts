// Pure helpers for the competition admin screens (D-108 to D-114). No React, no I/O, no clock (callers pass `today`): every decision the
// screens make (the sub-route, plain-English labels, the ruleset in words, live result checks, the draw preview with "Protected player",
// schedule windows, the points-table form) lives here so Vitest can test it in Node (tests/admin-ui/competition-logic.test.ts).
//
// Two kinds of preview:
//   owner  - what the owner sees in the admin: real names, protected players included (the admin is owner-only, D-012 allows it).
//   public - what a visitor would see: anyone protected (not adult_confirmed, or any entry of a junior event, D-109) is "Protected
//            player", through the same fail-closed helpers the public components use (src/components/competition/helpers.ts).
import { checkResult } from '../../../lib/admin/competition/result';
import { BYE } from '../../../lib/competition/brackets';
import { bracketForLines, CLASH_MINUTES, DECIDED_OR_ABANDONED, groupStandings, manualClash, openPlaces, storedKnockoutLines, swapDrawPlaces, type OpenPlace } from '../../../lib/admin/competition/draw';
import { playersPerEntry, pointsTableProblems } from '../../../lib/admin/competition/validate';
import type {
  ApprovedPointsTable,
  AutoKnockout,
  CompSlotRow,
  CompetitionEntryDto,
  CompetitionEventDetail,
  CompetitionMatchDto,
  CompetitionRankingRowDto,
  EventFormat,
  EventStatus,
  EntryStatus,
  DrawStatus,
  EntryPaymentStatus,
  Finish,
  MatchSyncOutcome,
  MatchVideo,
  PointsTableRecord,
  RecordResultRecord,
  ResultStatus,
} from '../../../lib/admin/competition/types';
import type { StoreResult } from '../../../lib/admin/types';
import { watchUrl } from '../../../content/live';
import { CATEGORY_LABELS } from '../../../lib/archive/labels';
import { TOURNAMENT_LEVELS } from '../../../lib/archive/types';
import { isCompetitionAgeGroup, isJuniorAgeGroup } from '../../../lib/competition/db';
import { bwfMaxSeeds } from '../../../lib/competition/draws/bracket';
import { computeStandings } from '../../../lib/competition/public/standings';
import type { Ruleset } from '../../../lib/competition/scoring';
import { FINISHES } from '../../../lib/competition/stats/ranking';
import type { Side } from '../../../lib/competition/types';
import { isHhMm, isIsoDate } from '../../../lib/dates';
import { JUNIOR_CATEGORIES, type Category } from '../../../lib/parser/types';
import {
  bracketColumns,
  bracketMatchSummary,
  formatDateIst,
  formatTimeIst,
  gamesText,
  istDateOf,
  playRoundRank,
  PROTECTED_LABEL,
  roundLabel,
  sideClub,
  sideName,
  statusText,
  type BracketColumn,
  type BracketMatchView,
  type PlayerRef,
  type SlotView,
} from '../../../components/competition/helpers';
import { messageFor } from '../../messages';

export { PROTECTED_LABEL };

// ----------------------------------------------------------------------------- sub-routes inside #/competitions

export const EVENT_TABS = ['entries', 'draw', 'matches'] as const;
export type EventTab = (typeof EVENT_TABS)[number];
export const EVENT_TAB_LABEL: Record<EventTab, string> = { entries: 'Entries', draw: 'Draw', matches: 'Matches and results' };

export type CompView =
  | { view: 'home' }
  | { view: 'event'; eventId: string; tab: EventTab }
  | { view: 'newEvent'; tournamentId: string }
  | { view: 'editEvent'; eventId: string }
  | { view: 'tournament'; tournamentId: string }
  | { view: 'overview'; tournamentId: string }
  | { view: 'sheet'; eventId: string }
  | { view: 'order'; tournamentId: string }
  | { view: 'rankings' };

const ID_RE = /^[A-Za-z0-9-]{1,64}$/;

/** `#/competitions/event/<id>/draw` -> the view. Anything unreadable falls back to the competitions home (never throws). */
export function parseCompHash(hash: string): CompView {
  const parts = hash.replace(/^#\/?/, '').split('?')[0]!.split('/').filter((p) => p !== '');
  if (parts[0] !== 'competitions') return { view: 'home' };
  const [, kind, id, tab] = parts;
  const okId = typeof id === 'string' && ID_RE.test(id);
  if (kind === 'rankings') return { view: 'rankings' };
  if (kind === 'event' && okId) return { view: 'event', eventId: id, tab: (EVENT_TABS as readonly string[]).includes(tab ?? '') ? (tab as EventTab) : 'entries' };
  if (kind === 'new' && okId) return { view: 'newEvent', tournamentId: id };
  if (kind === 'edit' && okId) return { view: 'editEvent', eventId: id };
  if (kind === 'sheet' && okId) return { view: 'sheet', eventId: id };
  if (kind === 'order' && okId) return { view: 'order', tournamentId: id };
  if (kind === 'tournament' && okId) return { view: 'tournament', tournamentId: id };
  if (kind === 'overview' && okId) return { view: 'overview', tournamentId: id };
  return { view: 'home' };
}

export function compHash(v: CompView): string {
  switch (v.view) {
    case 'home':
      return '#/competitions';
    case 'event':
      return `#/competitions/event/${v.eventId}/${v.tab}`;
    case 'newEvent':
      return `#/competitions/new/${v.tournamentId}`;
    case 'editEvent':
      return `#/competitions/edit/${v.eventId}`;
    case 'tournament':
      return `#/competitions/tournament/${v.tournamentId}`;
    case 'overview':
      return `#/competitions/overview/${v.tournamentId}`;
    case 'sheet':
      return `#/competitions/sheet/${v.eventId}`;
    case 'order':
      return `#/competitions/order/${v.tournamentId}`;
    case 'rankings':
      return '#/competitions/rankings';
  }
}

// ----------------------------------------------------------------------------- words

export const FORMAT_LABEL: Record<EventFormat, string> = {
  knockout: 'Knockout',
  round_robin: 'League (everyone plays everyone)',
  groups_knockout: 'Groups, then knockout',
};
export const FORMAT_HELP: Record<EventFormat, string> = {
  knockout: 'Lose once and you are out. Byes are added when the number of players is not 4, 8, 16 and so on.',
  round_robin: 'Every player or pair plays every other one. Good for small events.',
  groups_knockout: 'Players are split into groups that play a league; the best of each group go into a knockout. When the last group result is confirmed the knockout is made by itself, and winners then move on by themselves.',
};
export const EVENT_STATUS_LABEL: Record<EventStatus, string> = { draft: 'Being set up', open: 'Open', closed: 'Closed' };
export const EVENT_STATUS_HELP: Record<EventStatus, string> = {
  draft: 'Still being set up. A draw cannot be published yet.',
  open: 'Entries are being taken and the draw can be published.',
  closed: 'Finished or no longer taking changes.',
};
export const ENTRY_STATUS_LABEL: Record<EntryStatus, string> = { pending: 'Waiting for your check', confirmed: 'Confirmed', waitlisted: 'Waiting list', withdrawn: 'Withdrawn', rejected: 'Rejected' };
export const DRAW_STATUS_LABEL: Record<DrawStatus, string> = { draft: 'Draft (not published)', published: 'Published', locked: 'Locked' };

export const RESULT_STATUS_LABEL: Record<ResultStatus, string> = { completed: 'Played to the end', walkover: 'Walkover', retired: 'Retired during the match', abandoned: 'Abandoned (nobody won)' };
export const RESULT_STATUS_HELP: Record<ResultStatus, string> = {
  completed: 'The match was played to the end. Type the score of every game.',
  walkover: 'One side did not play at all (did not turn up, or withdrew before the match). Type no games; choose the side that goes through.',
  retired: 'A player stopped during the match, for example through injury. Type every finished game and the game that was being played when they stopped, then choose the side that stopped. The other side wins.',
  abandoned: 'The match was stopped and nobody won, for example the hall had to close. Type any games played so far. Nobody goes through.',
};

export const FINISH_LABEL: Record<Finish, string> = {
  W: 'Winner',
  F: 'Runner-up (lost the final)',
  SF: 'Lost in the semi-final',
  QF: 'Lost in the quarter-final',
  R16: 'Lost in the last 16',
  R32: 'Lost in the last 32',
  R64: 'Lost in the last 64',
  R128: 'Lost in the last 128',
  group: 'Out in the group stage',
  league: 'Played in a league',
};

export const LEVEL_LABEL: Record<(typeof TOURNAMENT_LEVELS)[number], string> = {
  district: 'District', state: 'State', zonal: 'Zonal', national: 'National', open: 'Open', corporate: 'Corporate', veterans: 'Veterans', school_college: 'School or college', other: 'Other',
};

export const categoryWords = (c: Category | string): string => CATEGORY_LABELS[c] ?? c;

/** "Men's singles U19" or "Women's doubles". */
export function eventTitle(e: { category: Category | string; ageGroup: string | null }): string {
  return `${categoryWords(e.category)}${e.ageGroup ? ` ${e.ageGroup}` : ''}`;
}

/** A junior event names nobody on the public site (D-109). Fail closed: an unreadable age group counts as junior. */
export function isJuniorEvent(category: Category, ageGroup: string | null): boolean {
  return (JUNIOR_CATEGORIES as readonly string[]).includes(category) || isJuniorAgeGroup(ageGroup);
}

/** Age groups offered in the form (all accepted by the database pattern). Empty = no age group (open to everyone). */
export const AGE_GROUP_OPTIONS = ['', 'U9', 'U11', 'U13', 'U15', 'U17', 'U19', 'senior', 'open', '35+', '40+', '45+', '50+', '55+', '60+', 'veterans', 'masters'] as const;
export const ageGroupWords = (g: string): string => (g === '' ? 'None (open to all ages)' : /^U\d+$/.test(g) ? `Under ${g.slice(1)} (${g})` : /^\d+\+$/.test(g) ? `${g.slice(0, -1)} and over (${g})` : g.charAt(0).toUpperCase() + g.slice(1));
export const ageGroupOk = (g: string | null): boolean => isCompetitionAgeGroup(g);

export const playersNeeded = (c: Category): 1 | 2 => playersPerEntry(c);

// ----------------------------------------------------------------------------- rulesets


export { presetKeyFor, RULESET_PRESETS, rulesetWords, type RulesetPreset } from '../../../lib/competition/scoring/presets';

// ----------------------------------------------------------------------------- reasons and refusals

export const REASON_MIN = 3;
export const REASON_MAX = 500;

/** A typed reason: null when fine, else a sentence. */
export function reasonProblem(text: string): string | null {
  const t = text.trim();
  if (t.length < REASON_MIN) return `Write a short reason (at least ${REASON_MIN} letters).`;
  if (t.length > REASON_MAX) return `Keep the reason to ${REASON_MAX} characters or fewer.`;
  return null;
}

const COMP_STALE = 'Someone or something changed this since you opened it. The screen has been loaded again: check it and make your change once more.';

/** The sentence to show for a refused competition action: the server's own plain sentence when it sent one, else the generic text. */
export function failureText(r: StoreResult<unknown>): string {
  if (r.ok) return '';
  const errors = r.errors ?? {};
  if (typeof errors['form'] === 'string' && errors['form'] !== '') return errors['form'];
  const first = Object.values(errors).find((v) => typeof v === 'string' && v !== '');
  if (first) return first;
  return r.code === 'STALE' ? COMP_STALE : messageFor(r.code);
}

/** Field errors of a refused action (the `form` sentence is shown separately). */
export function fieldErrors(r: StoreResult<unknown>): Record<string, string> {
  if (r.ok || !r.errors) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(r.errors)) if (k !== 'form' && typeof v === 'string') out[k] = v;
  return out;
}

// ----------------------------------------------------------------------------- whole numbers typed in a form

/** '' -> null; ' 12 ' -> 12; anything else (12.5, -1, 1e3, abc) -> NaN. */
export function parseWhole(text: string, maxDigits = 7): number | null {
  const t = text.trim();
  if (t === '') return null;
  return t.length <= maxDigits && /^\d+$/.test(t) ? Number(t) : Number.NaN;
}

/**
 * The limits the server checks (handler zod schemas and validate.ts), repeated here so the form says the exact range before sending.
 * tests/admin-ui/competition-logic.test.ts checks them against the server's handler.
 */
export const COMP_LIMITS = {
  /** The draw number: the server's random draw seed is a full 32-bit number (0 to 4,294,967,295, often 10 digits). */
  drawNumber: { min: 0, max: 4_294_967_295 },
  seed: { min: 1, max: 256 },
  seeds: { min: 0, max: 64 },
  groupCount: { min: 1, max: 26 },
  advancePerGroup: { min: 1, max: 64 },
  capacity: { min: 2, max: 1024 },
  durationMinutes: { min: 5, max: 300 },
  restMinutes: { min: 0, max: 600 },
  playingDays: { min: 1, max: 14 },
} as const;

/** A whole number in [min, max]: '' -> null; a bad or out-of-range value -> NaN. */
export function parseInRange(text: string, range: { readonly min: number; readonly max: number }): number | null {
  const n = parseWhole(text, String(range.max).length);
  if (n === null) return null;
  return Number.isNaN(n) || n < range.min || n > range.max ? Number.NaN : n;
}

/** A draw number typed by the owner: '' -> null (a new random draw); 0 to 4294967295 -> that number; anything else -> NaN. */
export const parseDrawNumber = (text: string): number | null => parseInRange(text, COMP_LIMITS.drawNumber);

// ----------------------------------------------------------------------------- players and entries

export interface PlayerLike {
  displayName: string;
  isProtected: boolean;
}

/** The owner's view of an entry: names joined with " / " (protected players included, the owner may see them). */
export function ownerEntryName(e: Pick<CompetitionEntryDto, 'players'>): string {
  return e.players.map((p) => p.displayName).join(' / ') || 'No players';
}

/** The public view of an entry: "Protected player" for anyone protected, or for every player of a protected entry (fail closed). */
export function publicEntryName(e: Pick<CompetitionEntryDto, 'players' | 'isProtected'>): string {
  return sideName(publicRefs(e));
}

function publicRefs(e: Pick<CompetitionEntryDto, 'players' | 'isProtected'>): PlayerRef[] {
  return e.players.map((p) => (e.isProtected || p.isProtected ? { name: null, protected: true } : { name: p.displayName, protected: false, club: p.academy ?? null }));
}

export type PreviewMode = 'owner' | 'public';

/** The players of an entry for one of the two views; the club comes along only where the name does. */
export function refsFor(e: Pick<CompetitionEntryDto, 'players' | 'isProtected'>, mode: PreviewMode): PlayerRef[] {
  return mode === 'owner' ? e.players.map((p) => ({ name: p.displayName, protected: false, club: p.academy ?? null })) : publicRefs(e);
}

function slotFor(entryId: string | null | undefined, entries: ReadonlyMap<string, CompetitionEntryDto>, mode: PreviewMode): SlotView {
  if (!entryId) return { kind: 'tbd' };
  const e = entries.get(entryId);
  if (!e) return { kind: 'entry', players: [{ name: null, protected: true }] };
  const players = refsFor(e, mode);
  return { kind: 'entry', players, seed: e.seed };
}

/**
 * The knockout bracket of a draw (slots by line, byes as null), round by round, earliest round first. Results are applied only when
 * confirmed (the server does the same). In the public view only a confirmed result shows a winner or a score.
 */
export function knockoutPreview(
  slots: readonly CompSlotRow[],
  entries: readonly CompetitionEntryDto[],
  matches: readonly CompetitionMatchDto[],
  mode: PreviewMode,
): { columns: BracketColumn[]; problems: string[]; unconfirmed: string[] } {
  return bracketPreview([...slots].sort((a, b) => a.position - b.position).map((s) => s.entryId ?? BYE), 0, entries, matches, mode);
}

/** knockoutPreview over plain lines; the knockout's matches are numbered on from `offset` (the group matches before it, D-150). */
function bracketPreview(
  lines: readonly string[],
  offset: number,
  entries: readonly CompetitionEntryDto[],
  allMatches: readonly CompetitionMatchDto[],
  mode: PreviewMode,
  confirmedOnly = mode === 'public',
): { columns: BracketColumn[]; problems: string[]; unconfirmed: string[] } {
  const matches = allMatches.filter((m) => m.matchNumber > offset).map((m) => ({ ...m, matchNumber: m.matchNumber - offset }));
  const { bracket, problems } = bracketForLines(lines, matches.map((m) => ({ ...m, eventId: '' })));
  if (!bracket) return { columns: [], problems, unconfirmed: [] };
  /** Owner view only: the bracket ids whose result is shown although it is not confirmed yet (the screen marks them). */
  const unconfirmed: string[] = [];
  const byEntry = new Map(entries.map((e) => [e.id, e]));
  const byNumber = new Map(matches.map((m) => [m.matchNumber, m]));
  const view = (i: number): BracketMatchView | null => {
    const m = bracket.matches[i]!;
    if (m.state === 'void') return null;
    const dto = byNumber.get(i + 1);
    const show = dto && (!confirmedOnly || dto.confirmed);
    if (show && !dto.confirmed && (dto.winnerSide !== null || dto.games.length > 0)) unconfirmed.push(`${m.id}`);
    const toSlot = (s: (typeof m)['a']): SlotView => (s.kind === 'bye' ? { kind: 'bye' } : s.kind === 'tbd' ? { kind: 'tbd' } : slotFor(s.entryId, byEntry, mode));
    return { id: `${m.id}`, a: toSlot(m.a), b: toSlot(m.b), status: show ? dto.status : 'scheduled', winner: show ? dto.winnerSide : null, games: show ? dto.games : [],
      matchNumber: dto ? dto.matchNumber + offset : null, startsAt: dto?.scheduledAt ?? null, court: dto?.courtLabel ?? null };
  };
  const rounds = bracket.rounds.map((code) => ({
    code,
    matches: bracket.matches.map((m, i) => (m.round === code ? view(i) : null)).filter((x): x is BracketMatchView => x !== null),
  }));
  return { columns: bracketColumns(rounds), problems, unconfirmed };
}

export { bracketMatchSummary };

/** League and group draws: the groups in slot order ("Group A" ... or one "Everyone plays everyone" list). */
export function groupPreview(slots: readonly CompSlotRow[], entries: readonly CompetitionEntryDto[], mode: PreviewMode): { label: string; names: string[]; /** The place in the draw of each name. */ positions: number[] }[] {
  const byEntry = new Map(entries.map((e) => [e.id, e]));
  const out: { label: string; names: string[]; positions: number[] }[] = [];
  for (const s of [...slots].sort((a, b) => a.position - b.position)) {
    if (s.entryId === null) continue;
    const label = s.group ? `Group ${s.group}` : 'Everyone plays everyone';
    let g = out[out.length - 1];
    if (!g || g.label !== label) {
      g = { label, names: [], positions: [] };
      out.push(g);
    }
    const e = byEntry.get(s.entryId);
    g.names.push(e ? (mode === 'owner' ? ownerEntryName(e) : publicEntryName(e)) : PROTECTED_LABEL);
    g.positions.push(s.position);
  }
  return out;
}

/** The two sides of a match for the owner: entry names, or "To be decided". */
export function matchSides(m: Pick<CompetitionMatchDto, 'sideA' | 'sideB'>, entries: readonly CompetitionEntryDto[]): { a: string; b: string } {
  const by = new Map(entries.map((e) => [e.id, e]));
  const name = (id: string | null) => (id ? (by.get(id) ? ownerEntryName(by.get(id)!) : 'Unknown entry') : 'To be decided');
  return { a: name(m.sideA), b: name(m.sideB) };
}

// ----------------------------------------------------------------------------- changing a draft draw by tapping, and what to watch

/** One place of a draft draw picked, or two (the screen then asks before it swaps them). */
export interface PlacePick {
  /** drawKey() of the draw it was picked in. */
  drawKey: string;
  a: number;
  b: number | null;
}

/** The pick after a tap: the first tap picks, the second adds the other place, and tapping a picked place takes it back. */
export function tapPlace(pick: PlacePick | null, drawKey: string, position: number): PlacePick | null {
  if (!pick || pick.drawKey !== drawKey) return { drawKey, a: position, b: null };
  if (pick.a === position) return pick.b === null ? null : { drawKey, a: pick.b, b: null };
  return { drawKey, a: pick.a, b: pick.b === position ? null : position };
}

/** What a pick belongs to: making a draft again keeps the id of the draw, so who stands where is part of it. */
export const drawKey = (d: { id: string; slots: readonly CompSlotRow[] }): string =>
  [d.id, ...[...d.slots].sort((x, y) => x.position - y.position).map((s) => `${s.position}=${s.entryId ?? ''}`)].join('|');

/** When a published draw reaches the website, for the publish question. `pagesOn`: the public competition pages are switched on. */
export const publishReach = (pagesOn: boolean): string =>
  pagesOn ? 'It shows on powersmash.in after the next website update.' : 'It is not on the website until the public competition pages are switched on.';

/** Why these two places cannot be swapped (the same check the server makes), or null. */
export function swapProblem(format: EventFormat, slots: readonly CompSlotRow[], a: number, b: number): string | null {
  const plan = swapDrawPlaces(format, slots, a, b);
  return plan.ok ? null : plan.reason;
}

/** The two places (A, B) of each first-round match by its id in the preview: places 2k-1 and 2k are match k. */
export function firstRoundPlaces(slots: readonly CompSlotRow[], columns: readonly BracketColumn[]): Map<string, { a: CompSlotRow; b: CompSlotRow }> {
  const sorted = [...slots].sort((x, y) => x.position - y.position);
  const out = new Map<string, { a: CompSlotRow; b: CompSlotRow }>();
  // the id ends in the match's own number in its round ("QF-3"): a pair of two empty places is not shown, so counting would go wrong
  for (const m of columns[0]?.matches ?? []) {
    const k = Number(m.id.slice(m.id.lastIndexOf('-') + 1));
    const a = sorted[2 * k - 2];
    const b = sorted[2 * k - 1];
    if (a && b) out.set(m.id, { a, b });
  }
  return out;
}

type ClubAndDistrict = { academy?: string | null; district?: string | null };

/** What an entry stands for when players are kept apart: the player's own, or the one both players of a pair share (as the draw does). */
function commonOf(players: readonly ClubAndDistrict[], field: keyof ClubAndDistrict): string | null {
  const all = players.map((p) => p[field]?.trim() || null);
  const first = all[0] ?? null;
  return first !== null && all.every((x) => x?.toLowerCase() === first.toLowerCase()) ? first : null;
}

export interface FirstRoundShare {
  /** The first-round match, from 1. */
  match: number;
  club: string | null;
  district: string | null;
}

/** The first-round matches of a knockout draw whose two sides share a club or a district, from the stored places. */
export function firstRoundShares(d: Pick<CompetitionEventDetail, 'event' | 'draw' | 'entries'>): FirstRoundShare[] {
  if (!d.draw || d.event.format !== 'knockout') return [];
  const byId = new Map(d.entries.map((e) => [e.id, e]));
  const sorted = [...d.draw.slots].sort((x, y) => x.position - y.position);
  const out: FirstRoundShare[] = [];
  for (let i = 0; i + 1 < sorted.length; i += 2) {
    const a = byId.get(sorted[i]!.entryId ?? '');
    const b = byId.get(sorted[i + 1]!.entryId ?? '');
    if (!a || !b) continue;
    const both = (field: keyof ClubAndDistrict): string | null => {
      const x = commonOf(a.players, field);
      return x !== null && x.toLowerCase() === commonOf(b.players, field)?.toLowerCase() ? x : null;
    };
    const club = both('academy');
    const district = both('district');
    if (club !== null || district !== null) out.push({ match: i / 2 + 1, club, district });
  }
  return out;
}

/** "Same club: Demo Academy. Same district: Salem." */
export function shareWords(s: Pick<FirstRoundShare, 'club' | 'district'>): string {
  return [s.club ? `Same club: ${s.club}.` : '', s.district ? `Same district: ${s.district}.` : ''].filter(Boolean).join(' ');
}

/** The BWF's number of seeds for this many entries: advice only, never a refusal. `typed` is the number in the box (null or NaN = none). */
export function seedsNote(entries: number, typed: number | null): string {
  if (entries < 2) return '';
  const most = bwfMaxSeeds(entries);
  const over = typed !== null && !Number.isNaN(typed) && typed > most;
  return `The BWF uses at most ${most} seeds for ${entries} entries.${over ? ' You can still use more.' : ''}`;
}

/** Where the knockout of a groups event stands. 'due' = every group result is confirmed but there is no knockout yet. */
export function knockoutStage(d: Pick<CompetitionEventDetail, 'event' | 'draw' | 'matches'>): 'none' | 'groups' | 'due' | 'made' {
  if (d.event.format !== 'groups_knockout' || !d.draw || d.draw.status === 'draft') return 'none';
  if (d.matches.some((m) => m.roundCode !== 'group')) return 'made';
  return d.matches.length > 0 && d.matches.every((m) => m.confirmed) ? 'due' : 'groups';
}

// ----------------------------------------------------------------------------- entry fees marked on an entry (D-159)

export const PAYMENT_LABEL: Record<EntryPaymentStatus, string> = { pending: 'Not paid', paid: 'Paid', waived: 'Fee waived' };

export const paymentOf = (e: Pick<CompetitionEntryDto, 'payment'>): EntryPaymentStatus => e.payment ?? 'pending';

export const unpaidCount = (entries: readonly Pick<CompetitionEntryDto, 'payment'>[]): number => entries.filter((e) => paymentOf(e) === 'pending').length;

/** What the Entries tab says about the fees. `fee`: the event's fee in paise; undefined = not known here (an organizer's read has none). */
export function feeSummary(entries: readonly Pick<CompetitionEntryDto, 'payment'>[], fee: number | null | undefined): { noFee: boolean; words: string } {
  if (fee === 0) return { noFee: true, words: 'Entry is free, so nobody is shown as not paid.' };
  if (fee === null) return { noFee: true, words: 'No entry fee is set, so nobody is shown as not paid.' };
  const unpaid = unpaidCount(entries);
  if (unpaid === 0) return { noFee: false, words: 'Every entry is paid or has its fee waived.' };
  return { noFee: false, words: `${unpaid} of ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'} not paid.` };
}

/** A fee paid with a website registration is checked under Registrations and does not mark the entry, so nobody should be asked to pay twice. */
export const websiteFeeNote = (owner: boolean): string =>
  owner
    ? 'A fee you checked under Registrations is marked here when you add the player from there, not when the entry was typed by hand.'
    : 'A fee paid through the website may not be marked yet: ask the owner before you ask a player to pay.';

// ----------------------------------------------------------------------------- a match: live scorer, abandoned, video (D-159, D-160)

const LIVE_SCORABLE = new Set<string>(['scheduled', 'ready', 'live', 'paused']);

export const isBeingScored = (m: Pick<CompetitionMatchDto, 'status'>): boolean => m.status === 'live' || m.status === 'paused';

/** The address of the live scorer for one match, or null when the match cannot be scored there. */
export function scoreHref(m: Pick<CompetitionMatchDto, 'id' | 'status' | 'confirmed' | 'sideA' | 'sideB'>): string | null {
  return !m.confirmed && m.sideA !== null && m.sideB !== null && LIVE_SCORABLE.has(m.status) ? `#/scoring/match/${m.id}` : null;
}

export const ABANDONED_NOTE = 'An abandoned match cannot be confirmed, because nobody won. Once it is played again, press "Change the result" and type the new score; if one side cannot play, record a walkover.';

/** The YouTube page of a match video, at its start time. */
export function videoHref(v: MatchVideo): string | null {
  const url = watchUrl(v.videoId);
  return url && v.startSeconds ? `${url}&t=${v.startSeconds}s` : url;
}

/** 3723 -> "1:02:03"; 90 -> "1:30". */
export function clockText(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}:${two(m)}:${two(seconds % 60)}` : `${m}:${two(seconds % 60)}`;
}

/** Why the website will not show the video of this match, or null when it may (fail closed: an unknown entry counts as protected). */
export function videoHiddenReason(d: Pick<CompetitionEventDetail, 'event' | 'entries'>, m: Pick<CompetitionMatchDto, 'sideA' | 'sideB'>): string | null {
  if (d.event.isJunior) return 'This is a junior event, so the video link stays hidden on the website.';
  if (m.sideA === null || m.sideB === null) return 'The video link stays hidden on the website until both sides are known.';
  const open = (id: string) => d.entries.find((e) => e.id === id)?.isProtected === false;
  return open(m.sideA) && open(m.sideB) ? null : 'A player here shows as "Protected player", so the video link stays hidden on the website.';
}

// ----------------------------------------------------------------------------- the draw sheet (D-156)

/** Letters of name and club that fit on one printed line of a 32-line sheet. */
const SHEET_LINE = 27;

/** 16 first-round matches a sheet, or 8 when a name with its club needs a second line (pairs, long names), so nothing is cut off. */
export function matchesPerSheet(columns: readonly BracketColumn[]): 8 | 16 {
  const long = (s: SlotView): boolean => s.kind === 'entry' && sideName(s.players).length + sideClub(s.players).length > SHEET_LINE;
  return columns.some((c) => c.matches.some((m) => long(m.a) || long(m.b))) ? 8 : 16;
}

export interface SheetPart {
  title: string;
  columns: BracketColumn[];
}

/**
 * A bracket cut into sheets that fit a page: `perSheet` first-round matches each (a power of two), every part followed to its
 * own winner, then one last part with the remaining rounds. A small draw is one part.
 */
export function sheetParts(columns: readonly BracketColumn[], perSheet = matchesPerSheet(columns)): SheetPart[] {
  const main = columns.filter((c) => c.code !== '3P');
  const first = main[0]?.matches.length ?? 0;
  if (first <= perSheet) return first === 0 ? [] : [{ title: '', columns: [...columns] }];
  const count = first / perSheet;
  const depth = Math.log2(perSheet) + 1;
  const parts: SheetPart[] = Array.from({ length: count }, (_, p) => ({
    title: `Part ${p + 1} of ${count}`,
    columns: main.slice(0, depth).map((c, i) => {
      const size = perSheet / 2 ** i;
      return { ...c, matches: c.matches.slice(p * size, (p + 1) * size) };
    }),
  }));
  return [...parts, { title: 'Last rounds', columns: [...main.slice(depth), ...columns.filter((c) => c.code === '3P')] }];
}

/** The knockout of an event for the draw sheet: the whole draw, or the stage after the groups once it is made. */
export function sheetBracket(d: CompetitionEventDetail, mode: PreviewMode): BracketColumn[] {
  if (!d.draw) return [];
  // confirmed results only, in both views: a printed sheet must not show a winner who may still change
  if (d.event.format === 'knockout') {
    const lines = [...d.draw.slots].sort((a, b) => a.position - b.position).map((s) => s.entryId ?? BYE);
    return bracketPreview(lines, 0, d.entries, d.matches, mode, true).columns;
  }
  if (d.event.format !== 'groups_knockout') return [];
  const sizes = new Map<string, number>();
  for (const s of d.draw.slots) if (s.group !== null && s.entryId !== null) sizes.set(s.group, (sizes.get(s.group) ?? 0) + 1);
  const groupMatches = [...sizes.values()].reduce((n, k) => n + (k * (k - 1)) / 2, 0);
  const lines = storedKnockoutLines(groupMatches, d.matches.map((m) => ({ ...m, eventId: '' })));
  return lines ? bracketPreview(lines, groupMatches, d.entries, d.matches, mode, true).columns : [];
}

export interface SheetGroupRow {
  entryId: string;
  name: string;
  club: string;
  seed: number | null;
  /** Against each entry of the group in the same order: the score from this row's side, '' while not confirmed, null against itself. */
  cells: (string | null)[];
  won: number;
  games: string;
  points: string;
  /** '' until the group has a confirmed result; "=2" when shared. */
  position: string;
}

/** The groups (or the one league) of a draw as cross tables with the standings, confirmed results only. */
export function sheetGroups(d: CompetitionEventDetail, mode: PreviewMode): { label: string; rows: SheetGroupRow[] }[] {
  if (!d.draw || d.event.format === 'knockout') return [];
  const members = new Map<string, string[]>();
  for (const s of [...d.draw.slots].sort((a, b) => a.position - b.position)) {
    if (s.entryId !== null) members.set(s.group ?? '', [...(members.get(s.group ?? '') ?? []), s.entryId]);
  }
  const byId = new Map(d.entries.map((e) => [e.id, e]));
  const played = d.matches.filter((m) => (m.roundCode === 'group' || m.roundCode === 'league') && m.confirmed && m.sideA !== null && m.sideB !== null);
  const results = played.map((m) => ({ a: m.sideA as string, b: m.sideB as string, status: m.status, winner: m.winnerSide, games: m.games }));
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  return [...members].map(([label, ids]) => {
    const table = new Map(computeStandings(ids, results).rows.map((r) => [r.entryId, r]));
    const anyPlayed = [...table.values()].some((r) => r.played > 0);
    return {
      label: label === '' ? 'Everyone plays everyone' : `Group ${label}`,
      rows: ids.map((id) => {
        const e = byId.get(id);
        const refs = e ? refsFor(e, mode) : [{ name: null, protected: true }];
        const r = table.get(id);
        const cells = ids.map((other) => {
          if (other === id) return null;
          const m = played.find((x) => (x.sideA === id && x.sideB === other) || (x.sideA === other && x.sideB === id));
          if (!m) return '';
          const mine = m.sideA === id;
          const score = gamesText(m.games.map((g) => (mine ? { a: g.a, b: g.b } : { a: g.b, b: g.a })));
          return m.status === 'completed' ? score : [statusText(m.status), score].filter(Boolean).join(' ');
        });
        return {
          entryId: id,
          name: sideName(refs),
          club: sideClub(refs),
          seed: e?.seed ?? null,
          cells,
          won: r?.won ?? 0,
          games: signed((r?.gamesWon ?? 0) - (r?.gamesLost ?? 0)),
          points: signed((r?.pointsWon ?? 0) - (r?.pointsLost ?? 0)),
          position: r && anyPlayed ? `${r.tied ? '=' : ''}${r.position}` : '',
        };
      }),
    };
  });
}

/** How many groups give groups of 3 or 4 (the usual size); 5 entries can only make a 3 and a 2. */
export function suggestedGroups(entries: number): number {
  return Math.max(1, Math.ceil(entries / 4));
}

/** "3 groups of 4", "1 group of 4 and 2 groups of 3", or '' when the numbers do not make groups. */
export function groupSizesText(entries: number, groups: number | null): string {
  if (groups === null || !Number.isInteger(groups) || groups < 1 || entries < groups * 2) return '';
  const small = Math.floor(entries / groups);
  const big = entries % groups;
  const part = (n: number, size: number) => `${plural(n, 'group', 'groups')} of ${size}`;
  return [big > 0 ? part(big, small + 1) : '', part(groups - big, small)].filter(Boolean).join(' and ');
}

// ----------------------------------------------------------------------------- the order of play of a whole tournament (D-156)

export type PlayState = 'scheduled' | 'live' | 'done';
export const PLAY_STATE_LABEL: Record<PlayState, string> = { scheduled: 'Scheduled', live: 'Live', done: 'Completed' };

export interface PlayRow {
  id: string;
  eventId: string;
  eventTitle: string;
  label: string;
  matchNumber: number;
  round: string;
  roundRank: number;
  /** India calendar date, or null while there is no time. */
  day: string | null;
  time: string;
  court: string;
  a: string;
  b: string;
  score: string;
  status: string;
  state: PlayState;
  confirmed: boolean;
  /** Another match on the same court, or with the same player, too close to this one. */
  clash: string | null;
}

export const NO_COURT = 'No court';

/** Every match of the given events in playing order (no time last), each with its clash if it has one. */
export function orderOfPlay(details: readonly CompetitionEventDetail[]): PlayRow[] {
  const all = details.flatMap((d) => d.matches.map((m) => ({ d, m, row: { ...m, eventId: d.event.id } })));
  const rows = all.map((x) => x.row);
  const players = new Map(details.flatMap((d) => d.entries.map((e) => [e.id, e.players.map((p) => p.id)] as const)));
  const labels = new Map(all.map((x) => [x.m.id, x.m.label]));
  return all
    .sort((x, y) => {
      const tx = x.m.scheduledAt === null ? Infinity : Date.parse(x.m.scheduledAt);
      const ty = y.m.scheduledAt === null ? Infinity : Date.parse(y.m.scheduledAt);
      if (tx !== ty) return tx < ty ? -1 : 1;
      return (x.m.courtLabel ?? '').localeCompare(y.m.courtLabel ?? '', 'en-IN', { numeric: true }) || x.d.event.category.localeCompare(y.d.event.category) || x.m.matchNumber - y.m.matchNumber;
    })
    .map(({ d, m, row }) => {
      const over = DECIDED_OR_ABANDONED.has(m.status) || m.status === 'cancelled';
      const sides = matchSides(m, d.entries);
      return {
        id: m.id,
        eventId: d.event.id,
        eventTitle: eventTitle(d.event),
        label: m.label,
        matchNumber: m.matchNumber,
        round: m.roundCode === 'group' && m.groupLabel ? `Group ${m.groupLabel}` : roundLabel(m.roundCode),
        roundRank: playRoundRank(m.roundCode),
        day: istDateOf(m.scheduledAt),
        time: formatTimeIst(m.scheduledAt) ?? 'No time',
        court: m.courtLabel ?? NO_COURT,
        a: sides.a,
        b: sides.b,
        score: gamesText(m.games),
        status: m.status === 'live' ? 'Live' : statusText(m.status),
        state: over ? 'done' : m.status === 'live' || m.status === 'paused' ? 'live' : 'scheduled',
        confirmed: m.confirmed,
        clash: over || m.status === 'postponed' ? null : clashOf(row, rows, players, labels),
      };
    });
}

function clashOf(row: Parameters<typeof manualClash>[0], rows: Parameters<typeof manualClash>[1], players: ReadonlyMap<string, readonly string[]>, labels: ReadonlyMap<string, string>): string | null {
  return manualClash(row, rows, players, (m) => labels.get(m.id) ?? 'another match', CLASH_MINUTES)?.message ?? null;
}

export interface PlayFilter {
  eventId: string;
  round: string;
  court: string;
  state: '' | PlayState;
  /** Only the rows marked with a clash. */
  clashes: boolean;
}
export const NO_PLAY_FILTER: PlayFilter = { eventId: '', round: '', court: '', state: '', clashes: false };

export function filterPlay(rows: readonly PlayRow[], f: PlayFilter): PlayRow[] {
  return rows.filter((r) => (f.eventId === '' || r.eventId === f.eventId) && (f.round === '' || r.round === f.round) && (f.court === '' || r.court === f.court) && (f.state === '' || r.state === f.state) && (!f.clashes || r.clash !== null));
}

/** What the filters can offer, from the matches there are. */
export function playChoices(rows: readonly PlayRow[]): { rounds: string[]; courts: string[] } {
  const rank = new Map(rows.map((r) => [r.round, r.roundRank]));
  return {
    rounds: [...rank.keys()].sort((x, y) => rank.get(x)! - rank.get(y)! || x.localeCompare(y, 'en-IN', { numeric: true })),
    courts: [...new Set(rows.map((r) => r.court))].sort((x, y) => Number(x === NO_COURT) - Number(y === NO_COURT) || x.localeCompare(y, 'en-IN', { numeric: true })),
  };
}

// ----------------------------------------------------------------------------- results

export interface ResultDraft {
  status: ResultStatus;
  games: { a: string; b: string }[];
  walkoverWinner: Side | null;
  retiringSide: Side | null;
}

export const emptyResultDraft = (games = 0): ResultDraft => ({ status: 'completed', games: Array.from({ length: games }, () => ({ a: '', b: '' })), walkoverWinner: null, retiringSide: null });

/**
 * The result form filled in from what is saved on a match, so "Change the result" starts from the saved result: the games, the ending,
 * who went through on a walkover (the winner) and who stopped playing on a retirement (the side opposite the winner).
 * A match with no result yet gets an empty form with `games` boxes.
 */
export function draftFromMatch(m: Pick<CompetitionMatchDto, 'status' | 'winnerSide' | 'games'>, games: number): ResultDraft {
  const status = m.status as string;
  if (status !== 'completed' && status !== 'walkover' && status !== 'retired' && status !== 'abandoned') return emptyResultDraft(games);
  const other = (s: Side | null): Side | null => (s === 'A' ? 'B' : s === 'B' ? 'A' : null);
  return {
    status,
    games: status === 'walkover' ? [] : m.games.length > 0 ? m.games.map((g) => ({ a: String(g.a), b: String(g.b) })) : emptyResultDraft(games).games,
    walkoverWinner: status === 'walkover' ? m.winnerSide : null,
    retiringSide: status === 'retired' ? other(m.winnerSide) : null,
  };
}

/** The draft as the record the server takes, or the typing problems (empty or non-number scores). */
export function draftToRecord(d: ResultDraft): { record: RecordResultRecord | null; problems: string[] } {
  const problems: string[] = [];
  const games: { a: number; b: number }[] = [];
  const typed = d.status === 'walkover' ? [] : d.games;
  typed.forEach((g, i) => {
    const a = parseWhole(g.a);
    const b = parseWhole(g.b);
    // a game left completely empty was not played (the form shows the boxes of a full match); half-typed is a problem
    if (a === null && b === null) return;
    if (a === null || b === null) problems.push(`Game ${i + 1}: type both scores, or remove the game.`);
    else if (Number.isNaN(a) || Number.isNaN(b) || a > 99 || b > 99) problems.push(`Game ${i + 1}: scores are whole numbers from 0 to 99.`);
    else games.push({ a, b });
  });
  if (problems.length > 0) return { record: null, problems };
  return {
    record: {
      status: d.status,
      games,
      walkoverWinner: d.status === 'walkover' ? d.walkoverWinner : null,
      retiringSide: d.status === 'retired' ? d.retiringSide : null,
    },
    problems: [],
  };
}

export interface LiveCheck {
  ok: boolean;
  /** Plain sentences from the scoring engine (or the typing check). */
  messages: string[];
  winner: Side | null;
  record: RecordResultRecord | null;
}

/** Checks the draft against the event's scoring rules on every key press (the same engine the server runs before saving). */
export function liveResultCheck(d: ResultDraft, ruleset: Ruleset): LiveCheck {
  const { record, problems } = draftToRecord(d);
  if (!record) return { ok: false, messages: problems, winner: null, record: null };
  const c = checkResult(record, ruleset);
  return c.ok ? { ok: true, messages: [], winner: c.winner, record } : { ok: false, messages: c.reasons, winner: null, record };
}

// ----------------------------------------------------------------------------- updating the matches from the draw

/** The button on the event screen that runs competition.syncMatches (the confirm-result notice points at it by this name). */
export const UPDATE_MATCHES_LABEL = 'Update matches';
/** The reason kept in the record of changes when the owner presses the button. */
export const UPDATE_MATCHES_REASON = 'Matches updated from the published draw by owner';

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What an update of the matches did, in plain sentences (problems are listed separately by the screen). */
export function syncOutcomeLines(o: MatchSyncOutcome): string[] {
  const lines: string[] = [];
  if (o.created > 0) lines.push(`${plural(o.created, 'match', 'matches')} made.`);
  if (o.updated > 0) lines.push(`${plural(o.updated, 'match', 'matches')} updated.`);
  if (o.advanced.length > 0) lines.push(`${plural(o.advanced.length, 'winner', 'winners')} moved on in the draw.`);
  if (lines.length === 0) lines.push(o.problems.length > 0 ? 'Nothing was changed.' : 'Nothing needed changing: the matches already follow the draw.');
  if (o.problems.length > 0) lines.push(o.problems.length === 1 ? 'One thing needs your attention:' : `${o.problems.length} things need your attention:`);
  return lines;
}

/** The short notice after an update of the matches. */
export function syncOutcomeNotice(o: MatchSyncOutcome): string {
  return syncOutcomeLines(o).filter((l) => !l.endsWith(':')).join(' ') + (o.problems.length > 0 ? ' See the list on the screen.' : '');
}

/**
 * The places the group results leave open (a tie, or a qualifier who withdrew), for the "Make the knockout" form: the organizer says who
 * takes each one. The server works the same list out again (planKnockout). Empty while a group match is open or was abandoned.
 */
export function openKnockoutPlaces(detail: CompetitionEventDetail, advance: number): OpenPlace[] {
  const group = detail.matches.filter((m) => m.roundCode === 'group');
  if (!detail.draw || !Number.isInteger(advance) || advance < 1 || group.some((m) => !m.confirmed || m.status === 'abandoned')) return [];
  const games = group.flatMap((m) => m.games.map((g, i) => ({ matchId: m.id, gameNumber: i + 1, ...g })));
  const confirmed = new Set(detail.entries.filter((e) => e.status === 'confirmed').map((e) => e.id));
  return openPlaces(groupStandings(detail.draw.slots, group, games), confirmed, advance);
}

/** What the last group result did to the knockout, in words ('' = nothing to say). */
export function knockoutWords(k: AutoKnockout | undefined): string {
  if (!k) return '';
  return 'created' in k ? `The knockout is made: ${plural(k.created, 'match', 'matches')}.` : `The knockout is not made yet. ${k.blocked}`;
}

/** The notice after a result is confirmed; any problem points the owner at the Update matches button. */
export function confirmResultNotice(o: MatchSyncOutcome & { knockout?: AutoKnockout }): string {
  const moved = o.advanced.length > 0 ? ' The winner has moved on in the draw.' : '';
  const check = o.problems.length > 0 ? ` Check: ${o.problems.join(' ')} Then press "${UPDATE_MATCHES_LABEL}" at the top of this event.` : '';
  const ko = knockoutWords(o.knockout);
  return `Result confirmed.${moved}${ko ? ` ${ko}` : ''}${check}`;
}

/** "Side A wins" style sentence for a valid result (or the abandoned note). */
export function outcomeSentence(check: LiveCheck, sides: { a: string; b: string }, status: ResultStatus): string {
  if (!check.ok) return '';
  if (status === 'abandoned') return 'Nobody wins. The match can be played again later.';
  if (check.winner === null) return '';
  return `${check.winner === 'A' ? sides.a : sides.b} wins.`;
}

// ----------------------------------------------------------------------------- times (India time, UTC+05:30 all year: India has no daylight saving)

// istInstant, splitIst and isHhMm live in src/lib/dates.ts (D-030: one date module).

/** "14 November 2026, 9:30 am IST", or "Time not set". */
export function whenText(instant: string | null): string {
  if (!instant) return 'Time not set';
  const date = formatDateIst(instant);
  const time = formatTimeIst(instant);
  return date && time ? `${date}, ${time}` : 'Time not set';
}

export interface WindowDraft {
  date: string;
  start: string;
  end: string;
}

/** Checks the playing days of a schedule; returns the windows or a sentence per bad row. */
export function windowsProblems(ws: readonly WindowDraft[]): string[] {
  if (ws.length === 0) return ['Add at least one playing day.'];
  const out: string[] = [];
  if (ws.length > COMP_LIMITS.playingDays.max) out.push(`Plan at most ${COMP_LIMITS.playingDays.max} playing days at a time.`);
  ws.forEach((w, i) => {
    const n = `Day ${i + 1}`;
    if (!isIsoDate(w.date)) out.push(`${n}: type the date like 2026-11-14.`);
    if (!isHhMm(w.start) || !isHhMm(w.end)) out.push(`${n}: type the times like 09:00 and 18:30 (24-hour clock).`);
    else if (w.start >= w.end) out.push(`${n}: the end time must be after the start time.`);
  });
  return out;
}

// ----------------------------------------------------------------------------- the ranking points table form

export type PointsDraft = {
  label: string;
  windowDays: string;
  bestN: string;
  levels: Record<string, Partial<Record<Finish, string>>>;
};

export function pointsDraftFrom(t: ApprovedPointsTable | null): PointsDraft {
  if (!t) return { label: '', windowDays: '', bestN: '', levels: {} };
  const levels: PointsDraft['levels'] = {};
  for (const [level, row] of Object.entries(t.levels)) {
    levels[level] = {};
    for (const f of FINISHES) if (row[f] !== undefined) levels[level]![f] = String(row[f]);
  }
  return { label: t.label, windowDays: String(t.windowDays), bestN: String(t.bestN), levels };
}

/** The draft as a record (blank boxes left out, a level with no typed box left out) plus the same checks the server makes. */
export function pointsDraftToRecord(d: PointsDraft): { record: PointsTableRecord | null; errors: Record<string, string> } {
  const levels: PointsTableRecord['levels'] = {};
  let bad = false;
  for (const level of TOURNAMENT_LEVELS) {
    const row = d.levels[level] ?? {};
    const out: Partial<Record<Finish, number>> = {};
    for (const f of FINISHES) {
      const v = parseWhole(row[f] ?? '');
      if (v === null) continue;
      if (Number.isNaN(v)) bad = true;
      else out[f] = v;
    }
    if (Object.keys(out).length > 0) levels[level] = out;
  }
  const windowDays = parseWhole(d.windowDays);
  const bestN = parseWhole(d.bestN);
  const record: PointsTableRecord = { label: d.label, levels, windowDays: windowDays === null ? Number.NaN : windowDays, bestN: bestN === null ? Number.NaN : bestN };
  const errors = pointsTableProblems(record);
  if (bad) errors['levels'] = 'Points must be whole numbers from 0 to 100000.';
  return Object.keys(errors).length > 0 ? { record: null, errors } : { record, errors: {} };
}

// ----------------------------------------------------------------------------- rankings: players who became protected later

/**
 * True when the row is a protected player now (a reset age, a minor found after the ranking was worked out). The server sends
 * `isProtected` on every ranking row; anything but an explicit `false` (a missing or garbled flag) counts as protected (fail closed,
 * D-012). The screen marks such rows and will not publish the ranking while any is there.
 */
export function rankingRowProtected(r: Pick<CompetitionRankingRowDto, 'isProtected'>): boolean {
  return r.isProtected !== false;
}

/** How many rows of a ranking are protected players now. */
export const protectedRankingRows = (rows: readonly Pick<CompetitionRankingRowDto, 'isProtected'>[]): number => rows.filter(rankingRowProtected).length;

// ----------------------------------------------------------------------------- the schedule's event and court boxes

/**
 * The ticked ids: everything except what the owner unticked. Kept as a "left out" list so a court or event added later is ticked by
 * default (an "only these" list would silently leave a new court out of the plan).
 */
export function includedIds(all: readonly string[], leftOut: readonly string[]): string[] {
  const out = new Set(leftOut);
  return all.filter((id) => !out.has(id));
}

/** The "left out" list after ticking (on) or unticking (off) one box. */
export function toggleLeftOut(leftOut: readonly string[], id: string, on: boolean): string[] {
  return on ? leftOut.filter((x) => x !== id) : leftOut.includes(id) ? [...leftOut] : [...leftOut, id];
}
