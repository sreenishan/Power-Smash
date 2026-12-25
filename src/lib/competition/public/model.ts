// The PAGE MODEL of the public competition pages (platform wave 3). PURE: no I/O, no clock (generatedAt comes from the provider),
// no randomness. It turns one RawCompetitionData snapshot into everything the /competitions/ pages lay out, in the shapes of the
// display components in src/components/competition/ (EntryList, BracketView, ScheduleTable, MatchScoreboard, RankingTable).
//
// Rules (tests/competition-public/model.test.ts):
//  - Names only through protect.ts (ONE place, fail closed). No player link anywhere: player pages belong to the archive, which may be
//    out of the build (D-107); a side is a name or "Protected player", nothing more.
//  - A tournament needs a valid slug (paths.ts); an event needs a known tournament and a valid, unique code. Anything else is left
//    out and counted in `dropped`, never given a guessed address.
//  - Results: only confirmed results (the views already hide the rest). A finished match whose result is not confirmed yet
//    ('awaiting_result') shows no winner and no score. A static page never says "Live" (D-113: near-live comes in wave 5): the
//    scoreboards only receive decided matches, and in-progress matches appear in the order of play with their plain status.
//  - Knockout events: the whole bracket is derived with the bracket engine (../brackets) from the published draw lines, and confirmed
//    results advance winners; later rounds read "To be decided". If the lines do not form a valid bracket, the rounds are shown from
//    the match list as stored. Groups (round robin, groups then knockout): one entry table per group; the knockout stage, if any,
//    from the match list.
//  - Knockout tree vs stored matches: if a confirmed stored knockout result does not fit the derived tree (the owner fixed a pairing
//    by hand, a substitution), the tree is NOT shown from the draw lines; the rounds are shown as stored, so the draw and the results
//    list on one page never disagree.
//  - The knockout after groups is drawn from its stored matches (./knockout-lines.ts), so its byes are shown like any other bye.
//  - Videos, clubs, districts and player keys (D-159) only for sides named in full: never on a match with a protected player, never in a
//    junior event, whatever the row says.
//  - Rankings: published snapshots only (the view returns nothing until the owner publishes AND switches rankings_public on); junior
//    rankings are not shown; protected players are left out (D-109) and the shown rows are RENUMBERED among themselves (ties stay
//    ties, no gaps), so a missing number never hints that a hidden player stands between two shown ones.
//  - Freshness: the pages are a once-per-build snapshot, so they print when it was taken (updatedText).
import { publicPosterUrl } from '../../contracts/poster';
import { watchUrl } from '../../../content/live';
import { rulesTextProblem } from '../../contracts/tournament-rules';
import { checkListingDetails, detailText, heldReason, isEmptyListingDetails, type ListingDetails } from '../../contracts/listing-details';
import { ageGroupLabel } from '../../archive/labels';
import { formatDateRange, formatInstantIst, isIsoDate, istDateOf } from '../../dates';
import { absoluteUrl } from '../../urls';
import { sportsEventJsonLd } from '../../jsonld';
import { BYE, applyResult, createBracket, type Bracket, type Slot } from '../brackets';
import { validateRuleset, type Ruleset } from '../scoring';
import { eventFeeText, validFee } from './fees';
import { rulesetWords } from '../scoring/presets';
import type { GameScore, MatchStatus, RoundCode, Side } from '../types';
import type {
  EventFormat,
  PublicCompetitionDrawSlot,
  PublicCompetitionMatch,
  PublicCompetitionMatchGame,
  PublicMatchStatus,
} from '../db';
import {
  eventLabel,
  sideClub,
  sideHasProtected,
  type BracketMatchView,
  type BracketRoundView,
  type EntryItem,
  type MatchVideo,
  type PlayerRef,
  type RankingItem,
  type ScheduleItem,
  type SlotView,
} from '../../../components/competition/helpers';
import { competitionEventPath, competitionMatchesPath, competitionTournamentPath, eventCode, isCompetitionTournamentSlug } from './paths';
import { tournamentFigures, tournamentPhase, type TournamentFigures, type TournamentPhase } from './overview';
import { eventIsJunior, publicSide, rankingIsShowable, rankingRowIsShowable, type ProtectEvent, type SideFace } from './protect';
import { computeStandings, type StandingResult, type StandingRow } from './standings';
import { knockoutPodium, roundRobinPodium, type Podium } from './podium';
import { groupMatchCount, knockoutLinesAfterGroups } from './knockout-lines';
import type { CompetitionEventRow, CompetitionSource, CompetitionTournamentRow, EntryClubRow, MatchVideoRow, PublicPlayerRow, RawCompetitionData } from './provider';

export interface ResultView {
  id: string;
  /** The match's id in the database (the id of the live scores). */
  dbId: string;
  video: MatchVideo | null;
  a: PlayerRef[];
  b: PlayerRef[];
  status: MatchStatus;
  winner: Side | null;
  games: GameScore[];
  round: RoundCode;
  court: string | null;
  /** The organiser's match number within the event. */
  matchNumber: number;
  /** When the match row last changed (the confirmed result's time on the public view): orders the home page's latest results. */
  updatedAt: string;
}

export interface GroupStandingRow extends StandingRow {
  players: PlayerRef[];
  seed: number | null;
}

export interface GroupView {
  label: string;
  entries: EntryItem[];
  /** Standings from the group's confirmed results (./standings.ts); every entry has a row, played or not. */
  standings: GroupStandingRow[];
  /** Every match of the group is decided: the positions are final. */
  complete: boolean;
  /** The group's own matches, in match-number order. */
  matches: EventMatchItem[];
}

/** One match of a tournament for its Matches page: every event, every round, played or not. */
export interface TournamentMatchItem {
  id: string;
  /** The match's id in the database (the id of the live scores). */
  dbId: string;
  video: MatchVideo | null;
  matchNumber: number;
  eventCode: string;
  eventTitle: string;
  eventPath: string;
  round: RoundCode;
  group: string | null;
  startsAt: string | null;
  court: string | null;
  a: PlayerRef[];
  b: PlayerRef[];
  status: MatchStatus;
  winner: Side | null;
  games: GameScore[];
  /** A confirmed result: winner and games are shown. */
  confirmed: boolean;
  seeds: MatchSeeds;
}

