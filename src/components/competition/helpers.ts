// Pure display helpers for the competition UI building blocks (Module 15, wave 2 of the platform brief, 2026-10-30).
// The .astro components in this folder hold markup only; every decision (names vs "Protected player", round labels, India time,
// the live-freshness check, status wording, ordering) lives here so Vitest can test it (tests/competition-ui/). PURE: no I/O,
// no clock (the caller passes `now`), no randomness.
//
// NOT wired into any route yet. Safe defaults of this wave (owner decisions pending, see the platform brief):
// - Protected players (D-012): anyone the caller does not mark `protected: false` is shown as "Protected player". Fail closed:
//   a missing flag, a missing name or any value other than exactly `false` means protected. A protected entry's club is hidden too.
// - "Live" appears only when the caller passes live=true, the match status is `live`, and the last update is no older than the
//   freshness window (default 5 minutes, LIVE_FRESHNESS_MS_DEFAULT, a product choice, not a vendor fact). Otherwise no live label.
// - Rankings are local and unofficial: the ranking label below is always shown, with the snapshot date, and a ranking stays
//   marked as a draft until the owner approves publication (`ownerApproved` exactly true).
// - Times are shown in India time (Asia/Kolkata) through src/lib/dates.ts (formatTimeIst, istDateOf; D-030).
import { formatDate, formatTimeIst, isIsoDate, isZonedInstant, istDateOf, formatMatchSlotIst } from '../../lib/dates';
import { categoryLabel, roundLabel as archiveRoundLabel, ROUND_ORDER } from '../../lib/archive/labels';
import type { GameScore, MatchStatus, RoundCode, Side } from '../../lib/competition/types';

// ------------------------------------------------------------------ players and sides

/** The only text a protected player ever gets on a page (D-012). */
export const PROTECTED_LABEL = 'Protected player';

/** A player as the caller hands it to a component. `protected` must be exactly `false` for the name to be shown. */
export interface PlayerRef {
  name?: string | null;
  protected?: boolean | null;
  /** The club or academy, shown only when the whole side may be named (sideClub). */
  club?: string | null;
  /** D-159: the district, only for a player the site may name (sideDistrict). */
  district?: string | null;
  /** D-159: the key of the player's own page; a link is made only through playerHref() (lib/competition/public/player-link.ts). */
  slug?: string | null;
}

/** True unless the caller said, explicitly, that this player is not protected (fail closed). */
export function isProtectedPlayer(player: PlayerRef | null | undefined): boolean {
  if (!player) return true;
  if (player.protected !== false) return true;
  return typeof player.name !== 'string' || player.name.trim() === '';
}

/** The visible name of one player: the trimmed name, or "Protected player". */
export function playerName(player: PlayerRef | null | undefined): string {
  if (isProtectedPlayer(player)) return PROTECTED_LABEL;
  return (player as PlayerRef).name!.trim().replace(/\s+/g, ' ');
}

/** One side (singles or a doubles pair): names joined with " / ". An empty side reads "To be decided". */
export function sideName(players: readonly PlayerRef[] | null | undefined): string {
  if (!players || players.length === 0) return TBD_LABEL;
  return players.map(playerName).join(' / ');
}

/** True when any player on the side is protected (the component then hides extra details such as the club). */
export function sideHasProtected(players: readonly PlayerRef[] | null | undefined): boolean {
  return !players || players.length === 0 || players.some(isProtectedPlayer);
}

/**
 * The club of a side (each club once, joined with " / "), or '' when unknown or when any player on the side is protected (D-012). A pair
 * shows clubs only when both are known: one club under two names would read as the club of both.
 */
export function sideClub(players: readonly PlayerRef[] | null | undefined): string {
  return sideWords(players, (p) => p.club);
}

/** D-159: the district of a side, by the same rule as sideClub (each once, only when known for every named player). */
export function sideDistrict(players: readonly PlayerRef[] | null | undefined): string {
  return sideWords(players, (p) => p.district);
}

function sideWords(players: readonly PlayerRef[] | null | undefined, pick: (p: PlayerRef) => string | null | undefined): string {
  if (sideHasProtected(players)) return '';
  const words = (players ?? []).map((p) => (pick(p) ?? '').trim().replace(/\s+/g, ' ')).filter((c) => c !== '');
  if (words.length !== players?.length) return '';
  return words.filter((c, i) => words.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === i).join(' / ');
}

