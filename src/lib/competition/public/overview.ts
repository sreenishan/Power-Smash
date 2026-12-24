// Tournament OVERVIEW for the public pages (tournament platform phase 1, earlier plan step 4). PURE: the caller passes "today".
//  - tournamentPhase: On now / Upcoming / Completed for the /competitions/ sections, from the organiser's status, the dates and
//    the matches. "today" is the India date of the page's snapshot, so a built page can only be as current as its snapshot.
//  - tournamentFigures: events, entries, matches played and still to play, courts in use.
//  - matchDays: a tournament's matches grouped by India day, then time, court and match number (the Matches page).
import { formatDate, isIsoDate, isZonedInstant, istDateOf } from '../../dates';
import { registrationDeadlinePassed } from '../../contracts/tournament-rules';
import { courtText, type BadgeTone } from '../../../components/competition/helpers';

export type TournamentPhase = 'on_now' | 'upcoming' | 'completed';

export const PHASE_ORDER: readonly TournamentPhase[] = ['on_now', 'upcoming', 'completed'];

export const PHASE_TITLE: Readonly<Record<TournamentPhase, string>> = {
  on_now: 'On now',
  upcoming: 'Upcoming',
  completed: 'Completed',
};

interface PhaseInput {
  status: string | null;
  startDate: string | null;
  endDate: string | null;
  /** Statuses of every match of the tournament (public statuses). */
  matchStatuses: readonly string[];
}

const FINISHED: readonly string[] = ['completed', 'walkover', 'retired', 'abandoned', 'cancelled', 'awaiting_result'];

export function tournamentPhase(t: PhaseInput, todayIso: string | null): TournamentPhase {
  if (t.status === 'completed' || t.status === 'cancelled') return 'completed';
  if (t.status === 'postponed') return 'upcoming';
  if (t.matchStatuses.some((s) => s === 'live' || s === 'paused')) return 'on_now';
  const start = isIsoDate(t.startDate) ? t.startDate : null;
  const end = isIsoDate(t.endDate) ? t.endDate : start;
  if (start && end && todayIso) {
    if (todayIso < start) return 'upcoming';
    if (todayIso > end) return 'completed';
    return 'on_now';
  }
  // no dates: judge by the matches
  if (t.matchStatuses.length === 0) return 'upcoming';
  const done = t.matchStatuses.filter((s) => FINISHED.includes(s)).length;
  if (done === t.matchStatuses.length) return 'completed';
  return done > 0 ? 'on_now' : 'upcoming';
}

const LEVEL_WORDS: Readonly<Record<string, string>> = {
  district: 'District', state: 'State', zonal: 'Zonal', national: 'National', open: 'Open', corporate: 'Corporate', veterans: 'Veterans', school_college: 'School or college', other: 'Other',
};

/** The owner's level code (D-102) in words; null for none or an unknown code. */
export function levelText(code: string | null | undefined): string | null {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(LEVEL_WORDS, code) ? LEVEL_WORDS[code]! : null;
}

/**
 * D-159: may a page still offer "Register"? Only before the first day, not after the last day to register (inclusive), and never for a
 * cancelled, postponed or completed tournament.
 */
export function registrationOpen(t: { status: string | null; startDate: string | null; registrationDeadline?: string | null }, todayIso: string | null): boolean {
  if (t.status === 'cancelled' || t.status === 'postponed' || t.status === 'completed' || !todayIso) return false;
  if (isIsoDate(t.startDate) && todayIso >= t.startDate) return false;
  return !registrationDeadlinePassed(t.registrationDeadline, todayIso);
}

/**
 * The one word on a tournament's badge: Cancelled and Postponed come from the organiser and always win; else where it stands. "On now",
 * never "Live": the page is a snapshot.
 */