/** The seeds of both sides, from the published draw. */
export interface MatchSeeds {
  a: number | null;
  b: number | null;
}

export type EventMatchItem = Omit<TournamentMatchItem, 'eventCode' | 'eventTitle' | 'eventPath'>;

export interface CompetitionEventPage {
  id: string;
  code: string;
  path: string;
  tournamentSlug: string;
  tournamentName: string;
  /** "Men's singles", "Boys' singles, Under 15". */
  title: string;
  category: string;
  ageGroup: string | null;
  format: EventFormat;
  formatText: string;
  /** The scoring rules in plain words ("Best of 3 games ..."); null when the stored rules cannot be read. */
  rulesetWords: string | null;
  /** Entries in the published draw, or the number of confirmed entries before it; null when not known. */
  entryCount: number | null;
  /** D-170: the event's own entry fee, "₹800 per player" or "₹1,200 per pair", and in paise; null when none is set. */
  feeText: string | null;
  feePaise: number | null;
  status: 'open' | 'closed';
  /** Every player in this event is protected (junior or unrecognised event): the page says so once, plainly. */
  junior: boolean;
  drawPublished: boolean;
  entries: EntryItem[];
  /** Knockout rounds (knockout events, or the knockout stage after groups); null when there is none. */
  bracket: BracketRoundView[] | null;
  groups: GroupView[];
  schedule: ScheduleItem[];
  results: ResultView[];
  /** Finished matches whose result is not confirmed yet (shown with no winner and no score). */
  awaitingCount: number;
  /** Winner, runner-up and third places once settled (./podium.ts); null before that, and always for a junior event. */
  podium: Podium | null;
  /** Every match of the event (for the tournament's Matches page). */
  matches: EventMatchItem[];
}

export interface CompetitionTournamentPage {
  id: string;
  slug: string;
  name: string;
  path: string;
  startDate: string | null;
  endDate: string | null;
  city: string | null;
  venue: string | null;
  district?: string | null;
  /** The owner's level code (D-102), or null; in words through levelText (./overview.ts). */
  level?: string | null;
  /** D-159: the tournament's rules as the owner wrote them, and the last day to register (inclusive, India date). */
  rulesText?: string | null;
  registrationDeadline?: string | null;
  status: string | null;
  /** The approved poster's public address (D-139), or null. Only one of our file names on the project's own https host. */
  posterUrl?: string | null;
  /** D-141: the organizer's listing details (checked again here), or null. */
  details?: ListingDetails | null;
  events: CompetitionEventPage[];
  /** /competitions/<slug>/matches/ */
  matchesPath: string;
  /** On now, Upcoming or Completed, as of the snapshot (./overview.ts). */
  phase: TournamentPhase;
  figures: TournamentFigures;
  /** Every match of every event, for the Matches page (in event order; the page groups them by day). */
  matches: TournamentMatchItem[];
}

export interface RankingPageItem {
  snapshotId: string;
  title: string;
  label: string;
  /** YYYY-MM-DD */
  asOf: string;
  items: RankingItem[];
}

export interface CompetitionSite {
  source: CompetitionSource;
  generatedAt: string;
  tournaments: CompetitionTournamentPage[];
  /** D-137: approved tournaments with no event yet, for the tournament lists only (no page of their own, so no link). */
  listOnly: ListOnlyTournament[];
  rankings: RankingPageItem[];
  /** D-159: players who may have a page (the owner's switch is on), each once, A to Z, with the events they play here. */
  publicPlayers: PublicPlayer[];
  dropped: { tournaments: number; events: number; rankingSnapshots: number };
}

export interface PublicPlayer {
  slug: string;
  name: string;
  district: string | null;
  academy: string | null;
  bio: string | null;
  entries: { entryId: string; eventId: string; eventTitle: string; eventPath: string; tournamentName: string; tournamentPath: string }[];
}

export interface ListOnlyTournament {
  slug: string;
  name: string;
  /** YYYY-MM-DD; a tournament with no first day is left out (the lists are ordered by date). */
  startDate: string;
  endDate: string | null;
  city: string | null;
  venue: string | null;
  district: string | null;
  status: string | null;
  /** The approved poster's public address (D-139), or null. */
  posterUrl?: string | null;
  /** Its own page, /competitions/<slug>/ (D-140): the same address it keeps once it gets events. */
  path: string;
  /** The owner's level code (D-102), or null. */
  level: string | null;
  /** The owner's category codes (D-102), nine known codes only, in the stored order. */
  categories: string[];
  /** D-141: the organizer's listing details (checked again here), or null. */
  details: ListingDetails | null;
  /** D-159: as on CompetitionTournamentPage. */
  rulesText?: string | null;
  registrationDeadline?: string | null;
}

const LISTING_CATEGORIES: ReadonlySet<string> = new Set(['MS', 'WS', 'MD', 'WD', 'XD', 'BS', 'GS', 'BD', 'GD']);

const FORMAT_TEXT: Record<EventFormat, string> = {
  knockout: 'Knockout',
  round_robin: 'Round robin (everyone plays everyone in the group)',
  groups_knockout: 'Groups, then knockout',
};

const KNOCKOUT_CODES: readonly string[] = ['R128', 'R64', 'R32', 'R16', 'QF', 'SF', 'F', '3P'];
const DECIDED: readonly string[] = ['completed', 'walkover', 'retired'];
const RESULT_STATUSES: readonly string[] = [...DECIDED, 'abandoned'];

/** "Men's singles, Under 17": category words, then the age-group words when there is one. */
export function eventTitle(category: string, ageGroup: string | null): string {
  const cat = eventLabel(category) || category;
  if (ageGroup === null) return cat;
  return `${cat}, ${ageGroupLabel(ageGroup) ?? ageGroup}`;
}