/** D-159: a match's video: a plain link to YouTube, only set by the page model for a match whose players are all named. */
export interface MatchVideo {
  href: string;
}

export const BYE_LABEL = 'Bye';
export const TBD_LABEL = 'To be decided';

/** A line of a bracket match: a real side, a bye, or a side not known yet. */
export type SlotView = { kind: 'entry'; players: readonly PlayerRef[]; seed?: number | null } | { kind: 'bye' } | { kind: 'tbd' };

export function slotText(slot: SlotView | null | undefined): string {
  if (!slot || slot.kind === 'tbd') return TBD_LABEL;
  if (slot.kind === 'bye') return BYE_LABEL;
  return sideName(slot.players);
}

/** "[1]" for seed 1; empty for an unseeded side or a seed that is not a positive whole number. */
export function seedText(seed: number | null | undefined): string {
  return typeof seed === 'number' && Number.isInteger(seed) && seed > 0 ? `[${seed}]` : '';
}

// ------------------------------------------------------------------ rounds

/** Round code from the number of lines (players or pairs) still in a knockout round: 2 = F, 4 = SF, 8 = QF, 16 = R16 ... 128. */
export function roundCodeForLines(lines: number): RoundCode | null {
  const map: Record<number, RoundCode> = { 2: 'F', 4: 'SF', 8: 'QF', 16: 'R16', 32: 'R32', 64: 'R64', 128: 'R128' };
  return map[lines] ?? null;
}

/** Words for a round code ("QF" -> "Quarter-final"); an unknown code is shown as it is, never invented; nothing -> "". */
export function roundLabel(code: string | null | undefined): string {
  return archiveRoundLabel(code ?? null) ?? '';
}

/** Words for an event (category code "MS" -> "Men's singles"); an unknown code or free text is shown as it is. */
export function eventLabel(code: string | null | undefined): string {
  if (!code) return '';
  return categoryLabel(code) ?? code;
}

/** Order for bracket columns, left to right: earliest round first (R128 ... F), then the third-place match, then anything else. */
export function bracketRoundRank(code: string): number {
  const knockout = ['R128', 'R64', 'R32', 'R16', 'QF', 'SF', 'F'];
  const i = knockout.indexOf(code);
  if (i >= 0) return i;
  if (code === '3P') return knockout.length;
  return knockout.length + 1 + Math.max(0, ROUND_ORDER.indexOf(code));
}

/** Order of rounds as they are played: groups and leagues first, then the knockout rounds (for the round filters, D-156). */
export function playRoundRank(code: string): number {
  return code === 'group' || code === 'league' ? -1 : bracketRoundRank(code);
}

// ------------------------------------------------------------------ India time

// formatTimeIst, istDateOf and isZonedInstant live in src/lib/dates.ts (D-030: one date module); re-exported for the components.
export { formatTimeIst, isZonedInstant, istDateOf };

function toDate(instant: string | Date): Date | null {
  const d = instant instanceof Date ? new Date(instant.getTime()) : typeof instant === 'string' ? new Date(instant) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** "30 October 2026" from an India calendar date or an instant (through src/lib/dates.ts); null when unreadable. */
export function formatDateIst(value: string | Date | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === 'string' && !isIsoDate(value) && !isZonedInstant(value)) return null;
  try {
    return formatDate(value);
  } catch {
    return null;
  }
}

export const TIME_TBC_LABEL = 'Time to be confirmed';
export const DATE_TBC_LABEL = 'Date to be confirmed';

// ------------------------------------------------------------------ status and live

/** Default freshness window for a "Live" label: 5 minutes. A product choice for this wave (not a vendor fact); callers may pass their own. */
export const LIVE_FRESHNESS_MS_DEFAULT = 5 * 60 * 1000;
/** A last update up to this far in the future is accepted as clock skew; further than that is treated as bad data (not live). */
export const LIVE_CLOCK_SKEW_MS = 60 * 1000;

export interface LiveCheck {
  live?: boolean | null;
  status?: MatchStatus | null;
  lastUpdate?: string | Date | null;
  now: Date;
  freshnessMs?: number;
}

/**
 * True only when ALL hold: the caller passed live === true, the status is `live` (when given), the last update is a readable zoned
 * instant, it is not more than LIVE_CLOCK_SKEW_MS in the future, and it is no older than the freshness window. Anything else: false.
 */