export function phaseBadge(t: { status: string | null; phase: TournamentPhase }): { text: string; tone: BadgeTone } {
  if (t.status === 'cancelled') return { text: 'Cancelled', tone: 'ink' };
  if (t.status === 'postponed') return { text: 'Postponed', tone: 'ink' };
  return { text: PHASE_TITLE[t.phase], tone: t.phase === 'upcoming' ? 'neutral' : 'court' };
}

/** "6 entries in the draw", "11 entries so far", or null when the number is not known. */
export function entryCountText(e: { drawPublished: boolean; entryCount: number | null }): string | null {
  if (e.entryCount === null || (!e.drawPublished && e.entryCount === 0)) return null;
  return `${e.entryCount} ${e.entryCount === 1 ? 'entry' : 'entries'} ${e.drawPublished ? 'in the draw' : 'so far'}`;
}

/**
 * The entries of a whole tournament for its ticket: "24 entries" when every event's number is known, "18 entries in the published draws"
 * when only the draws say it, or null. Never a total that quietly leaves an event out.
 */
export function tournamentEntryText(events: ReadonlyArray<{ drawPublished?: boolean; entryCount?: number | null }>): string | null {
  const words = (n: number): string => `${n} ${n === 1 ? 'entry' : 'entries'}`;
  const known = events.filter((e) => typeof e.entryCount === 'number');
  const sum = (list: typeof known): number => list.reduce((n, e) => n + (e.entryCount as number), 0);
  if (known.length === 0 || sum(known) === 0) return null;
  if (known.length === events.length) return words(sum(known));
  const drawn = sum(known.filter((e) => e.drawPublished));
  return drawn > 0 ? `${words(drawn)} in the published draws` : null;
}

interface ProgressEvent {
  drawPublished: boolean;
  podium: unknown;
  groups: ReadonlyArray<{ complete: boolean }>;
  bracket: unknown;
  matches: ReadonlyArray<{ status: string; confirmed: boolean }>;
}

/** Where an event stands, in words for its card on the Draws tab. Never "live": the page is a snapshot. */
export function eventProgress(e: ProgressEvent): string {
  if (!e.drawPublished) return 'Draw not published yet';
  const played = e.matches.filter((m) => m.confirmed).length;
  const wanted = e.matches.filter((m) => m.confirmed || m.status !== 'cancelled').length;
  if (e.podium || (wanted > 0 && played === wanted && (e.bracket !== null || (e.groups.length > 0 && e.groups.every((g) => g.complete))))) return 'Finished';
  if (played === 0) return 'Draw published';
  return `${played} of ${wanted} matches played`;
}

export interface TournamentFigures {
  events: number;
  entries: number;
  played: number;
  toPlay: number;
  courts: number;
}

interface FigureMatch {
  status: string;
  confirmed: boolean;
  court: string | null;
}

export function tournamentFigures(events: ReadonlyArray<{ entries: readonly unknown[]; entryCount?: number | null; matches: readonly FigureMatch[] }>): TournamentFigures {
  const all = events.flatMap((e) => e.matches);
  const courts = new Set(all.map((m) => (m.court && m.court.trim() !== '' ? courtText(m.court) : '')).filter((c) => c !== ''));
  return {
    events: events.length,
    entries: events.reduce((n, e) => n + (e.entryCount ?? e.entries.length), 0),
    played: all.filter((m) => m.confirmed).length,
    toPlay: all.filter((m) => !m.confirmed && !FINISHED.includes(m.status)).length,
    courts: courts.size,
  };
}

export interface MatchDay<T> {
  /** India calendar date, or null for matches with no date yet (listed last). */
  dateIso: string | null;
  title: string;
  items: T[];
}