/** The public status as a display status: a result not confirmed yet reads as finished (no winner, no score is ever attached). */
export function displayStatus(status: PublicMatchStatus): MatchStatus {
  return status === 'awaiting_result' ? 'completed' : status;
}

function flip(side: Side): Side {
  return side === 'A' ? 'B' : 'A';
}

function sideFace(m: PublicCompetitionMatch, side: Side): SideFace {
  return side === 'A'
    ? { player1_name: m.side_a_player1_name, player2_name: m.side_a_player2_name, is_protected: m.side_a_protected }
    : { player1_name: m.side_b_player1_name, player2_name: m.side_b_player2_name, is_protected: m.side_b_protected };
}

function slotFace(s: PublicCompetitionDrawSlot): SideFace {
  return { player1_name: s.player1_name, player2_name: s.player2_name, is_protected: s.is_protected };
}

function isConfirmedResult(m: PublicCompetitionMatch): boolean {
  return m.result_confirmed === true && RESULT_STATUSES.includes(m.status);
}

interface EventContext {
  event: CompetitionEventRow;
  slots: PublicCompetitionDrawSlot[];
  matches: PublicCompetitionMatch[];
  gamesByMatch: Map<string, PublicCompetitionMatchGame[]>;
  clubs: ReadonlyMap<string, EntryClubRow>;
  videos: ReadonlyMap<string, MatchVideoRow>;
  /** Rows of api.public_competition_players by `${entry id}|${position}`. */
  people: ReadonlyMap<string, PublicPlayerRow>;
}

/** Free text the owner typed: one with a phone number, email or link is left out (it would also stop the strict release build). */
function shownText(text: string | null | undefined): string | null {
  const t = typeof text === 'string' ? text.trim() : '';
  return t !== '' && heldReason('organization', t) === null ? t : null;
}

const sameName = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** A plain "Watch on YouTube" address (D-159), from the start second when there is one; null for an id that is not a YouTube id. */
export function matchVideoHref(row: Pick<MatchVideoRow, 'video_id' | 'start_seconds'>): string | null {
  const base = typeof row.video_id === 'string' ? watchUrl(row.video_id) : null;
  if (base === null) return null;
  const s = row.start_seconds;
  return typeof s === 'number' && Number.isInteger(s) && s > 0 && s <= 86_400 ? `${base}&t=${s}s` : base;
}

/** The stored scoring rules in words; null when they are not usable (nothing is guessed). */
function wordsOfRuleset(ruleset: unknown): string | null {
  if (!ruleset || typeof ruleset !== 'object') return null;
  const r = { intervalAt: null, changeEndsInDecidingGameAt: null, pointCap: null, ...ruleset } as Ruleset;
  return validateRuleset(r).length === 0 ? rulesetWords(r) : null;
}