export function isLiveFresh(check: LiveCheck): boolean {
  if (check.live !== true) return false;
  if (check.status != null && check.status !== 'live') return false;
  const windowMs = check.freshnessMs ?? LIVE_FRESHNESS_MS_DEFAULT;
  if (!Number.isFinite(windowMs) || windowMs <= 0) return false;
  const nowMs = check.now instanceof Date ? check.now.getTime() : Number.NaN;
  if (Number.isNaN(nowMs)) return false;
  const lu = check.lastUpdate;
  if (lu == null || (typeof lu === 'string' && !isZonedInstant(lu))) return false;
  const d = toDate(lu);
  if (!d) return false;
  const age = nowMs - d.getTime();
  if (age < -LIVE_CLOCK_SKEW_MS) return false;
  return age <= windowMs;
}

/** "5 minutes" / "1 minute" / "30 seconds", for the freshness note under a live score. */
export function freshnessWindowText(ms: number = LIVE_FRESHNESS_MS_DEFAULT): string {
  if (ms >= 60_000 && ms % 60_000 === 0) {
    const m = ms / 60_000;
    return `${m} minute${m === 1 ? '' : 's'}`;
  }
  const s = Math.max(1, Math.round(ms / 1000));
  return `${s} second${s === 1 ? '' : 's'}`;
}

export type BadgeTone = 'live' | 'court' | 'ink' | 'neutral';

const STATUS_TEXT: Record<MatchStatus, string> = {
  scheduled: 'Scheduled',
  ready: 'Ready to start',
  live: 'In progress',
  paused: 'Paused',
  completed: 'Completed',
  walkover: 'Walkover',
  retired: 'Retired',
  abandoned: 'Abandoned',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
};

/** Plain words for a match status; an unknown value reads "Status unknown". */
export function statusText(status: MatchStatus | string | null | undefined): string {
  return status != null && Object.prototype.hasOwnProperty.call(STATUS_TEXT, status) ? STATUS_TEXT[status as MatchStatus] : 'Status unknown';
}

/**
 * The status badge: always text (never colour alone). "Live" only when isLiveFresh() is true; a match marked live without a fresh
 * update reads "In progress" with a neutral tone and `stale` set, so the page can say the score may be out of date.
 */
export function statusBadge(check: LiveCheck & { status?: MatchStatus | null }): { text: string; tone: BadgeTone; isLive: boolean; stale: boolean } {
  if (isLiveFresh(check)) return { text: 'Live', tone: 'live', isLive: true, stale: false };
  const status = check.status ?? null;
  const text = statusText(status);
  const stale = status === 'live' || (check.live === true && status == null);
  if (status === 'completed') return { text, tone: 'court', isLive: false, stale: false };
  if (status === 'walkover' || status === 'retired') return { text, tone: 'ink', isLive: false, stale: false };
  return { text, tone: 'neutral', isLive: false, stale };
}

/**
 * The tone of a plain status chip on a static page (order of play, bracket): one badge system for every list. Never 'live' (a static
 * page cannot know that a match is live now, D-113): positive (court) = a confirmed finish, ink = needs attention (in progress,
 * paused, or a special finish: walkover, retired), neutral = everything else. The chip always carries the status words as text.
 */
export function matchStatusTone(status: MatchStatus | string | null | undefined): BadgeTone {
  if (status === 'completed') return 'court';
  if (status === 'walkover' || status === 'retired' || status === 'live' || status === 'paused') return 'ink';
  return 'neutral';
}

const TOURNAMENT_STATUS_TEXT: Record<string, { text: string; tone: BadgeTone }> = {
  scheduled: { text: 'Scheduled', tone: 'neutral' },
  completed: { text: 'Completed', tone: 'court' },
  postponed: { text: 'Postponed', tone: 'ink' },
  cancelled: { text: 'Cancelled', tone: 'ink' },
};

/** The status chip of a tournament card; null for a missing or unrecognised status (no chip rather than a guess). */
export function tournamentStatusChip(status: string | null | undefined): { text: string; tone: BadgeTone } | null {
  return status != null && Object.prototype.hasOwnProperty.call(TOURNAMENT_STATUS_TEXT, status) ? TOURNAMENT_STATUS_TEXT[status]! : null;
}

