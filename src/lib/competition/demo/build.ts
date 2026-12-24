// Builds the made-up "Demo Tamil Nadu State Open" by RUNNING THE REAL ENGINES: draws/ (seeds, byes, club and district separation, groups
// crossed over), brackets/ (winners advance), public/standings.ts (who leaves a group), scoring/ (every score is checked) and scheduling/
// (courts, times, rest). PURE and deterministic: the only input is the day it is shown on (YYYY-MM-DD, India); no clock, no Math.random.
// Anything an engine refuses throws: a broken demo must never look like a real one. Match numbers follow the admin's rule
// (src/lib/admin/competition/draw.ts): bracket order in a knockout, round by round in a league, the knockout numbered on after the groups.
import { addDays, isIsoDate } from '../../dates';
import { BYE, applyResult, createBracket, type Bracket, type Slot } from '../brackets';
import { groupsThenKnockout, roundRobin, singleElimination, type RoundRobinDraw } from '../draws';
import { shuffle } from '../draws/bracket';
import { computeStandings, type StandingResult } from '../public/standings';
import { formatLocal, localToUtc, scheduleMatches, type SchedulableMatch } from '../scheduling';
import { recordPoint, startMatch, validateMatch, type LiveState, type Ruleset } from '../scoring';
import { seededRandom, type Category, type Entry, type GameScore, type Random, type RoundCode, type Side } from '../types';
import { CLOSE_GAME, DEMO_EVENTS, DEMO_PEOPLE, DEMO_SESSIONS, HIDDEN_ADULT_KEY, LIVE_MINUTES, LIVE_SCORES, PLAY_HOURS, REST_MINUTES, STATE_OPEN, UNKNOWN_AGE_KEY, demoId, type DemoEventPlan, type DemoPerson } from './data';

export interface DemoEntry {
  id: string;
  eventId: string;
  /** Person ids: 1 (singles) or 2 (doubles). */
  players: readonly string[];
  seed: number | null;
}

export interface DemoSlot {
  position: number;
  /** null = a bye. */
  entryId: string | null;
  group: string | null;
}

export interface DemoEvent {
  id: string;
  key: DemoEventPlan['key'];
  category: Category;
  ageGroup: string | null;
  isJunior: boolean;
  format: DemoEventPlan['format'];
  ruleset: Ruleset;
  capacity: number;
  entryFeePaise: number;
  entries: readonly DemoEntry[];
  draw: { id: string; seed: number; advancePerGroup: number | null; slots: readonly DemoSlot[]; /** A result locks the draw. */ status: 'published' | 'locked' };
}

export type DemoMatchStatus = 'scheduled' | 'live' | 'completed' | 'walkover' | 'retired';

export interface DemoMatch {
  id: string;
  eventId: string;
  number: number;
  round: RoundCode;
  group: string | null;
  /** Entry ids; null while an earlier match is not decided. */
  a: string | null;
  b: string | null;
  /** The match numbers whose winners play here (knockout only). */
  feeders: readonly { number: number; side: Side }[];
  startsAt: string;
  endsAt: string;
  court: string;
  status: DemoMatchStatus;
  /** Set exactly for a finished match; every finished match is confirmed. */
  winner: Side | null;
  games: readonly GameScore[];
}

export interface DemoLiveMatch {
  matchId: string;
  firstServer: Side;
  /** Every rally winner in order: "ABBA...". */
  rallies: string;
}

export interface StateOpenDemo {
  /** The day the demo is shown on, and the moment of that day (30 minutes into the two live matches). */
  today: string;
  now: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  publishedAt: string;
  people: readonly DemoPerson[];
  courts: readonly { id: string; label: string; sort: number }[];
  venueId: string;
  events: readonly DemoEvent[];
  matches: readonly DemoMatch[];
  live: readonly DemoLiveMatch[];
  /** Videos as the owner would link them, also on two matches with a protected side (the public pages must drop those). Made-up ids. */
  videos: readonly { matchId: string; videoId: string; startSeconds: number | null }[];
  /** An entry not in the list has not settled its fee yet. */
  payments: readonly { entryId: string; status: 'paid' | 'waived' }[];
}

const broken = (what: string): never => {
  throw new Error(`State open demo: ${what}`);
};