function buildEventParts(ctx: EventContext) {
  const ev: ProtectEvent = { category: ctx.event.category, ageGroup: ctx.event.age_group, isJunior: ctx.event.is_junior };
  // entry id -> face and seed (the draw slot wins; a match side fills in an entry not on a slot)
  const faces = new Map<string, { face: SideFace; seed: number | null }>();
  for (const s of ctx.slots) if (s.entry_id) faces.set(s.entry_id, { face: slotFace(s), seed: s.seed });
  for (const m of ctx.matches) {
    if (m.side_a_entry && !faces.has(m.side_a_entry)) faces.set(m.side_a_entry, { face: sideFace(m, 'A'), seed: null });
    if (m.side_b_entry && !faces.has(m.side_b_entry)) faces.set(m.side_b_entry, { face: sideFace(m, 'B'), seed: null });
  }
  // D-156: a club is added only to a side the page names in full (publicSide decided), never beside "Protected player"
  const playersOf = (entryId: string | null): PlayerRef[] => {
    const players = publicSide(entryId ? faces.get(entryId)?.face : null, ev);
    if (!entryId || sideHasProtected(players)) return players;
    const row = ctx.clubs.get(entryId);
    return players.map((p, i) => {
      const club = shownText(i === 0 ? row?.player1_club : row?.player2_club);
      // D-159: district and page key only from the row of this very player (the printed name must agree)
      const found = ctx.people.get(`${entryId}|${i + 1}`);
      const person = found && typeof found.display_name === 'string' && sameName(found.display_name, p.name ?? '') ? found : undefined;
      const district = shownText(person?.district);
      return { ...p, ...(club ? { club } : {}), ...(district ? { district } : {}), ...(person && isPlayerSlug(person.player_slug) ? { slug: person.player_slug } : {}) };
    });
  };
  // D-159: a video only when both sides are there and every player is named (a junior event names nobody, so it never has one)
  const videoOf = (m: PublicCompetitionMatch): MatchVideo | null => {
    const row = ctx.videos.get(m.id);
    if (!row || !m.side_a_entry || !m.side_b_entry || m.side_a_protected !== false || m.side_b_protected !== false) return null;
    if (sideHasProtected(playersOf(m.side_a_entry)) || sideHasProtected(playersOf(m.side_b_entry))) return null;
    const href = matchVideoHref(row);
    return href ? { href } : null;
  };
  const gamesOf = (matchId: string, swap: boolean): GameScore[] =>
    (ctx.gamesByMatch.get(matchId) ?? []).map((g) => (swap ? { a: g.points_b, b: g.points_a } : { a: g.points_a, b: g.points_b }));
  const entryItem = (s: PublicCompetitionDrawSlot): EntryItem => {
    const players = playersOf(s.entry_id);
    const club = sideClub(players);
    return { id: s.entry_id as string, players, seed: s.seed, ...(club ? { club } : {}) };
  };

  const drawn = ctx.slots.filter((s) => s.entry_id !== null && s.is_bye !== true);
  const entries = drawn.map(entryItem);

  const matches: EventMatchItem[] = [...ctx.matches]
    .sort((x, y) => x.match_number - y.match_number)
    .map((m) => {
      const confirmed = isConfirmedResult(m);
      return {
        id: m.id,
        dbId: m.id,
        video: videoOf(m),
        matchNumber: m.match_number,
        round: m.round_code,
        group: m.group_label && m.group_label.trim() !== '' ? m.group_label.trim() : null,
        startsAt: m.scheduled_at,
        court: m.court_label,
        a: m.side_a_entry ? playersOf(m.side_a_entry) : [],
        b: m.side_b_entry ? playersOf(m.side_b_entry) : [],
        status: displayStatus(m.status),
        winner: confirmed && DECIDED.includes(m.status) && (m.winner_side === 'A' || m.winner_side === 'B') ? m.winner_side : null,
        games: confirmed ? gamesOf(m.id, false) : [],
        confirmed,
        seeds: { a: (m.side_a_entry && faces.get(m.side_a_entry)?.seed) || null, b: (m.side_b_entry && faces.get(m.side_b_entry)?.seed) || null },
      };
    });

  // groups, each with its standings from the confirmed group results
  const groupResults: StandingResult[] = ctx.matches
    .filter((m) => (m.round_code === 'group' || m.round_code === 'league') && isConfirmedResult(m) && m.side_a_entry && m.side_b_entry)
    .map((m) => ({
      a: m.side_a_entry as string,
      b: m.side_b_entry as string,
      status: m.status,
      winner: m.winner_side === 'A' || m.winner_side === 'B' ? m.winner_side : null,
      games: (ctx.gamesByMatch.get(m.id) ?? []).map((g) => ({ a: g.points_a, b: g.points_b, finished: g.finished })),
    }));
  const groups: GroupView[] = [];
  if (ctx.event.format !== 'knockout') {
    const byLabel = new Map<string, EntryItem[]>();
    for (const s of drawn) {
      const label = s.group_label && s.group_label.trim() !== '' ? s.group_label.trim() : '';
      const list = byLabel.get(label);
      if (list) list.push(entryItem(s));
      else byLabel.set(label, [entryItem(s)]);
    }
    for (const [label, list] of [...byLabel.entries()].sort((x, y) => x[0].localeCompare(y[0], 'en-IN', { numeric: true }))) {
      const table = computeStandings(list.map((e) => e.id), groupResults);
      const byId = new Map(list.map((e) => [e.id, e]));
      groups.push({
        label: label === '' ? 'Group' : /^group\b/i.test(label) ? label : `Group ${label}`,
        entries: list,
        standings: table.rows.map((r) => ({ ...r, players: [...(byId.get(r.entryId)?.players ?? [])], seed: byId.get(r.entryId)?.seed ?? null })),
        complete: table.complete,
        matches: matches.filter((m) => (m.round === 'group' || m.round === 'league') && (m.group ?? '') === label),
      });
    }
  }

  // knockout bracket
  const koMatches = ctx.matches.filter((m) => KNOCKOUT_CODES.includes(m.round_code));
  let bracket: BracketRoundView[] | null = null;
  if (ctx.event.format === 'knockout' && ctx.slots.length > 0) {
    const lines = [...ctx.slots].sort((x, y) => x.position - y.position).map((s) => s.entry_id ?? BYE);
    bracket = engineBracket(lines, koMatches, faces, playersOf, gamesOf, videoOf);
  } else if (ctx.event.format === 'groups_knockout' && koMatches.length > 0) {
    const sizes = [...groupBy(drawn, (s) => (s.group_label ?? '').trim()).values()].map((g) => g.length);
    const lines = knockoutLinesAfterGroups(groupMatchCount(sizes), koMatches.map((m) => ({ matchNumber: m.match_number, roundCode: m.round_code, sideA: m.side_a_entry, sideB: m.side_b_entry })));
    if (lines) bracket = engineBracket(lines, koMatches, faces, playersOf, gamesOf, videoOf, true);
  }
  if (bracket === null && koMatches.length > 0) bracket = storedBracket(koMatches, faces, playersOf, gamesOf, videoOf);

  // order of play: every match without a confirmed result
  const schedule: ScheduleItem[] = ctx.matches
    .filter((m) => !isConfirmedResult(m))
    .sort((x, y) => x.match_number - y.match_number)
    .map((m) => ({
      id: m.id,
      startsAt: m.scheduled_at,
      court: m.court_label,
      round: m.round_code,
      matchNumber: m.match_number,
      a: m.side_a_entry ? playersOf(m.side_a_entry) : [],
      b: m.side_b_entry ? playersOf(m.side_b_entry) : [],
      status: displayStatus(m.status),
    }));

  const results: ResultView[] = ctx.matches
    .filter(isConfirmedResult)
    .sort((x, y) => x.match_number - y.match_number)
    .map((m) => ({
      id: m.id,
      dbId: m.id,
      video: videoOf(m),
      a: playersOf(m.side_a_entry),
      b: playersOf(m.side_b_entry),
      status: m.status as MatchStatus,
      winner: DECIDED.includes(m.status) && (m.winner_side === 'A' || m.winner_side === 'B') ? m.winner_side : null,
      games: gamesOf(m.id, false),
      round: m.round_code,
      court: m.court_label,
      matchNumber: m.match_number,
      updatedAt: m.updated_at,
    }));

  const awaitingCount = ctx.matches.filter((m) => m.status === 'awaiting_result').length;

  // winners: never for a junior event (nobody is named there)
  let podium: Podium | null = null;
  if (!eventIsJunior(ev)) {
    if (ctx.event.format === 'round_robin') {
      if (groups.length === 1) {
        const only = groups[0]!;
        const byId = new Map(only.entries.map((e) => [e.id, e.players]));
        podium = roundRobinPodium({ rows: only.standings, complete: only.complete }, (id) => byId.get(id) ?? []);
      }
    } else {
      podium = knockoutPodium(bracket);
    }
  }

  return { entries, groups, bracket, schedule, results, awaitingCount, podium, matches };
}