/** The extra word next to a decided match in a bracket or schedule: "Walkover", "Retired", "Abandoned"; empty otherwise. */
export function outcomeNote(status: MatchStatus | string | null | undefined): string {
  if (status === 'walkover') return 'Walkover';
  if (status === 'retired') return 'Retired';
  if (status === 'abandoned') return 'Abandoned';
  return '';
}

// ------------------------------------------------------------------ scores

/** True for a game score of two whole numbers from 0 to 99 (display check only; the scoring engine owns the rules). */
export function isDisplayableGame(g: GameScore | null | undefined): g is GameScore {
  const ok = (n: unknown): boolean => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 100;
  return !!g && ok(g.a) && ok(g.b);
}

/** Only the readable games, in order. */
export function displayGames(games: readonly GameScore[] | null | undefined): GameScore[] {
  return (games ?? []).filter(isDisplayableGame).map((g) => ({ a: g.a, b: g.b }));
}

/** "21-15, 18-21, 21-19" (side A first); empty when there are no readable games. */
export function gamesText(games: readonly GameScore[] | null | undefined): string {
  return displayGames(games).map((g) => `${g.a}-${g.b}`).join(', ');
}

/** "Game 2: 18 to 21" for screen readers, side A first. */
export function gameAriaLabel(index: number, g: GameScore): string {
  return `Game ${index + 1}: ${g.a} to ${g.b}`;
}

/** Games won by each side among the finished-looking games (a game counts for the side with more points; level games count for nobody). */
export function gamesWon(games: readonly GameScore[] | null | undefined): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (const g of displayGames(games)) {
    if (g.a > g.b) a += 1;
    else if (g.b > g.a) b += 1;
  }
  return { a, b };
}

/** True when `side` is the decided winner. Only decided statuses (completed, walkover, retired) have a winner to highlight. */
export function isWinner(side: Side, winner: Side | null | undefined, status: MatchStatus | string | null | undefined): boolean {
  if (winner !== 'A' && winner !== 'B') return false;
  if (status !== 'completed' && status !== 'walkover' && status !== 'retired') return false;
  return side === winner;
}

// ------------------------------------------------------------------ bracket

export interface BracketMatchView {
  id: string;
  /** The match's id in the database (the id of the live scores); null for a line of the tree with no stored match yet. */
  dbId?: string | null;
  video?: MatchVideo | null;
  a: SlotView;
  b: SlotView;
  status?: MatchStatus | null;
  winner?: Side | null;
  games?: readonly GameScore[] | null;
  /** When the match is (or was) on court: an ISO instant with a zone; anything else is ignored. */
  startsAt?: string | null;
  /** The organiser's match number in the event. */
  matchNumber?: number | null;
  /** Court label as stored ("1", "Centre court"); shown only when set. */
  court?: string | number | null;
  /** D-165: the two line numbers of a first-round match in the published draw (1 and 2, 3 and 4 ...); left out in every other match. */
  lines?: readonly [number, number];
}

export interface BracketRoundView {
  code: string;
  matches: readonly BracketMatchView[];
}

export interface BracketColumn {
  code: string;
  label: string;
  matches: BracketMatchView[];
}

/** Rounds left to right (earliest first, third place after the final), each with its label. Empty rounds are dropped. */
export function bracketColumns(rounds: readonly BracketRoundView[] | null | undefined): BracketColumn[] {
  return (rounds ?? [])
    .filter((r) => r && r.matches && r.matches.length > 0)
    .map((r, i) => ({ r, i }))
    .sort((x, y) => bracketRoundRank(x.r.code) - bracketRoundRank(y.r.code) || x.i - y.i)
    .map(({ r }) => ({ code: r.code, label: roundLabel(r.code) || r.code, matches: [...r.matches] }));
}

/** "Sat, 26 Sept, 4:05 pm" for the foot of a bracket match; '' when the time is not known. */
export function bracketWhen(m: Pick<BracketMatchView, 'startsAt'>): string {
  if (!isZonedInstant(m.startsAt)) return '';
  try {
    return formatMatchSlotIst(m.startsAt);
  } catch {
    return ''; // unreadable: leave the time out
  }
}

/** "Court 1" for the foot of a bracket match; '' when no court is set. */
export function bracketWhere(m: Pick<BracketMatchView, 'court'>): string {
  const hasCourt = (typeof m.court === 'number' && Number.isFinite(m.court)) || (typeof m.court === 'string' && m.court.trim() !== '');
  return hasCourt ? courtText(m.court) : '';
}