const PERSON = new Map(DEMO_PEOPLE.map((p) => [p.key, p]));
const personOf = (key: string): DemoPerson => PERSON.get(key) ?? broken(`unknown person ${key}`);

/** One word for a pair: the value both confirmed adults share (the admin's rule for "keep apart"). */
function shared(people: readonly DemoPerson[], pick: (p: DemoPerson) => string): string | null {
  const values = people.map((p) => (p.ageStatus === 'adult_confirmed' ? pick(p) : null));
  return values[0] !== null && values.every((v) => v === values[0]) ? (values[0] ?? null) : null;
}

// ----------------------------------------------------------------------------- scores

/** A believable finished game: usually clear, now and then past the winning score. */
function winningGame(r: Ruleset, random: Random): [number, number] {
  const p = r.pointsToWin;
  if (r.winBy > 1 && random() < 0.15) {
    const extra = Math.floor(random() * 3);
    return [p + 1 + extra, p - 1 + extra];
  }
  const low = Math.floor(p * 0.4);
  return [p, low + Math.floor(random() * (p - 1 - low))]; // the loser stays two points behind: 30-29 is kept for one match
}

function gamesFor(r: Ruleset, winner: Side, random: Random): GameScore[] {
  const wonByLoser = r.gamesToWin > 1 && random() < 0.35 ? Math.floor(random() * r.gamesToWin) : -1;
  const total = r.gamesToWin + (wonByLoser >= 0 ? 1 : 0);
  return Array.from({ length: total }, (_, i) => {
    const [hi, lo] = winningGame(r, random);
    return (winner === 'A') !== (i === wonByLoser) ? { a: hi, b: lo } : { a: lo, b: hi };
  });
}

/** The rallies of a match in progress, checked by the scoring engine: they give exactly these games. */
function ralliesOf(r: Ruleset, firstServer: Side, games: readonly (readonly [number, number])[]): string {
  const started = startMatch(r, { firstServer });
  let state: LiveState = started.ok ? started.state : broken('the live match does not start');
  let out = '';
  for (const [a, b] of games) {
    // the side that is ahead at the end also takes the last rally; before that the points alternate in proportion
    const last: Side = a >= b ? 'A' : 'B';
    let x = 0;
    let y = 0;
    while (x + y < a + b) {
      const left = a + b - x - y;
      const side: Side = left === 1 ? last : x * b <= y * a && x < (last === 'A' ? a - 1 : a) ? 'A' : y < (last === 'B' ? b - 1 : b) ? 'B' : 'A';
      const next = recordPoint(state, side);
      state = next.ok ? next.state : broken(next.reasons.join(' '));
      out += side;
      if (side === 'A') x += 1;
      else y += 1;
    }
  }
  const have = [...state.games, ...(state.current ? [state.current] : [])].map((g) => `${g.a}-${g.b}`).join(' ');
  if (state.matchOver || have !== games.map((g) => g.join('-')).join(' ')) broken(`the live score reads ${have}`);
  return out;
}

// ----------------------------------------------------------------------------- one event

interface Planned {
  number: number;
  round: RoundCode;
  group: string | null;
  a: string | null;
  b: string | null;
  feeders: { number: number; side: Side }[];
  status: DemoMatchStatus;
  winner: Side | null;
  games: GameScore[];
}