function slotView(slot: Slot, faces: Map<string, { face: SideFace; seed: number | null }>, playersOf: (id: string | null) => PlayerRef[]): SlotView {
  if (slot.kind === 'bye') return { kind: 'bye' };
  if (slot.kind === 'tbd') return { kind: 'tbd' };
  return { kind: 'entry', players: playersOf(slot.entryId), seed: faces.get(slot.entryId)?.seed ?? null };
}

/** One confirmed result with where it was played: the home page's "Latest results" (newest first). */
export interface LatestResult {
  result: ResultView;
  tournamentName: string;
  eventTitle: string;
  /** The event page (/competitions/<tournament>/<event>/). */
  eventPath: string;
}

/**
 * The newest confirmed results across every public tournament (by the match row's update time, newest first; ties by id so the order
 * is stable). Only what the event pages already show: confirmed results, names already protected (Protected player).
 */
export function latestResults(site: Pick<CompetitionSite, 'tournaments'>, limit = 6): LatestResult[] {
  const all: LatestResult[] = [];
  for (const t of site.tournaments) {
    for (const e of t.events) {
      for (const r of e.results) all.push({ result: r, tournamentName: t.name, eventTitle: e.title, eventPath: e.path });
    }
  }
  const time = (x: LatestResult) => {
    const n = Date.parse(x.result.updatedAt);
    return Number.isFinite(n) ? n : 0;
  };
  all.sort((x, y) => time(y) - time(x) || (x.result.id < y.result.id ? -1 : x.result.id > y.result.id ? 1 : 0));
  return all.slice(0, Math.max(0, Math.floor(limit)));
}

/**
 * The full knockout tree from its lines (the published draw, or the knockout after groups); confirmed results advance winners. Null when
 * the lines are not a bracket. `everyStored`: also null when any stored match with both players is missing from the tree.
 */