/** "Sat, 26 Sept, 4:05 pm · Court 1": only what is known (time, court, both or neither = ''). */
export function bracketWhenWhere(m: Pick<BracketMatchView, 'startsAt' | 'court'>): string {
  return [bracketWhen(m), bracketWhere(m)].filter((x) => x !== '').join(' · ');
}

/**
 * D-165: the words at the foot of a bracket match. A played match needs none (the scores and the winner's dot say it) and a coming one
 * shows its time; everything else is written out. A finished match without a confirmed result says so.
 */
export function bracketFootText(m: BracketMatchView): string {
  const note = outcomeNote(m.status);
  if (note) return note;
  const status = m.status ?? 'scheduled';
  if (status === 'completed') {
    const decided = isWinner('A', m.winner, m.status) || isWinner('B', m.winner, m.status);
    return !decided && displayGames(m.games).length === 0 ? 'Result to be confirmed' : '';
  }
  // a match still waiting for a player makes no claim about its time: the order of play may have one this card cannot match up
  if (status === 'scheduled') return bracketWhen(m) ? '' : m.a.kind === 'tbd' || m.b.kind === 'tbd' ? statusText(status) : TIME_TBC_LABEL;
  return statusText(status);
}

/** A bye line: one side real, the other a bye. Shown as "advances without a match", never with a score or a winner mark. */
export function isByeMatch(m: BracketMatchView): boolean {
  return m.a.kind === 'bye' || m.b.kind === 'bye';
}

/** One readable sentence for a bracket match (used as the accessible name of its list item). */
export function bracketMatchSummary(m: BracketMatchView): string {
  const short = (s: SlotView): string => `${seedText(s.kind === 'entry' ? s.seed : null)} ${slotText(s)}`.trim();
  const line = (s: SlotView): string => {
    const club = s.kind === 'entry' ? sideClub(s.players) : '';
    return club ? `${short(s)} (${club})` : short(s);
  };
  const a = line(m.a);
  const b = line(m.b);
  if (m.a.kind === 'bye' && m.b.kind === 'bye') return 'No match (both lines empty)';
  if (isByeMatch(m)) return `${m.a.kind === 'bye' ? b : a} advances without a match (bye)`;
  const parts = [`${a} versus ${b}`];
  const winA = isWinner('A', m.winner, m.status);
  const winB = isWinner('B', m.winner, m.status);
  if (winA || winB) parts.push(`winner ${short(winA ? m.a : m.b)}`);
  const note = outcomeNote(m.status);
  if (note) parts.push(note.toLowerCase());
  const score = gamesText(m.games);
  if (score) parts.push(`score ${score}`);
  if (!winA && !winB && !note) parts.push(statusText(m.status ?? 'scheduled').toLowerCase());
  const where = bracketWhenWhere(m);
  if (where) parts.push(where.replace(' · ', ', '));
  return parts.join(', ');
}

// ------------------------------------------------------------------ schedule

export interface ScheduleItem {
  id: string;
  /** ISO instant with a zone; null or missing = time not fixed yet. */
  startsAt?: string | null;
  /** India calendar date (YYYY-MM-DD) when only the day is known. Ignored when startsAt is readable. */
  date?: string | null;
  court?: string | number | null;
  /** Category code (MS, WD ...) or the event's own name. */
  event?: string | null;
  round?: string | null;
  /** The organiser's match number within the event. */
  matchNumber?: number | null;
  a: readonly PlayerRef[];
  b: readonly PlayerRef[];
  status?: MatchStatus | null;
}

export interface ScheduleRow {
  id: string;
  /** "7" for match 7; empty when there is no valid number. */
  numberText: string;
  dateIso: string | null;
  dateText: string;
  timeText: string;
  courtText: string;
  eventText: string;
  roundText: string;
  sideA: string;
  sideB: string;
  statusText: string;
  /** Tone of the status chip (matchStatusTone); neutral when there is no status. */
  statusTone: BadgeTone;
}

/** "7" for match number 7; empty for a missing or invalid number. */
export function matchNumberText(n: number | null | undefined): string {
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? String(n) : '';
}