function buildEvent(plan: DemoEventPlan): { event: DemoEvent; matches: Planned[] } {
  const eventId = demoId(4000 + plan.no);
  const entries: DemoEntry[] = plan.entries.map((keys, i) => ({ id: demoId(6000 + plan.no * 100 + i + 1), eventId, players: keys.map((k) => personOf(k).id), seed: i < plan.seeds ? i + 1 : null }));
  const strength = new Map(entries.map((e, i) => [e.id, i + 1]));
  const engine: Entry[] = entries.map((e, i) => {
    const people = plan.entries[i]!.map(personOf);
    return { id: e.id, players: e.players, ...(e.seed !== null ? { seed: e.seed } : {}), club: shared(people, (p) => p.club), district: shared(people, (p) => p.district) };
  });

  /** The result of a played match: the stronger entry wins, unless the plan says otherwise. Checked by the scoring engine. */
  const play = (number: number, a: string, b: string): Pick<Planned, 'status' | 'winner' | 'games'> => {
    const stronger: Side = strength.get(a)! < strength.get(b)! ? 'A' : 'B';
    const other: Side = stronger === 'A' ? 'B' : 'A';
    const winner = plan.upsets.includes(number) ? other : stronger;
    const loser: Side = winner === 'A' ? 'B' : 'A';
    const status = plan.walkovers.includes(number) ? 'walkover' : plan.retirements.includes(number) ? 'retired' : 'completed';
    let games = status === 'walkover' ? [] : gamesFor(plan.ruleset, winner, seededRandom(plan.drawSeed * 1000 + number));
    if (status === 'retired') {
      const p = plan.ruleset.pointsToWin;
      const lead = { a: winner === 'A' ? p : p - 4, b: winner === 'A' ? p - 4 : p };
      games = [lead, { a: Math.floor(lead.a / 2), b: Math.floor(lead.b / 2) }];
    }
    const [s1, s2] = CLOSE_GAME.pair;
    if (plan.key === CLOSE_GAME.event && [strength.get(a), strength.get(b)].sort().join() === [s1, s2].join()) {
      games = [winner === 'A' ? { a: CLOSE_GAME.a, b: CLOSE_GAME.b } : { a: CLOSE_GAME.b, b: CLOSE_GAME.a }];
    }
    const check = validateMatch(games, plan.ruleset, status, status === 'walkover' ? { walkoverWinner: winner } : status === 'retired' ? { retiringSide: loser } : {});
    if (!check.valid || check.winner !== winner) broken(`${plan.key} match ${number}: ${check.reasons.join(' ')}`);
    return { status, winner, games };
  };
  const open = { status: 'scheduled' as const, winner: null, games: [] };

  /** A knockout from its first-round lines, numbered from `offset` + 1; a line with a bye has no match. */
  const knockout = (lines: readonly string[], offset: number): Planned[] => {
    const made = createBracket(lines);
    let bracket: Bracket = made.ok ? made.bracket : broken(made.message);
    const numberOf = new Map(bracket.matches.map((m, i) => [m.id, offset + i + 1]));
    const entryOf = (s: Slot): string | null => (s.kind === 'entry' ? s.entryId : null);
    const out: Planned[] = [];
    for (const { id } of bracket.matches) {
      const m = bracket.matches.find((x) => x.id === id)!;
      if (m.state === 'bye' || m.state === 'void') continue;
      const number = numberOf.get(id)!;
      const [a, b] = [entryOf(m.a), entryOf(m.b)];
      const feeders = bracket.matches.filter((x) => x.next?.matchId === id && x.state !== 'bye' && x.state !== 'void').map((x) => ({ number: numberOf.get(x.id)!, side: x.next!.side }));
      const row = { number, round: m.round, group: null, a, b, feeders };
      if (!plan.played.includes(m.round) || a === null || b === null) {
        out.push({ ...row, ...open, status: plan.live.includes(number) ? 'live' : 'scheduled' });
        continue;
      }
      const result = play(number, a, b);
      const applied = applyResult(bracket, id, { status: result.status as 'completed', winner: result.winner, games: result.games, confirmed: true });
      bracket = applied.ok ? applied.bracket : broken(applied.message);
      out.push({ ...row, ...result });
    }
    return out;
  };

  /** The rounds of a league or of one group, numbered from `offset` + 1. */
  const everyone = (rr: RoundRobinDraw, group: string | null, offset: number): Planned[] =>
    rr.rounds
      .flatMap((r) => r.matches)
      .map((m, i) => {
        const number = offset + i + 1;
        return { number, round: rr.roundCode, group, a: m.a, b: m.b, feeders: [], ...(plan.played.includes(rr.roundCode) ? play(number, m.a, m.b) : open) };
      });

  let slots: DemoSlot[];
  let matches: Planned[];
  if (plan.format === 'knockout') {
    const d = singleElimination(engine, { seed: plan.drawSeed, separateClubs: true, separateDistricts: true, maxSeeds: plan.seeds });
    const lines = d.ok ? d.draw.lines : broken(d.refusals.map((r) => r.message).join(' '));
    slots = lines.map((l) => ({ position: l.line, entryId: l.entryId, group: null }));
    matches = knockout(slots.map((s) => s.entryId ?? BYE), 0);
  } else if (plan.format === 'round_robin') {
    // seeds first, the others drawn by lot, as the admin makes it
    const byLot = shuffle(engine.filter((e) => e.seed === undefined).sort((x, y) => (x.id < y.id ? -1 : 1)), seededRandom(plan.drawSeed));
    const order = [...engine.filter((e) => e.seed !== undefined), ...byLot];
    const d = roundRobin(order, { roundCode: 'league' });
    slots = order.map((e, i) => ({ position: i + 1, entryId: e.id, group: null }));
    matches = everyone(d.ok ? d.draw : broken(d.refusals.map((r) => r.message).join(' ')), null, 0);
  } else {
    const { count, advance } = plan.groups ?? broken(`${plan.key} has no groups`);
    const d = groupsThenKnockout(engine, count, advance, { seed: plan.drawSeed, pattern: 'adjacent' });
    const draw = d.ok ? d.draw : broken(d.refusals.map((r) => r.message).join(' '));
    slots = [];
    matches = [];
    const placed = new Map<string, string>();
    for (const g of draw.groups) {
      for (const entryId of g.entryIds) slots.push({ position: slots.length + 1, entryId, group: g.name });
      const mine = everyone(g.schedule, g.name, matches.length);
      matches.push(...mine);
      const results: StandingResult[] = mine.map((m) => ({ a: m.a!, b: m.b!, status: m.status, winner: m.winner, games: m.games }));
      const table = computeStandings(g.entryIds, results);
      if (!table.complete || table.rows.some((r) => r.tied)) broken(`${plan.key} group ${g.name} has no clear order`);
      for (const r of table.rows) placed.set(`${g.name}${r.position}`, r.entryId);
    }
    matches.push(...knockout(draw.knockout.lines.map((q) => (q === null ? BYE : placed.get(`${q.group}${q.position}`)!)), matches.length));
  }

  const event: DemoEvent = {
    id: eventId,
    key: plan.key,
    category: plan.category,
    ageGroup: plan.ageGroup,
    isJunior: plan.ageGroup !== null,
    format: plan.format,
    ruleset: plan.ruleset,
    capacity: plan.capacity,
    entryFeePaise: plan.entryFeePaise,
    entries,
    draw: { id: demoId(5000 + plan.no), seed: plan.drawSeed, advancePerGroup: plan.groups?.advance ?? null, slots, status: plan.played.length > 0 ? 'locked' : 'published' },
  };
  return { event, matches };
}

