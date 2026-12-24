// The profile of a player from ENTERED RESULTS (D-159). PURE: no I/O, no clock. It reads only the finished page model of the
// competition pages (../public/model.ts), so it can show nothing those pages do not show already.
//
// Rules (tests/competition-players/profile.test.ts):
//  - Who: a player the model gave a page key (`slug`). The model does that only for a named, confirmed adult in a published draw while
//    the owner's switch is on; here a side with any protected player and a junior event are skipped once more (fail closed, D-012, D-109).
//    A pair with a protected partner is masked as a whole on the event page, so that match is simply not on the profile. The page
//    never says that, or how many, matches are missing for this reason: it would point at somebody.
//  - What counts: confirmed results with a winner (completed, walkover, retired). Numbers come from playerStats() (../stats): a
//    walkover is not a match played; a retirement is a win or a loss, and both are also told apart in words.
//  - An opposing side with a protected player stays "Protected player" (its PlayerRefs are passed on as they are).
//  - A match without a time counts too, under the tournament's first day.
//  - Entered results only: nothing here comes from video titles (D-110, D-016).
import { roundLabel, bracketRoundRank, gamesText, outcomeNote, sideHasProtected, type PlayerRef } from '../../../components/competition/helpers';
import { istDateOf } from '../../dates';
import type { CompetitionEventPage, CompetitionSite, CompetitionTournamentPage, EventMatchItem } from '../public/model';
import { tournamentWhen } from '../public/model';
import { playerStats, type PlayerStats, type StatsBlock, type StatsMatch } from '../stats/player-stats';
import type { Category, Side } from '../types';
import { isPlayerPageSlug } from './slug';

export interface ProfileMatch {
  id: string;
  /** India calendar date; null when neither the match nor its tournament has one. */
  date: string | null;
  eventTitle: string;
  eventPath: string;
  tournamentName: string;
  /** "Quarter-final", "Group A". */
  roundText: string;
  /** The other player of the pair; null in singles. */
  partner: PlayerRef | null;
  opponents: readonly PlayerRef[];
  won: boolean;
  /** "Walkover", "Retired" or "". */
  note: string;
  /** The games from this player's side ("21-15, 18-21, 21-19"); "" when there are none. */
  score: string;
  /** A plain YouTube address, or null. */
  videoHref: string | null;
}

export interface ProfileEvent {
  eventTitle: string;
  eventPath: string;
  tournamentName: string;
  tournamentPath: string;
  /** "7-8 November 2026", or "Dates to be confirmed". */
  when: string;
  /** "Winner", "Semi-finalist", "Quarter-final so far" ... */
  stage: string;
}

export interface PlayerProfile {
  slug: string;
  name: string;
  club: string | null;
  district: string | null;
  bio: string | null;
  stats: PlayerStats;
  /** Newest tournament first. */
  events: ProfileEvent[];
  /** Different tournaments among `events`. */
  tournamentCount: number;
  /** Decided, confirmed matches, newest first. */
  matches: ProfileMatch[];
  /** YYYY-MM-DD of the newest result; null when there is none. */
  lastmod: string | null;
}

const DECIDED: readonly string[] = ['completed', 'walkover', 'retired'];
const KNOCKOUT = ['R128', 'R64', 'R32', 'R16', 'QF', 'SF', 'F'];
/** Sorts a match with no date at all first; never shown. */
const NO_DATE = '1970-01-01';

const onSide = (players: readonly PlayerRef[] | null | undefined, slug: string): boolean => !sideHasProtected(players) && players!.some((p) => p.slug === slug);

interface Found {
  t: CompetitionTournamentPage;
  e: CompetitionEventPage;
  m: EventMatchItem;
  side: Side;
}

/** Oldest first: by day, then by time when both have one, then by round and match number. */
function byPlay(x: Found, y: Found): number {
  const dx = dayOf(x) ?? NO_DATE;
  const dy = dayOf(y) ?? NO_DATE;
  if (dx !== dy) return dx < dy ? -1 : 1;
  if (x.m.startsAt && y.m.startsAt) {
    const diff = Date.parse(x.m.startsAt) - Date.parse(y.m.startsAt);
    if (diff) return diff;
  }
  return roundRank(x.m.round) - roundRank(y.m.round) || x.m.matchNumber - y.m.matchNumber || (x.m.id < y.m.id ? -1 : x.m.id > y.m.id ? 1 : 0);
}

