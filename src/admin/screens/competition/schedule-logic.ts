// Pure helpers for the courts, the planner, the clash report and the order of play. No React, no I/O, no clock:
// tests/admin-ui/tournament-schedule.test.ts runs them in Node.
import type { CompetitionEntryDto, CompetitionEventDetail, ConflictReport } from '../../../lib/admin/competition/types';
import { addDays, isIsoDate } from '../../../lib/dates';
import { COMP_LIMITS, compHash, eventTitle, parseInRange, publicEntryName, type PlayRow, type WindowDraft } from './logic';

// ----------------------------------------------------------------------------- the planner

/** Filled in for every playing day; the organizer changes them to the hall's hours. */
export const DEFAULT_HOURS = { start: '09:00', end: '18:00' } as const;
export const DEFAULT_DURATION = 30;
export const DEFAULT_REST = 20;

/** One time window for each day of the tournament (at most as many as one plan takes). No dates yet: one row with an empty date. */
export function tournamentWindows(startDate: string | null, endDate: string | null): WindowDraft[] {
  if (!startDate || !isIsoDate(startDate)) return [{ date: '', ...DEFAULT_HOURS }];
  const last = endDate && isIsoDate(endDate) && endDate > startDate ? endDate : startDate;
  const out: WindowDraft[] = [];
  for (let d = startDate; d <= last && out.length < COMP_LIMITS.playingDays.max; d = addDays(d, 1)) out.push({ date: d, ...DEFAULT_HOURS });
  return out;
}

/** The row "Add a day" adds: the day after the last one, with the same hours. */
export function nextWindow(ws: readonly WindowDraft[]): WindowDraft {
  const last = ws[ws.length - 1];
  if (!last) return { date: '', ...DEFAULT_HOURS };
  return { date: isIsoDate(last.date) ? addDays(last.date, 1) : '', start: last.start, end: last.end };
}

/** Match length and rest typed in a form: the numbers, or a sentence per bad box. */
export function minutesForm(duration: string, rest: string): { value: { durationMinutes: number; restMinutes: number } | null; errors: { duration?: string; rest?: string } } {
  const d = parseInRange(duration, COMP_LIMITS.durationMinutes);
  const r = parseInRange(rest, COMP_LIMITS.restMinutes);
  const errors: { duration?: string; rest?: string } = {};
  if (d === null || Number.isNaN(d)) errors.duration = `Type how long one match takes, in minutes (${COMP_LIMITS.durationMinutes.min} to ${COMP_LIMITS.durationMinutes.max}).`;
  if (r === null || Number.isNaN(r)) errors.rest = `Type the shortest rest between two matches of one player, in minutes (${COMP_LIMITS.restMinutes.min} to ${COMP_LIMITS.restMinutes.max}).`;
  return Object.keys(errors).length > 0 ? { value: null, errors } : { value: { durationMinutes: d as number, restMinutes: r as number }, errors };
}

// ----------------------------------------------------------------------------- courts

export const COURT_COUNT = { min: 1, max: 30 } as const;

const courtKey = (label: string): string => label.trim().replace(/\s+/g, ' ').toLowerCase();

/** "How many courts?" 6 -> the names of Court 1 to Court 6 that are not there yet. A bad number -> null. */
export function courtsToAdd(count: string, existing: readonly string[]): string[] | null {
  const n = parseInRange(count, COURT_COUNT);
  if (n === null || Number.isNaN(n)) return null;
  const have = new Set(existing.map(courtKey));
  return Array.from({ length: n }, (_, i) => `Court ${i + 1}`).filter((l) => !have.has(courtKey(l)));
}

/** What pressing the button will do, said before it is pressed. */
export function courtsPreview(count: string, existing: readonly string[]): string {
  if (count.trim() === '') return 'Adds Court 1, Court 2 and so on. Courts with those names already stay as they are.';
  const add = courtsToAdd(count, existing);
  if (add === null) return `Type a number from ${COURT_COUNT.min} to ${COURT_COUNT.max}.`;
  if (add.length === 0) return 'All of these courts are there already.';
  return `Adds ${add.join(', ')}. A court cannot be deleted later, only renamed.`;
}

// ----------------------------------------------------------------------------- clashes

const matches = (n: number): string => `${n} ${n === 1 ? 'match' : 'matches'}`;

/** The one-line answer above the list of clashes. */
export function clashSummary(r: ConflictReport): string {
  if (r.conflicts.length > 0) return `${r.conflicts.length} ${r.conflicts.length === 1 ? 'clash' : 'clashes'} found in ${matches(r.matches)}.`;
  if (r.matches === 0) return 'No match has a time yet, so there is nothing to check.';
  return `No clashes found in ${matches(r.matches)}.`;
}

/** Match id -> every clash it is part of. */
export function clashMarks(r: ConflictReport): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const c of r.conflicts) {
    for (const id of new Set(c.matchIds)) out.set(id, [...(out.get(id) ?? []), c.message]);
  }
  return out;
}

/** The rows marked from the server's report (real match length and rest), instead of the rough "starts within 30 minutes" rule. */
export function markRows(rows: readonly PlayRow[], report: ConflictReport): PlayRow[] {
  const marks = clashMarks(report);
  return rows.map((r) => ({ ...r, clash: marks.get(r.id)?.join(' ') ?? null }));
}

export interface MatchLink {
  text: string;
  href: string;
}

/** Match id -> its name and the page where its time and court are changed. */
export function matchLinks(details: readonly CompetitionEventDetail[]): Map<string, MatchLink> {
  return new Map(
    details.flatMap((d) => d.matches.map((m) => [m.id, { text: `${eventTitle(d.event)}, match ${m.matchNumber}`, href: compHash({ view: 'event', eventId: d.event.id, tab: 'matches' }) }] as const)),
  );
}

// ----------------------------------------------------------------------------- the order of play as the website shows it

/**
 * The rows with the names the website shows (D-012, D-109): "Protected player" for anyone who is not a confirmed adult and for everyone
 * in a junior event. An entry that cannot be found is protected too (fail closed). A result that is not confirmed yet shows no score and
 * no ending, as on the website.
 */
export function publicRows(rows: readonly PlayRow[], details: readonly CompetitionEventDetail[]): PlayRow[] {
  const entries = new Map<string, CompetitionEntryDto>(details.flatMap((d) => d.entries.map((e) => [e.id, e] as const)));
  const sides = new Map(details.flatMap((d) => d.matches.map((m) => [m.id, m] as const)));
  const name = (id: string | null | undefined): string => {
    if (!id) return 'To be decided';
    const e = entries.get(id);
    return e ? publicEntryName(e) : 'Protected player';
  };
  return rows.map((r) => {
    const m = sides.get(r.id);
    const waiting = r.state === 'done' && !r.confirmed && m?.status !== 'cancelled';
    return { ...r, a: name(m?.sideA), b: name(m?.sideB), score: r.confirmed ? r.score : '', status: waiting ? 'Played' : r.status };
  });
}
