// The clash report over the SAVED schedule of a whole tournament (every event together), PURE. The rules are the scheduling engine's
// (findConflicts): a player or a pair partner in two matches at once, too little rest, a court booked twice, a match before the ones
// that feed it. Here the engine's findings become plain sentences with the real names, so this is for the admin only.
// - A match still to be played that has a time counts, also without a court. Finished, abandoned, cancelled and postponed matches do
//   not: nothing can be done about them any more, or their time no longer holds.
// - The length of a match is not stored, so every match is taken to last `durationMinutes`.
// - Bad data (a time that is not real, the same match twice) is left out. It never throws.
import { findConflicts, formatLocal, type Conflict, type Schedule, type ScheduledMatch } from '../../competition/scheduling';
import { DECIDED_OR_ABANDONED } from './draw';
import type { CompMatchRow, ConflictKind, ConflictReport, ScheduleConflictDto } from './types';

export interface ConflictInput {
  matches: readonly CompMatchRow[];
  /** Entry id -> player ids. */
  entryPlayers: ReadonlyMap<string, readonly string[]>;
  /** Player id -> name. */
  names: ReadonlyMap<string, string>;
  /** Court id -> its label. */
  courts: ReadonlyMap<string, string>;
  /** Match id -> the ids of the matches that feed it. */
  feeders: ReadonlyMap<string, readonly string[]>;
  label: (m: CompMatchRow) => string;
  durationMinutes: number;
  restMinutes: number;
}

export const CONFLICTS_UNREADABLE = 'The schedule could not be checked. Open a match and save its time again, then try once more.';

const KIND: Readonly<Partial<Record<Conflict['kind'], ConflictKind>>> = {
  'player-overlap': 'player_overlap',
  'rest-violation': 'short_rest',
  'court-double-booking': 'court_overlap',
  'dependency-order': 'order',
};
const MINUTE = 60_000;
const whole = (n: number, min: number, fallback: number): number => (Number.isFinite(n) ? Math.max(min, Math.round(n)) : fallback);
const minutes = (n: number): string => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

export function scheduleConflicts(input: ConflictInput): ConflictReport {
  const durationMinutes = whole(input.durationMinutes, 1, 30);
  const restMinutes = whole(input.restMinutes, 0, 0);
  const players = (entry: string | null): string[] => (entry === null ? [] : [...(input.entryPlayers.get(entry) ?? [])]);

  const rows = new Map<string, CompMatchRow>();
  const placed: ScheduledMatch[] = [];
  for (const m of input.matches) {
    const start = m.scheduledAt === null ? Number.NaN : Date.parse(m.scheduledAt);
    if (Number.isNaN(start) || rows.has(m.id) || m.confirmed || DECIDED_OR_ABANDONED.has(m.status) || m.status === 'cancelled' || m.status === 'postponed') continue;
    rows.set(m.id, m);
    placed.push({
      matchId: m.id,
      label: m.id,
      // without a court it can still clash for a player, never for a court
      court: m.courtId ?? `none ${m.id}`,
      start: new Date(start).toISOString(),
      end: new Date(start + durationMinutes * MINUTE).toISOString(),
      durationMinutes,
      sideA: players(m.sideA),
      sideB: players(m.sideB),
      dependsOn: [...(input.feeders.get(m.id) ?? [])],
    });
  }
  if (placed.length === 0) return { matches: 0, conflicts: [] };

  const byId = new Map(placed.map((p) => [p.matchId, p]));
  const desc = (id: string): string => {
    const m = rows.get(id) as CompMatchRow;
    const court = m.courtId === null ? 'no court' : (input.courts.get(m.courtId) ?? 'unknown court');
    return `${input.label(m)} (${court}, ${formatLocal((byId.get(id) as ScheduledMatch).start)})`;
  };
  const sentence = (c: Conflict): string => {
    const [first, second] = [...c.matchIds].sort((x, y) => Date.parse(byId.get(x)?.start ?? '') - Date.parse(byId.get(y)?.start ?? '')) as [string, string];
    const who = c.playerIds.map((p) => input.names.get(p) ?? 'Unknown player').join(' and ');
    const plays = c.playerIds.length === 1;
    if (c.kind === 'player-overlap') return `${who} ${plays ? 'has' : 'have'} two matches at the same time: ${desc(first)} and ${desc(second)}.`;
    if (c.kind === 'court-double-booking') return `Two matches are on the same court at the same time: ${desc(first)} and ${desc(second)}.`;
    if (c.kind === 'dependency-order') {
      const feeder = input.feeders.get(first)?.includes(second) ? second : first;
      return `${desc(feeder === first ? second : first)} starts before ${desc(feeder)} has ended, but its players come from that match.`;
    }
    if (c.kind === 'rest-violation') {
      const gap = (Date.parse(byId.get(second)?.start ?? '') - Date.parse(byId.get(first)?.end ?? '')) / MINUTE;
      return `${who === '' ? 'The winner' : who} ${who === '' || plays ? 'gets' : 'get'} only ${minutes(gap)} of rest between ${desc(first)} and ${desc(second)}. The rest you set is ${minutes(restMinutes)}.`;
    }
    return c.message;
  };

  try {
    const schedule: Schedule = {
      matches: placed,
      settings: { courts: [...new Set(placed.map((p) => p.court))], windows: [], timeZone: 'Asia/Kolkata', restMinutes, restAfterFeeders: true },
    };
    const conflicts: ScheduleConflictDto[] = findConflicts(schedule)
      // the playing hours are not stored, so nothing can be outside them
      .filter((c) => c.kind !== 'outside-window' && c.kind !== 'unknown-court')
      .map((c) => ({ kind: KIND[c.kind] ?? 'other', matchIds: [...c.matchIds], message: sentence(c) }));
    return { matches: placed.length, conflicts };
  } catch {
    return { matches: placed.length, conflicts: [{ kind: 'other', matchIds: [], message: CONFLICTS_UNREADABLE }] };
  }
}