const roundRank = (code: string): number => (code === 'group' || code === 'league' ? -1 : bracketRoundRank(code));

function dayOf(f: Pick<Found, 't' | 'm'>): string | null {
  return istDateOf(f.m.startsAt) ?? f.t.startDate ?? f.t.endDate;
}

/** Every player with a page: the model's list, plus any other player it gave a page key (so a printed link always has a page). */
export function buildPlayerProfiles(site: Pick<CompetitionSite, 'tournaments' | 'publicPlayers'>): PlayerProfile[] {
  const people = new Map<string, Pick<PlayerProfile, 'name' | 'club' | 'district' | 'bio'>>();
  for (const p of site.publicPlayers) if (isPlayerPageSlug(p.slug)) people.set(p.slug, { name: p.name, club: p.academy, district: p.district, bio: p.bio });

  const events = new Map<string, Map<string, { t: CompetitionTournamentPage; e: CompetitionEventPage }>>();
  const decided = new Map<string, Found[]>();
  const slugsOf = (players: readonly PlayerRef[]): string[] => {
    if (sideHasProtected(players)) return [];
    return players.flatMap((p) => {
      if (!isPlayerPageSlug(p.slug)) return [];
      if (!people.has(p.slug)) people.set(p.slug, { name: p.name as string, club: p.club ?? null, district: p.district ?? null, bio: null });
      return [p.slug];
    });
  };
  for (const t of site.tournaments) {
    for (const e of t.events) {
      if (e.junior) continue;
      const played = (slug: string): void => {
        const map = events.get(slug) ?? new Map();
        map.set(e.id, { t, e });
        events.set(slug, map);
      };
      for (const entry of e.entries) slugsOf(entry.players).forEach(played);
      for (const m of e.matches) {
        for (const side of ['A', 'B'] as const) {
          for (const slug of slugsOf(side === 'A' ? m.a : m.b)) {
            played(slug);
            if (!m.confirmed || m.winner === null || !DECIDED.includes(m.status)) continue;
            const list = decided.get(slug) ?? [];
            list.push({ t, e, m, side });
            decided.set(slug, list);
          }
        }
      }
    }
  }

  return [...people.entries()]
    .map(([slug, person]) => profileOf(slug, person, [...(events.get(slug)?.values() ?? [])], (decided.get(slug) ?? []).sort(byPlay)))
    .sort((x, y) => x.name.localeCompare(y.name, 'en-IN') || (x.slug < y.slug ? -1 : 1));
}

function profileOf(
  slug: string,
  person: Pick<PlayerProfile, 'name' | 'club' | 'district' | 'bio'>,
  played: { t: CompetitionTournamentPage; e: CompetitionEventPage }[],
  found: Found[],
): PlayerProfile {
  const updated = found.flatMap((f) => istDateOf(f.e.results.find((r) => r.id === f.m.id)?.updatedAt) ?? []);
  const newestFirst = [...played].sort(
    (x, y) => (y.t.startDate ?? '').localeCompare(x.t.startDate ?? '') || x.t.name.localeCompare(y.t.name, 'en-IN') || x.e.title.localeCompare(y.e.title, 'en-IN'),
  );
  return {
    slug,
    ...person,
    stats: playerStats(found.map((f, i) => statsMatch(f, i, slug)), slug),
    events: newestFirst.map(({ t, e }) => ({
      eventTitle: e.title,
      eventPath: e.path,
      tournamentName: t.name,
      tournamentPath: t.path,
      when: tournamentWhen(t),
      stage: stageReached(e, slug, found.some((f) => f.e.id === e.id), t.phase === 'completed'),
    })),
    tournamentCount: new Set(played.map((p) => p.t.id)).size,
    matches: [...found].reverse().map((f) => profileMatch(f, slug)),
    lastmod: updated.sort().at(-1) ?? null,
  };
}