/** Matches grouped by India day; within a day by time (untimed last), then court, then event and match number. */
export function matchDays<T extends { startsAt: string | null; court: string | null; matchNumber: number; eventCode: string }>(items: readonly T[]): MatchDay<T>[] {
  const decorated = items.map((it) => {
    const zoned = isZonedInstant(it.startsAt);
    return { it, ms: zoned ? new Date(it.startsAt as string).getTime() : null, day: zoned ? istDateOf(it.startsAt) : null };
  });
  decorated.sort((x, y) => {
    if (x.day !== y.day) {
      if (x.day === null) return 1;
      if (y.day === null) return -1;
      return x.day < y.day ? -1 : 1;
    }
    if (x.ms !== y.ms) {
      if (x.ms === null) return 1;
      if (y.ms === null) return -1;
      return x.ms - y.ms;
    }
    const c = courtText(x.it.court).localeCompare(courtText(y.it.court), 'en-IN', { numeric: true });
    if (c !== 0) return c;
    return x.it.eventCode.localeCompare(y.it.eventCode) || x.it.matchNumber - y.it.matchNumber;
  });
  const out: MatchDay<T>[] = [];
  for (const d of decorated) {
    const last = out[out.length - 1];
    if (last && last.dateIso === d.day) last.items.push(d.it);
    else out.push({ dateIso: d.day, title: d.day ? formatDate(d.day) : 'Date to be confirmed', items: [d.it] });
  }
  return out;
}

/** D-166: the matches of one day court by court (Court 1, 2, ...; no court yet last), each court in the given (time) order. */
export function courtGroups<T extends { court: string | null }>(items: readonly T[]): { title: string; items: T[] }[] {
  const known = (c: string | null): boolean => typeof c === 'string' && c.trim() !== '';
  const by = new Map<string, { title: string; set: boolean; items: T[] }>();
  for (const it of items) {
    const title = courtText(it.court);
    const group = by.get(title) ?? { title, set: known(it.court), items: [] };
    group.items.push(it);
    by.set(title, group);
  }
  return [...by.values()]
    .sort((x, y) => Number(y.set) - Number(x.set) || x.title.localeCompare(y.title, 'en-IN', { numeric: true }))
    .map(({ title, items: list }) => ({ title, items: list }));
}

export interface Milestone {
  key: 'deadline' | 'start' | 'end';
  label: string;
  dateIso: string;
  /** The latest one reached as of the page's snapshot. */
  current: boolean;
}

/** D-166: the dates of a tournament in order. Nothing is marked as reached for a cancelled or postponed one. */
export function milestones(t: { startDate: string | null; endDate: string | null; status: string | null; registrationDeadline?: string | null }, todayIso: string | null): Milestone[] {
  const start = isIsoDate(t.startDate) ? t.startDate : null;
  const end = isIsoDate(t.endDate) && start && t.endDate >= start ? t.endDate : null;
  const list: Omit<Milestone, 'current'>[] = [
    ...(isIsoDate(t.registrationDeadline) ? [{ key: 'deadline' as const, label: 'Last day to register', dateIso: t.registrationDeadline }] : []),
    ...(start ? [{ key: 'start' as const, label: end === start || !end ? 'Tournament day' : 'Start of tournament', dateIso: start }] : []),
    ...(end && end !== start ? [{ key: 'end' as const, label: 'End of tournament', dateIso: end }] : []),
  ];
  const off = t.status === 'cancelled' || t.status === 'postponed' || !todayIso;
  const reached = off ? -1 : list.reduce((n, m, i) => (m.dateIso <= todayIso ? i : n), -1);
  return list.map((m, i) => ({ ...m, current: i === reached }));
}

/** D-166: other tournaments by year, newest year first; within a year the latest first. One without a first day is left out. */
export function tournamentsByYear<T extends { slug: string; name: string; startDate: string | null }>(all: readonly T[], exceptSlug: string): { year: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const t of all.filter((x) => x.slug !== exceptSlug && isIsoDate(x.startDate)).sort((x, y) => y.startDate!.localeCompare(x.startDate!) || x.name.localeCompare(y.name, 'en-IN'))) {
    const year = t.startDate!.slice(0, 4);
    by.set(year, [...(by.get(year) ?? []), t]);
  }
  return [...by.entries()].map(([year, items]) => ({ year, items }));
}
