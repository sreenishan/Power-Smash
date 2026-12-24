// "Up next" on every court of one tournament (D-159): the next scheduled matches as the Live courts page shows them. PURE: no clock,
// no I/O. Two sources give the same shape:
//   - the endpoint /api/live-scores/tournament/<id> (upNextFromRows): rows of api.public_competition_events and
//     api.public_competition_matches, checked field by field; a row that does not fit, or whose event was not read, is left out;
//   - the page itself (upNextFromItems): the matches of the page model, printed at build time, so the page says something useful
//     without JavaScript and before the first answer.
// Names only through publicSide() (a junior event, a protected flag that is not exactly false or a missing name = "Protected player";
// a pair with one protected player is masked as a whole). A side not known yet reads "To be decided".
import { courtText, isZonedInstant, istDateOf, sideName, formatTimeIst, type PlayerRef } from '../../components/competition/helpers';
import { publicSide } from '../competition/public/protect';
import { formatMatchSlotIst } from '../dates';
import { eventTitleText, roundText } from './public';
import { isUuid } from './rules';

export interface UpNextJson {
  /** The match id: a match that goes live leaves this list. */
  id: string;
  /** "Court 2", or "Court to be confirmed". */
  court: string;
  /** "10:30 am IST" for a match of today, "Sat, 7 Nov, 10:30 am" otherwise. */
  when: string;
  /** The match is planned for today (India date); the page asks more often on a playing day. */
  today: boolean;
  /** "Men's singles · Quarter-final". */
  title: string;
  sideA: string;
  sideB: string;
}

/** Shown under each court. */
export const UP_NEXT_PER_COURT = 3;

/** Matches still to be played (the public statuses). */
export const NEXT_STATUSES: readonly string[] = ['scheduled', 'ready'];

/** Read from the two public views (their column lists are pinned in ../competition/db.ts; a test checks these are part of them). */
export const NEXT_EVENT_COLUMNS = ['id', 'category', 'age_group', 'is_junior'] as const;
export const NEXT_MATCH_COLUMNS = [
  'id', 'event_id', 'round_code', 'match_number', 'group_label', 'scheduled_at', 'court_label', 'status',
  'side_a_entry', 'side_a_player1_name', 'side_a_player2_name', 'side_a_protected',
  'side_b_entry', 'side_b_player1_name', 'side_b_player2_name', 'side_b_protected',
] as const;

/** Courts in their natural order ("Court 2" before "Court 10"); "Court to be confirmed" last. */
export function compareCourts(a: string, b: string): number {
  const tbc = courtText(null);
  if ((a === tbc) !== (b === tbc)) return a === tbc ? 1 : -1;
  return a.localeCompare(b, 'en-IN', { numeric: true });
}

interface Candidate {
  json: UpNextJson;
  at: number;
  matchNumber: number;
}

/** The first few of every court, court by court, each court in time order. */
function firstPerCourt(list: Candidate[]): UpNextJson[] {
  const taken = new Map<string, number>();
  return list
    .sort((x, y) => x.at - y.at || x.matchNumber - y.matchNumber)
    .map((c) => c.json)
    .filter((j) => {
      const n = (taken.get(j.court) ?? 0) + 1;
      taken.set(j.court, n);
      return n <= UP_NEXT_PER_COURT;
    })
    .sort((x, y) => compareCourts(x.court, y.court));
}

/** A match with no readable time, or planned before `fromDay`, is not "next". */
function candidate(m: { id: string; matchNumber: number; startsAt: unknown; court: string | null; title: string; sideA: string; sideB: string }, fromDay: string, today: string | null): Candidate | null {
  if (!isZonedInstant(m.startsAt)) return null;
  const day = istDateOf(m.startsAt);
  if (day === null || day < fromDay) return null;
  const when = day === today ? (formatTimeIst(m.startsAt) ?? '') : formatMatchSlotIst(m.startsAt).replace(/\u202f/g, ' ');
  return {
    json: { id: m.id, court: courtText(m.court), when, today: day === today, title: m.title, sideA: m.sideA, sideB: m.sideB },
    at: Date.parse(m.startsAt),
    matchNumber: m.matchNumber,
  };
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.length <= 200 ? v : null);

/** From the two views' rows. `today` is the India date of the request. */
export function upNextFromRows(eventRows: readonly unknown[], matchRows: readonly unknown[], today: string): UpNextJson[] {
  const events = new Map<string, { category: string; ageGroup: string | null; isJunior: boolean }>();
  for (const raw of eventRows) {
    const e = (raw ?? {}) as Record<string, unknown>;
    if (!isUuid(e.id) || typeof e.category !== 'string' || !(e.age_group === null || typeof e.age_group === 'string')) continue;
    // only an exact false clears the junior rule (fail closed)
    events.set(e.id, { category: e.category, ageGroup: e.age_group, isJunior: e.is_junior !== false });
  }
  const out: Candidate[] = [];
  for (const raw of matchRows) {
    const m = (raw ?? {}) as Record<string, unknown>;
    const event = events.get(String(m.event_id));
    if (!event || !isUuid(m.id) || typeof m.round_code !== 'string' || !NEXT_STATUSES.includes(String(m.status))) continue;
    const side = (s: 'a' | 'b'): string => {
      if (m[`side_${s}_entry`] === null || m[`side_${s}_entry`] === undefined) return sideName([]);
      const flag = m[`side_${s}_protected`];
      return sideName(publicSide({ player1_name: text(m[`side_${s}_player1_name`]), player2_name: text(m[`side_${s}_player2_name`]), is_protected: typeof flag === 'boolean' ? flag : null }, event));
    };
    const c = candidate(
      {
        id: m.id,
        matchNumber: typeof m.match_number === 'number' ? m.match_number : 0,
        startsAt: m.scheduled_at,
        court: text(m.court_label),
        title: `${eventTitleText(event.category, event.ageGroup)} · ${roundText(m.round_code, text(m.group_label))}`,
        sideA: side('a'),
        sideB: side('b'),
      },
      today,
      today,
    );
    if (c) out.push(c);
  }
  return firstPerCourt(out);
}

/** What upNextFromItems needs of a match of the page model (TournamentMatchItem fits; its sides already went through publicSide). */
export interface NextItem {
  id: string;
  matchNumber: number;
  eventTitle: string;
  round: string;
  group: string | null;
  startsAt: string | null;
  court: string | null;
  a: readonly PlayerRef[];
  b: readonly PlayerRef[];
  status: string;
}

/** From the page model, for the built page: always with the day, because the page may be read on a later one. */
export function upNextFromItems(items: readonly NextItem[], snapshotDay: string): UpNextJson[] {
  const out: Candidate[] = [];
  for (const m of items) {
    if (!NEXT_STATUSES.includes(m.status)) continue;
    const title = `${m.eventTitle} · ${roundText(m.round, m.group)}`;
    const c = candidate({ id: m.id, matchNumber: m.matchNumber, startsAt: m.startsAt, court: m.court, title, sideA: sideName(m.a), sideB: sideName(m.b) }, snapshotDay, null);
    if (c) out.push(c);
  }
  return firstPerCourt(out);
}