/** "Court 3" for 3 or "3"; free text such as "Centre court" is kept; nothing -> "Court to be confirmed". */
export function courtText(court: string | number | null | undefined): string {
  if (typeof court === 'number' && Number.isFinite(court)) return `Court ${court}`;
  if (typeof court === 'string' && court.trim() !== '') {
    const t = court.trim();
    return /^\d+$/.test(t) ? `Court ${t}` : t;
  }
  return 'Court to be confirmed';
}

/** Rows sorted by India date, then time (unknown times last within their day), then court, then input order. */
export function scheduleRows(items: readonly ScheduleItem[] | null | undefined): ScheduleRow[] {
  const decorated = (items ?? []).map((it, i) => {
    const zoned = isZonedInstant(it.startsAt);
    const ms = zoned ? new Date(it.startsAt as string).getTime() : null;
    const dateIso = zoned ? istDateOf(it.startsAt) : isIsoDate(it.date) ? (it.date as string) : null;
    return { it, i, ms, dateIso };
  });
  decorated.sort((x, y) => {
    if (x.dateIso !== y.dateIso) {
      if (x.dateIso === null) return 1;
      if (y.dateIso === null) return -1;
      return x.dateIso < y.dateIso ? -1 : 1;
    }
    if (x.ms !== y.ms) {
      if (x.ms === null) return 1;
      if (y.ms === null) return -1;
      return x.ms - y.ms;
    }
    const cx = courtText(x.it.court);
    const cy = courtText(y.it.court);
    if (cx !== cy) return cx.localeCompare(cy, 'en-IN', { numeric: true });
    return x.i - y.i;
  });
  return decorated.map(({ it, ms, dateIso }) => ({
    id: it.id,
    numberText: matchNumberText(it.matchNumber),
    dateIso,
    dateText: (dateIso && formatDateIst(dateIso)) || DATE_TBC_LABEL,
    timeText: (ms !== null && formatTimeIst(it.startsAt)) || TIME_TBC_LABEL,
    courtText: courtText(it.court),
    eventText: eventLabel(it.event),
    roundText: roundLabel(it.round),
    sideA: sideName(it.a),
    sideB: sideName(it.b),
    statusText: it.status ? statusText(it.status) : '',
    statusTone: matchStatusTone(it.status),
  }));
}

// ------------------------------------------------------------------ ranking

export const RANKING_LABEL = 'Local Power Smash ranking, not an official BWF ranking';
export const RANKING_DRAFT_LABEL = 'Draft: not published. The owner has not approved this ranking for publication.';

export interface RankingItem {
  rank: number;
  player: PlayerRef;
  points?: number | null;
  played?: number | null;
}

export interface RankingRow {
  rankText: string;
  tied: boolean;
  name: string;
  points: string;
  played: string;
}

/** "Snapshot: 30 October 2026"; throws for a date that is not a real YYYY-MM-DD (a ranking without a date is not shown). */
export function snapshotText(snapshotDate: string): string {
  if (!isIsoDate(snapshotDate)) throw new RangeError('A ranking needs a snapshot date written YYYY-MM-DD');
  return `Snapshot: ${formatDate(snapshotDate)}`;
}

/** Rows in rank order (input order kept for equal ranks); a tied rank is written "=2" with `tied` set. Bad ranks are dropped. */
export function rankingRows(items: readonly RankingItem[] | null | undefined): RankingRow[] {
  const valid = (items ?? [])
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => Number.isInteger(it.rank) && it.rank > 0)
    .sort((x, y) => x.it.rank - y.it.rank || x.i - y.i);
  const counts = new Map<number, number>();
  for (const { it } of valid) counts.set(it.rank, (counts.get(it.rank) ?? 0) + 1);
  const num = (n: number | null | undefined): string => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '–');
  return valid.map(({ it }) => {
    const tied = (counts.get(it.rank) ?? 0) > 1;
    return { rankText: tied ? `=${it.rank}` : String(it.rank), tied, name: playerName(it.player), points: num(it.points), played: num(it.played) };
  });
}

/** Publication is the owner's call: only exactly `true` lifts the draft label. */
export function isRankingPublished(ownerApproved: unknown): boolean {
  return ownerApproved === true;
}

// ------------------------------------------------------------------ entry list

export type EntryStatus = 'confirmed' | 'waitlist' | 'withdrawn';

export interface EntryItem {
  id: string;
  players: readonly PlayerRef[];
  seed?: number | null;
  club?: string | null;
  status?: EntryStatus | null;
}