/** The calculator only needs to know that the people are different: everybody but the player gets a made-up key. */
function statsMatch(f: Found, order: number, slug: string): StatsMatch {
  const keys = (side: Side): string[] => (side === 'A' ? f.m.a : f.m.b).map((p, i) => (side === f.side && p.slug === slug ? slug : `?${side}${i}`));
  return {
    id: f.m.id,
    date: dayOf(f) ?? NO_DATE,
    order,
    category: f.e.category as Category,
    round: f.m.round,
    tournamentId: f.t.id,
    sideA: keys('A'),
    sideB: keys('B'),
    result: { status: f.m.status as 'completed' | 'walkover' | 'retired', winner: f.m.winner, games: f.m.games, confirmed: true },
  };
}

function profileMatch(f: Found, slug: string): ProfileMatch {
  const own = f.side === 'A' ? f.m.a : f.m.b;
  const games = f.side === 'A' ? f.m.games : f.m.games.map((g) => ({ a: g.b, b: g.a }));
  return {
    id: f.m.id,
    date: dayOf(f),
    eventTitle: f.e.title,
    eventPath: f.e.path,
    tournamentName: f.t.name,
    roundText: f.m.round === 'group' && f.m.group ? (/^group\b/i.test(f.m.group) ? f.m.group : `Group ${f.m.group}`) : roundLabel(f.m.round),
    partner: own.find((p) => p.slug !== slug) ?? null,
    opponents: f.side === 'A' ? f.m.b : f.m.a,
    won: f.m.winner === f.side,
    note: outcomeNote(f.m.status),
    score: gamesText(games),
    videoHref: f.m.video?.href ?? null,
  };
}

/** How far the player got in one event, only as far as the published draw and the confirmed results say. */
export function stageReached(e: CompetitionEventPage, slug: string, hasResult: boolean, over: boolean): string {
  if (e.podium) {
    if (onSide(e.podium.winner, slug)) return 'Winner';
    if (onSide(e.podium.runnerUp, slug)) return 'Runner-up';
    if (onSide(e.podium.third, slug)) return 'Third place';
    if (e.podium.semiFinalists.some((s) => onSide(s, slug))) return 'Semi-finalist';
  }
  if (!hasResult) return over ? 'No result recorded' : 'In the draw';
  // the furthest knockout round whose line holds the player (a bye or a win moves the player on in the tree)
  let best: { rank: number; code: string; won: boolean | null } | null = null;
  for (const round of e.bracket ?? []) {
    const rank = KNOCKOUT.indexOf(round.code);
    if (rank < 0) continue;
    for (const m of round.matches) {
      const side = m.a.kind === 'entry' && onSide(m.a.players, slug) ? 'A' : m.b.kind === 'entry' && onSide(m.b.players, slug) ? 'B' : null;
      if (side && (!best || rank > best.rank)) best = { rank, code: round.code, won: m.winner ? m.winner === side : null };
    }
  }
  if (best) {
    if (best.won === true && best.code === 'F') return 'Winner';
    // a won match whose next round is not stored yet: the player is through to it
    const code = best.won === true ? KNOCKOUT[best.rank + 1]! : best.code;
    if (best.won === false) return code === 'F' ? 'Runner-up' : code === 'SF' ? 'Semi-finalist' : roundLabel(code);
    return over ? roundLabel(code) : `${roundLabel(code)} so far`;
  }
  const only = e.format === 'round_robin' && e.groups.length === 1 ? e.groups[0]! : null;
  if (only?.complete) {
    const row = only.standings.find((r) => onSide(r.players, slug));
    if (row && only.standings.filter((r) => r.position === row.position).length === 1) return `Place ${row.position} of ${only.standings.length}`;
  }
  return e.format === 'round_robin' ? 'Round robin' : 'Group stage';
}

const times = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** What the wins and losses leave out or include, in words: walkovers and retirements. Empty when there are none. */
export function specialResults(b: StatsBlock): string[] {
  const out: string[] = [];
  const { walkovers: w, retirements: r } = b;
  if (w.won > 0) out.push(`Went through ${times(w.won, 'time', 'times')} by walkover. No match was played, so it is not counted as a win.`);
  if (w.lost > 0) out.push(`Gave ${times(w.lost, 'walkover', 'walkovers')}. No match was played, so it is not counted as a loss.`);
  if (r.won > 0) out.push(`${times(r.won, 'win', 'wins')} because the other side retired during the match.`);
  if (r.lost > 0) out.push(`${times(r.lost, 'loss', 'losses')} because of retiring during the match.`);
  return out;
}