// ----------------------------------------------------------------------------- the tournament

/** The whole tournament as it stands on `today` (YYYY-MM-DD, India): the third of its four days, at 11 in the morning. */
export function buildStateOpenDemo(today: string): StateOpenDemo {
  if (!isIsoDate(today)) throw new RangeError(`Not an ISO calendar date: ${String(today)}`);
  const startDate = addDays(today, STATE_OPEN.startOffset);
  const dates = Array.from({ length: STATE_OPEN.days }, (_, i) => addDays(startDate, i));
  const built = DEMO_EVENTS.map((plan) => ({ plan, ...buildEvent(plan) }));
  const matchId = (plan: DemoEventPlan, number: number): string => demoId(7000 + plan.no * 100 + number);

  // the order of play. A side not known yet holds everybody who can still get there, so no possible final clashes with another match.
  const toPlace: SchedulableMatch[] = DEMO_SESSIONS.flatMap((session) => {
    const { plan, event, matches } = built.find((x) => x.plan.key === session.event)!;
    const byNumber = new Map(matches.map((m) => [m.number, m]));
    const playersOf = new Map(event.entries.map((e) => [e.id, e.players]));
    const possible = (m: Planned, side: Side): readonly string[] => {
      const known = side === 'A' ? m.a : m.b;
      if (known !== null) return playersOf.get(known)!;
      const from = byNumber.get(m.feeders.find((f) => f.side === side)!.number)!;
      return [...possible(from, 'A'), ...possible(from, 'B')];
    };
    return session.rounds.flatMap((round) =>
      matches
        .filter((m) => m.round === round)
        .map((m, i) => ({
          id: matchId(plan, m.number),
          sideA: possible(m, 'A'),
          sideB: possible(m, 'B'),
          durationMinutes: session.minutes,
          earliestStart: localToUtc(dates[session.day]!, session.from),
          ...(session.courts ? { court: session.courts[i % session.courts.length]! } : {}),
          dependsOn: m.feeders.map((f) => matchId(plan, f.number)),
        })),
    );
  });
  const placed = scheduleMatches(toPlace, { courts: STATE_OPEN.courts, windows: dates.map((date) => ({ date, ...PLAY_HOURS })), restMinutes: REST_MINUTES });
  if (placed.unplaced.length > 0) broken(placed.unplaced.map((u) => `${u.matchId}: ${u.reason}`).join(' '));
  const at = new Map(placed.schedule.matches.map((m) => [m.matchId, m]));

  const matches: DemoMatch[] = built.flatMap(({ plan, event, matches: rows }) =>
    rows.map((m) => {
      const id = matchId(plan, m.number);
      const slot = at.get(id) ?? broken(`${plan.key} match ${m.number} is in no session`);
      return { id, eventId: event.id, ...m, startsAt: slot.start, endsAt: slot.end, court: slot.court };
    }),
  );

  const liveRows = matches.filter((m) => m.status === 'live');
  if (liveRows.length === 0) broken('no match is live');
  const now = new Date(Date.parse(liveRows[0]!.startsAt) + LIVE_MINUTES * 60_000).toISOString();
  const early = matches.find((m) => (m.winner !== null ? m.endsAt > now : m.status === 'live' ? m.startsAt > now || m.endsAt <= now : m.startsAt <= now));
  if (early) broken(`match ${early.id} (${early.status}, ${formatLocal(early.startsAt)}) does not fit the moment shown`);

  const live = liveRows.map((m) => {
    const score = LIVE_SCORES[m.number] ?? broken(`no live score for match ${m.number}`);
    const event = built.find((x) => x.event.id === m.eventId)!.event;
    return { matchId: m.id, firstServer: score.firstServer, rallies: ralliesOf(event.ruleset, score.firstServer, score.games) };
  });

  // videos: two finals-day favourites, the 30-29, and one match each of the hidden adult and of the half-protected pair
  const eventOf = (key: string): DemoEvent => built.find((x) => x.plan.key === key)!.event;
  const firstPlayedBy = (key: string, personKey: string): string => {
    const entry = eventOf(key).entries.find((e) => e.players.includes(personOf(personKey).id));
    const m = matches.find((x) => x.eventId === eventOf(key).id && x.games.length > 0 && (x.a === entry?.id || x.b === entry?.id));
    return (m ?? broken(`${personKey} has not played`)).id;
  };
  const find = (key: string, test: (m: DemoMatch) => boolean): string => (matches.find((m) => m.eventId === eventOf(key).id && test(m)) ?? broken(`no match for a video in ${key}`)).id;
  const picked: [string, number | null][] = [
    [find('xd', (m) => m.round === 'F'), 95],
    [find('ws', (m) => m.games.some((g) => Math.min(g.a, g.b) === CLOSE_GAME.b)), null],
    [find('ms', (m) => m.round === 'R16' && m.games.length === 3), 3725],
    [firstPlayedBy('ms', HIDDEN_ADULT_KEY), null],
    [firstPlayedBy('md', UNKNOWN_AGE_KEY), 40],
  ];

  return {
    today,
    now,
    startDate,
    endDate: dates[dates.length - 1]!,
    registrationDeadline: addDays(startDate, STATE_OPEN.deadlineOffset),
    publishedAt: localToUtc(addDays(startDate, STATE_OPEN.publishedOffset), '18:00'),
    people: DEMO_PEOPLE,
    courts: STATE_OPEN.courts.map((label, i) => ({ id: demoId(3001 + i), label, sort: i + 1 })),
    venueId: demoId(2001),
    events: built.map((x) => x.event),
    matches,
    live,
    videos: picked.map(([id, startSeconds], i) => ({ matchId: id, videoId: `DEMOVIDEO0${i + 1}`, startSeconds })),
    // most fees are in: every tenth entry still owes, every eighth other one was let off
    payments: built.flatMap((x) => x.event.entries).flatMap((e, i) => (i % 10 === 9 ? [] : [{ entryId: e.id, status: i % 8 === 7 ? ('waived' as const) : ('paid' as const) }])),
  };
}