function engineBracket(
  lines: readonly string[],
  koMatches: readonly PublicCompetitionMatch[],
  faces: Map<string, { face: SideFace; seed: number | null }>,
  playersOf: (id: string | null) => PlayerRef[],
  gamesOf: (matchId: string, swap: boolean) => GameScore[],
  videoOf: (m: PublicCompetitionMatch) => MatchVideo | null,
  everyStored = false,
): BracketRoundView[] | null {
  const created = createBracket([...lines], { thirdPlace: koMatches.some((m) => m.round_code === '3P') });
  if (!created.ok) return null;
  const key = (round: string, x: string, y: string): string => `${round}|${[x, y].sort().join('|')}`;
  const stored = new Map<string, PublicCompetitionMatch>();
  for (const m of koMatches) if (m.side_a_entry && m.side_b_entry) stored.set(key(m.round_code, m.side_a_entry, m.side_b_entry), m);
  const lookup = (a: Slot, b: Slot, round: string): { m: PublicCompetitionMatch; swap: boolean } | null => {
    if (a.kind !== 'entry' || b.kind !== 'entry') return null;
    const m = stored.get(key(round, a.entryId, b.entryId));
    return m ? { m, swap: m.side_a_entry !== a.entryId } : null;
  };

  let bracket: Bracket = created.bracket;
  // Apply confirmed results until nothing more can advance (each pass decides at least one match, so this ends).
  for (let guard = 0; guard < bracket.matches.length + 1; guard += 1) {
    let progressed = false;
    for (const bm of bracket.matches) {
      if (bm.state !== 'ready') continue;
      const hit = lookup(bm.a, bm.b, bm.round);
      if (!hit || !isConfirmedResult(hit.m)) continue;
      const decided = DECIDED.includes(hit.m.status);
      if (decided && hit.m.winner_side !== 'A' && hit.m.winner_side !== 'B') continue;
      const winner = decided ? (hit.swap ? flip(hit.m.winner_side as Side) : (hit.m.winner_side as Side)) : null;
      const r = applyResult(bracket, bm.id, {
        status: hit.m.status as 'completed' | 'walkover' | 'retired' | 'abandoned',
        winner,
        games: gamesOf(hit.m.id, hit.swap),
        confirmed: true,
      });
      if (r.ok) {
        bracket = r.bracket;
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }

  // A match still waiting for a player has no pair to look it up by, but its time and court may be set already. It is found by the one
  // side that is known, or as the only match of its round (the final, the third-place match); otherwise it is left out, never guessed.
  const waitingMatch = (a: Slot, b: Slot, round: string): PublicCompetitionMatch | null => {
    const open = koMatches.filter((m) => m.round_code === round && !(m.side_a_entry && m.side_b_entry));
    const known = [a, b].flatMap((s) => (s.kind === 'entry' ? [s.entryId] : []));
    const mine = open.filter((m) => known.some((id) => m.side_a_entry === id || m.side_b_entry === id));
    if (mine.length === 1) return mine[0]!;
    const alone = bracket.matches.filter((x) => x.round === round).length === 1 && koMatches.filter((m) => m.round_code === round).length === 1;
    return alone ? (open[0] ?? null) : null;
  };

  const rounds = new Map<string, BracketMatchView[]>();
  const applied = new Set<string>();
  const placed = new Set<string>();
  for (const bm of bracket.matches) {
    const hit = lookup(bm.a, bm.b, bm.round);
    if (hit && (bm.state === 'decided' || bm.state === 'abandoned')) applied.add(hit.m.id);
    const view: BracketMatchView = { id: bm.id, a: slotView(bm.a, faces, playersOf), b: slotView(bm.b, faces, playersOf) };
    if (hit) {
      placed.add(hit.m.id);
      view.dbId = hit.m.id;
      view.video = videoOf(hit.m);
      view.startsAt = hit.m.scheduled_at;
      view.court = hit.m.court_label;
    } else if (bm.state === 'waiting') {
      const m = waitingMatch(bm.a, bm.b, bm.round);
      if (m) {
        view.startsAt = m.scheduled_at;
        view.court = m.court_label;
      }
    }
    if (bm.state === 'decided' || bm.state === 'abandoned') {
      view.status = (bm.result?.status ?? 'completed') as MatchStatus;
      view.winner = bm.state === 'decided' && bm.winner ? (bm.a.kind === 'entry' && bm.a.entryId === bm.winner ? 'A' : 'B') : null;
      view.games = bm.result ? bm.result.games.map((g) => ({ a: g.a, b: g.b })) : [];
    } else if (bm.state === 'ready' || bm.state === 'waiting') {
      view.status = hit ? displayStatus(hit.m.status) : 'scheduled';
    }
    const list = rounds.get(bm.round);
    if (list) list.push(view);
    else rounds.set(bm.round, [view]);
  }
  // Every confirmed stored knockout result must sit in the derived tree; otherwise the tree would contradict the results list.
  if (koMatches.some((m) => isConfirmedResult(m) && !applied.has(m.id))) return null;
  if (everyStored && koMatches.some((m) => m.side_a_entry && m.side_b_entry && !placed.has(m.id))) return null;
  // D-165: the first round carries the line numbers of the draw sheet (its matches stand in draw order)
  const firstRound = [...rounds.values()][0] ?? [];
  if (firstRound.length * 2 === lines.length) firstRound.forEach((m, i) => { m.lines = [i * 2 + 1, i * 2 + 2]; });
  return [...rounds.entries()].map(([code, matches]) => ({ code, matches }));
}

/** Knockout rounds as stored (the stage after groups, or a draw that is not a clean bracket): no derivation, no guessing. */
function storedBracket(
  koMatches: readonly PublicCompetitionMatch[],
  faces: Map<string, { face: SideFace; seed: number | null }>,
  playersOf: (id: string | null) => PlayerRef[],
  gamesOf: (matchId: string, swap: boolean) => GameScore[],
  videoOf: (m: PublicCompetitionMatch) => MatchVideo | null,
): BracketRoundView[] {
  const rounds = new Map<string, BracketMatchView[]>();
  for (const m of [...koMatches].sort((x, y) => x.match_number - y.match_number)) {
    const confirmed = isConfirmedResult(m);
    const side = (entry: string | null): SlotView => (entry ? { kind: 'entry', players: playersOf(entry), seed: faces.get(entry)?.seed ?? null } : { kind: 'tbd' });
    const view: BracketMatchView = {
      id: m.id,
      dbId: m.id,
      video: videoOf(m),
      a: side(m.side_a_entry),
      b: side(m.side_b_entry),
      status: displayStatus(m.status),
      winner: confirmed && DECIDED.includes(m.status) ? m.winner_side : null,
      games: confirmed ? gamesOf(m.id, false) : [],
      startsAt: m.scheduled_at,
      court: m.court_label,
    };
    const list = rounds.get(m.round_code);
    if (list) list.push(view);
    else rounds.set(m.round_code, [view]);
  }
  return [...rounds.entries()].map(([code, matches]) => ({ code, matches }));
}

/** D-141: the organizer's details by tournament id, checked again with the admin's rule (a held-back field is simply not shown). */
function listingDetailsById(rows: RawCompetitionData['listingDetails']): Map<string, ListingDetails> {
  const out = new Map<string, ListingDetails>();
  for (const r of rows ?? []) {
    if (!r || typeof r.tournament_id !== 'string') continue;
    const { details } = checkListingDetails({
      organization: r.organization, categories: r.categories_text, ageGroups: r.age_groups_text, entryFee: r.entry_fee,
      registrationDetails: r.registration_details, registrationLink: r.registration_url,
    });
    if (!isEmptyListingDetails(details)) out.set(r.tournament_id, details);
  }
  return out;
}

/** D-159: the rules text and the last day to register by tournament id, checked again with the admin's rule. */
function tournamentRulesById(rows: RawCompetitionData['tournamentRules']): Map<string, { rulesText: string | null; registrationDeadline: string | null }> {
  const out = new Map<string, { rulesText: string | null; registrationDeadline: string | null }>();
  for (const r of rows ?? []) {
    if (!r || typeof r.tournament_id !== 'string') continue;
    out.set(r.tournament_id, publicRules(r.rules_text, r.registration_deadline));
  }
  return out;
}

function publicRules(text: string | null, deadline: string | null): { rulesText: string | null; registrationDeadline: string | null } {
  const rules = detailText(text);
  return { rulesText: rules !== null && rulesTextProblem(rules) === null ? rules : null, registrationDeadline: isIsoDate(deadline) ? deadline : null };
}

const NO_RULES = { rulesText: null, registrationDeadline: null };

const PLAYER_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isPlayerSlug = (v: unknown): v is string => typeof v === 'string' && v.length <= 120 && PLAYER_SLUG.test(v);

/** D-159: the players of `publicPlayers` rows whose entry a page really names, each once. */
function publicPlayersOf(rows: readonly PublicPlayerRow[], tournaments: readonly CompetitionTournamentPage[]): PublicPlayer[] {
  const named = new Map<string, { name: string; at: PublicPlayer['entries'][number] }>();
  for (const t of tournaments) {
    for (const e of t.events) {
      for (const entry of e.entries) {
        entry.players.forEach((p, i) => {
          if (p.slug) named.set(`${entry.id}|${i + 1}`, { name: p.name as string, at: { entryId: entry.id, eventId: e.id, eventTitle: e.title, eventPath: e.path, tournamentName: t.name, tournamentPath: t.path } });
        });
      }
    }
  }
  const bySlug = new Map<string, PublicPlayer>();
  for (const r of rows) {
    const hit = named.get(`${r.entry_id}|${r.player_position}`);
    if (!hit) continue;
    const bio = detailText(r.bio);
    const item = bySlug.get(r.player_slug) ?? { slug: r.player_slug, name: hit.name, district: shownText(r.district), academy: shownText(r.academy), bio: bio && heldReason('registrationDetails', bio) === null ? bio : null, entries: [] };
    if (!item.entries.some((x) => x.entryId === hit.at.entryId)) item.entries.push(hit.at);
    bySlug.set(r.player_slug, item);
  }
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name, 'en-IN') || a.slug.localeCompare(b.slug));
}

