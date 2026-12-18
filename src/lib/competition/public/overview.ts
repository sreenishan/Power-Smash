// Tournament OVERVIEW for the public pages (tournament platform phase 1, earlier plan step 4). PURE: the caller passes "today".
//  - tournamentPhase: On now / Upcoming / Completed for the /competitions/ sections, from the organiser's status, the dates and
//    the matches. "today" is the India date of the page's snapshot, so a built page can only be as current as its snapshot.
//  - tournamentFigures: events, entries, matches played and still to play, courts in use.
//  - matchDays: a tournament's matches grouped by India day, then time, court and match number (the Matches page).
import { formatDate, isIsoDate, isZonedInstant, istDateOf } from '../../dates';
import { courtText } from '../../../components/competition/helpers';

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

export function tournamentFigures(events: ReadonlyArray<{ entries: readonly unknown[]; matches: readonly FigureMatch[] }>): TournamentFigures {
  const all = events.flatMap((e) => e.matches);
  const courts = new Set(all.map((m) => (m.court && m.court.trim() !== '' ? courtText(m.court) : '')).filter((c) => c !== ''));
  return {
    events: events.length,
    entries: events.reduce((n, e) => n + e.entries.length, 0),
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