export interface EntryRow {
  id: string;
  seedText: string;
  name: string;
  club: string;
  /** D-159: only for a side the site names in full. */
  district: string;
  /** The players as printed; `slug` only for a named player. */
  players: { name: string; slug: string | null }[];
  statusText: string;
  withdrawn: boolean;
}

const ENTRY_STATUS_TEXT: Record<EntryStatus, string> = { confirmed: 'Confirmed', waitlist: 'Waiting list', withdrawn: 'Withdrawn' };

/**
 * Seeded entries first (seed 1 up), then the rest in the caller's order (never sorted by name: a protected player has no name to sort
 * by, and sorting around them could hint at it). Withdrawn entries go last. A protected entry's club is hidden (fail closed).
 */
export function entryRows(items: readonly EntryItem[] | null | undefined): EntryRow[] {
  const validSeed = (s: number | null | undefined): number | null => (typeof s === 'number' && Number.isInteger(s) && s > 0 ? s : null);
  return (items ?? [])
    .map((it, i) => ({ it, i, seed: validSeed(it.seed), out: it.status === 'withdrawn' }))
    .sort((x, y) => {
      if (x.out !== y.out) return x.out ? 1 : -1;
      if (x.seed !== null && y.seed !== null) return x.seed - y.seed || x.i - y.i;
      if (x.seed !== null) return -1;
      if (y.seed !== null) return 1;
      return x.i - y.i;
    })
    .map(({ it, seed, out }) => ({
      id: it.id,
      seedText: seedText(seed),
      name: sideName(it.players),
      club: sideHasProtected(it.players) ? '' : (it.club ?? '').trim(),
      district: sideDistrict(it.players),
      players: it.players.map((p) => ({ name: playerName(p), slug: sideHasProtected(it.players) ? null : (p.slug ?? null) })),
      statusText: it.status ? ENTRY_STATUS_TEXT[it.status] ?? '' : '',
      withdrawn: out,
    }));
}

// ----------------------------------------------------------------------------- D-152: the players of a tournament

export interface TournamentPlayerItem {
  name: string;
  /** Club, district and page key only from a side the site names in full (D-156, D-159). */
  club?: string;
  district?: string;
  slug?: string;
  events: { title: string; path: string }[];
}

/**
 * The NAMED players of a tournament, A to Z, with the events they play, from the entry lists the event pages already show (an
 * event lists its entries once its draw is published). Protected players (not confirmed adults, everyone in a junior event) are
 * left out entirely (D-012, fail closed); `someProtected` says whether anyone was left out, without a count or a name.
 */
export function tournamentPlayers(events: readonly { title: string; path: string; junior: boolean; entries: readonly EntryItem[] }[]): { players: TournamentPlayerItem[]; someProtected: boolean } {
  const byName = new Map<string, TournamentPlayerItem>();
  let someProtected = false;
  for (const e of events) {
    for (const entry of e.entries) {
      for (const p of entry.players) {
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (e.junior || isProtectedPlayer(p) || name === '') {
          someProtected = true;
          continue;
        }
        const key = name.toLowerCase();
        const item = byName.get(key) ?? { name, events: [] };
        if (!sideHasProtected(entry.players)) {
          const club = (p.club ?? '').trim();
          const district = (p.district ?? '').trim();
          if (club && !item.club) item.club = club;
          if (district && !item.district) item.district = district;
          if (p.slug && !item.slug) item.slug = p.slug;
        }
        if (!item.events.some((x) => x.path === e.path)) item.events.push({ title: e.title, path: e.path });
        byName.set(key, item);
      }
    }
  }
  return { players: [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'en-IN')), someProtected };
}

/** D-166: an A to Z list under its letters; a name that starts with anything but a letter goes under "#", last. */
export function byLetter<T extends { name: string }>(items: readonly T[]): { letter: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const it of items) {
    const first = it.name.trim().normalize('NFD').charAt(0).toLocaleUpperCase('en-IN');
    const letter = /^\p{L}$/u.test(first) ? first : '#';
    by.set(letter, [...(by.get(letter) ?? []), it]);
  }
  return [...by.entries()].sort(([x], [y]) => Number(x === '#') - Number(y === '#') || x.localeCompare(y, 'en-IN')).map(([letter, list]) => ({ letter, items: list }));
}