const textOrNull = (v: string | null | undefined): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

export function buildCompetitionSite(raw: RawCompetitionData, opts: { source: CompetitionSource; supabaseUrl?: string | null }): CompetitionSite {
  const detailsOf = listingDetailsById(raw.listingDetails);
  const dropped = { tournaments: 0, events: 0, rankingSnapshots: 0 };
  const tournamentsById = new Map<string, CompetitionTournamentRow>();
  const usedSlugs = new Set<string>();
  for (const t of raw.tournaments) {
    if (!isCompetitionTournamentSlug(t.slug) || usedSlugs.has(t.slug) || typeof t.name !== 'string' || t.name.trim() === '') {
      dropped.tournaments += 1;
      continue;
    }
    usedSlugs.add(t.slug);
    tournamentsById.set(t.id, t);
  }

  const rulesOf = tournamentRulesById(raw.tournamentRules);
  const countOf = new Map((raw.entryCounts ?? []).filter((c) => Number.isInteger(c.confirmed_entries) && c.confirmed_entries >= 0).map((c) => [c.event_id, c.confirmed_entries]));
  const feeOf = new Map((raw.eventFees ?? []).filter((f) => validFee(f.entry_fee_paise)).map((f) => [f.event_id, f.entry_fee_paise]));
  const videos = new Map((raw.matchVideos ?? []).map((v) => [v.match_id, v]));
  const people = new Map((raw.publicPlayers ?? []).map((p) => [`${p.entry_id}|${p.player_position}`, p]));
  const clubs = new Map((raw.entryClubs ?? []).map((c) => [c.entry_id, c]));
  const slotsByDraw = groupBy(raw.slots, (s) => s.draw_id);
  const drawByEvent = new Map(raw.draws.map((d) => [d.event_id, d]));
  const matchesByEvent = groupBy(raw.matches, (m) => m.event_id);
  const gamesByMatch = new Map<string, PublicCompetitionMatchGame[]>();
  for (const [id, list] of groupBy(raw.games, (g) => g.match_id)) gamesByMatch.set(id, [...list].sort((x, y) => x.game_number - y.game_number));

  const pages = new Map<string, CompetitionTournamentPage>();
  const codesByTournament = new Map<string, Set<string>>();
  const events = [...raw.events].sort((x, y) => x.category.localeCompare(y.category) || (x.age_group ?? '').localeCompare(y.age_group ?? '') || x.id.localeCompare(y.id));
  for (const e of events) {
    const t = tournamentsById.get(e.tournament_id);
    const code = eventCode(e.category, e.age_group);
    const codes = codesByTournament.get(e.tournament_id) ?? new Set<string>();
    if (!t || code === null || codes.has(code) || (e.status !== 'open' && e.status !== 'closed')) {
      dropped.events += 1;
      continue;
    }
    codes.add(code);
    codesByTournament.set(e.tournament_id, codes);
    let page = pages.get(t.id);
    if (!page) {
      page = {
        id: t.id,
        slug: t.slug,
        name: t.name.trim(),
        path: competitionTournamentPath(t.slug),
        startDate: isIsoDate(t.start_date) ? t.start_date : null,
        endDate: isIsoDate(t.end_date) ? t.end_date : null,
        city: t.city,
        venue: t.venue,
        district: textOrNull(t.district),
        level: textOrNull(t.level),
        ...(rulesOf.get(t.id) ?? NO_RULES),
        status: t.status,
        posterUrl: publicPosterUrl(opts.supabaseUrl, t.poster_path),
        details: detailsOf.get(t.id) ?? null,
        events: [],
        matchesPath: competitionMatchesPath(t.slug),
        phase: 'upcoming',
        figures: { events: 0, entries: 0, played: 0, toPlay: 0, courts: 0 },
        matches: [],
      };
      pages.set(t.id, page);
    }
    const draw = drawByEvent.get(e.id);
    const parts = buildEventParts({
      event: e,
      slots: draw ? [...(slotsByDraw.get(draw.id) ?? [])] : [],
      matches: [...(matchesByEvent.get(e.id) ?? [])],
      gamesByMatch,
      clubs,
      videos,
      people,
    });
    page.events.push({
      id: e.id,
      code,
      path: competitionEventPath(t.slug, code),
      tournamentSlug: t.slug,
      tournamentName: page.name,
      title: eventTitle(e.category, e.age_group),
      category: e.category,
      ageGroup: e.age_group,
      format: e.format,
      formatText: FORMAT_TEXT[e.format] ?? e.format,
      rulesetWords: wordsOfRuleset(e.ruleset),
      entryCount: draw !== undefined ? parts.entries.length : (countOf.get(e.id) ?? null),
      feeText: eventFeeText(e.category, feeOf.get(e.id) ?? null),
      feePaise: feeOf.get(e.id) ?? null,
      status: e.status,
      junior: eventIsJunior({ category: e.category, ageGroup: e.age_group, isJunior: e.is_junior }),
      drawPublished: draw !== undefined,
      ...parts,
    });
  }

  // overview: every match of the tournament, its figures and its phase as of the snapshot
  const today = istDateOf(raw.generatedAt);
  const rawStatuses = groupBy(raw.matches, (m) => m.event_id);
  for (const page of pages.values()) {
    page.matches = page.events.flatMap((e) => e.matches.map((m) => ({ ...m, eventCode: e.code, eventTitle: e.title, eventPath: e.path })));
    page.figures = tournamentFigures(page.events);
    page.phase = tournamentPhase(
      {
        status: page.status,
        startDate: page.startDate,
        endDate: page.endDate,
        matchStatuses: page.events.flatMap((e) => (rawStatuses.get(e.id) ?? []).map((m) => m.status)),
      },
      today,
    );
  }

  const tournaments = [...pages.values()].sort(
    (x, y) => (y.startDate ?? '').localeCompare(x.startDate ?? '') || x.name.localeCompare(y.name, 'en-IN') || x.slug.localeCompare(y.slug),
  );

  const rankings: RankingPageItem[] = [];
  for (const [snapshotId, rows] of groupBy(raw.rankings, (r) => r.snapshot_id)) {
    const first = rows[0]!;
    if (!rankingIsShowable(first.category, first.age_group) || !isIsoDate(first.as_of) || rows.some((r) => r.category !== first.category || r.age_group !== first.age_group)) {
      dropped.rankingSnapshots += 1;
      continue;
    }
    const shown = rows.filter(rankingRowIsShowable).filter((r) => Number.isInteger(r.rank) && r.rank > 0);
    const items: RankingItem[] = shown.map((r) => ({
      rank: publicRank(r.rank, shown),
      player: { name: (r.player_name as string).trim(), protected: false },
      points: r.points,
      played: r.events_counted,
    }));
    const scope = first.category ? eventTitle(first.category, first.age_group) : first.age_group ? (ageGroupLabel(first.age_group) ?? first.age_group) : '';
    const label = typeof first.label === 'string' && first.label.trim() !== '' ? first.label.trim() : 'Ranking';
    rankings.push({ snapshotId, label, title: scope && !label.includes(scope) ? `${label} (${scope})` : label, asOf: first.as_of, items });
  }
  rankings.sort((x, y) => y.asOf.localeCompare(x.asOf) || x.title.localeCompare(y.title, 'en-IN'));

  // D-137: approved tournaments with no event yet, for the lists; never one that already has a page, never a bad address or no first day
  const pageSlugs = new Set(tournaments.map((t) => t.slug));
  const listOnly: ListOnlyTournament[] = [];
  for (const t of raw.listOnly ?? []) {
    if (!isCompetitionTournamentSlug(t.slug) || pageSlugs.has(t.slug) || typeof t.name !== 'string' || t.name.trim() === '' || !isIsoDate(t.start_date)) continue;
    pageSlugs.add(t.slug);
    const endDate = isIsoDate(t.end_date) && t.end_date >= t.start_date ? t.end_date : null;
    listOnly.push({ slug: t.slug, name: t.name.trim(), startDate: t.start_date, endDate, city: t.city, venue: t.venue, district: t.district ?? null, status: t.status, posterUrl: publicPosterUrl(opts.supabaseUrl, t.poster_path),
      path: competitionTournamentPath(t.slug), level: typeof t.level === 'string' && t.level.trim() !== '' ? t.level : null,
      categories: Array.isArray(t.categories) ? t.categories.filter((c): c is string => typeof c === 'string' && LISTING_CATEGORIES.has(c)) : [],
      details: detailsOf.get(t.id) ?? null,
      ...(rulesOf.get(t.id) ?? NO_RULES) });
  }

  return { source: opts.source, generatedAt: raw.generatedAt, tournaments, listOnly, rankings, publicPlayers: publicPlayersOf(raw.publicPlayers ?? [], tournaments), dropped };
}

/**
 * The rank of a shown row among the SHOWN rows only: 1 + the number of shown rows with a strictly better original rank. Ties stay ties
 * and there are no gaps, so a protected player who was left out leaves no trace (1, =2, =2, 4 rather than 1, =2, =2, 5).
 */
export function publicRank(original: number, shown: readonly { rank: number }[]): number {
  return 1 + shown.filter((r) => r.rank < original).length;
}

/**
 * "Updated Friday, 30 October 2026 at 12:00 pm (India time)": when this snapshot was taken (the pages are rebuilt nightly or on demand,
 * so times, courts and "In progress" can be out of date). Empty for an unreadable instant.
 */
export function updatedText(generatedAt: string): string {
  try {
    return `Updated ${formatInstantIst(generatedAt)}`;
  } catch {
    return '';
  }
}

/** SportsEvent structured data for a tournament with a readable start date, from real data only (null for the fictional seed). */
export function competitionTournamentJsonLd(t: CompetitionTournamentPage, source: CompetitionSource, origin: string | URL): Record<string, unknown> | null {
  if (source === 'seed' || !t.startDate) return null;
  const status = t.status === 'cancelled' ? 'cancelled' : t.status === 'postponed' ? 'postponed' : 'scheduled';
  return sportsEventJsonLd({
    name: t.name,
    startDate: t.startDate,
    endDate: t.endDate,
    url: absoluteUrl(t.path, origin),
    venue: t.venue,
    city: t.city,
    status,
  });
}

/** "7–8 November 2026" (India dates through src/lib/dates.ts), or a plain "Dates to be confirmed". */
export function tournamentWhen(t: Pick<CompetitionTournamentPage, 'startDate' | 'endDate'>): string {
  return t.startDate ? formatDateRange(t.startDate, t.endDate) : 'Dates to be confirmed';
}

/** "Demo Indoor Stadium, Sampleur", or an empty string. */
export function tournamentPlace(t: Pick<CompetitionTournamentPage, 'venue' | 'city'>): string {
  return [t.venue, t.city].filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()).join(', ');
}

/** "1 event", "3 events". */
export function eventCountText(n: number): string {
  return `${n} event${n === 1 ? '' : 's'}`;
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = out.get(k);
    if (list) list.push(item);
    else out.set(k, [item]);
  }
  return out;
}

/**
 * The /competitions/ page of an owner-entered tournament (src/content/tournaments.ts), for a link from its /tournaments/<slug>/ page.
 * The SAME slug AND the SAME start date are required, so an unrelated database tournament that happens to share a slug is never
 * linked. Null for the fictional seed (a made-up draw must never be linked from a real tournament), when either start date is
 * missing, and when the site has no such tournament (for example a build without competition pages).
 */
export function competitionLinkFor(
  site: Pick<CompetitionSite, 'source' | 'tournaments'>,
  tournament: { slug: string; startDate: string | null | undefined },
): string | null {
  if (site.source === 'seed') return null;
  if (!isIsoDate(tournament.startDate)) return null;
  return site.tournaments.find((t) => t.slug === tournament.slug && t.startDate === tournament.startDate)?.path ?? null;
}
