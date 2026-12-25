// The seven steps of running a tournament (D-172), worked out from what the admin already loads: no new server call, no new data.
// Pure, so the tests cover it. Players join an event in this system, so the events come before the players.
import type { CompetitionEventSummary, CompetitionTournamentDto } from '../../../lib/admin/competition/types';
import type { LiveMatchSummaryDto } from '../../../lib/admin/live-scoring/types';
import { compHash, eventTitle } from './logic';
import { scoringHash } from './tournament-links';

export type StepKey = 'created' | 'events' | 'players' | 'draws' | 'schedule' | 'scores' | 'published';

export interface TournamentStep {
  key: StepKey;
  label: string;
  /** What is done or still open, in plain words. */
  detail: string;
  done: boolean;
  /** Where the step is done; null when it needs no screen. */
  href: string | null;
  /** The button text when this is the next step. */
  action: string;
}

export interface ProgressFacts {
  /** The matches that can be scored now (both players known), of any tournament; null while they load. */
  playable?: readonly Pick<LiveMatchSummaryDto, 'tournamentId' | 'scheduledAt'>[] | null;
  /** Changes wait for "Update the website"; null when this role cannot know. */
  siteDirty?: boolean | null;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const drawn = (e: CompetitionEventSummary): boolean => e.drawStatus === 'published' || e.drawStatus === 'locked';

export function tournamentSteps(t: CompetitionTournamentDto, facts: ProgressFacts = {}): TournamentStep[] {
  const events = t.events;
  const noPlayers = events.filter((e) => e.confirmedEntries < 2 && !drawn(e));
  const noDraw = events.filter((e) => !drawn(e));
  const matches = events.reduce((n, e) => n + e.matchCount, 0);
  const results = events.reduce((n, e) => n + e.confirmedResults, 0);
  const players = events.reduce((n, e) => n + e.confirmedEntries, 0);
  const mine = (facts.playable ?? []).filter((m) => m.tournamentId === t.id);
  const untimed = mine.filter((m) => m.scheduledAt === null).length;
  const allPlayed = matches > 0 && results >= matches;
  const eventsDone = events.length > 0;
  const drawsDone = eventsDone && noDraw.length === 0;
  const scheduled = drawsDone && matches > 0 && (allPlayed || (facts.playable != null && untimed === 0));
  // a made draw cannot be published while its event is still being set up: send people to the event status, not to a button that says no
  const toOpen = noDraw[0]?.drawStatus === 'draft' && noDraw[0].status !== 'open' ? noDraw[0] : null;
  const eventAt = (e: CompetitionEventSummary | undefined, tab: 'entries' | 'draw') => (e ? compHash({ view: 'event', eventId: e.id, tab }) : null);
  return [
    { key: 'created', label: 'Tournament', detail: 'Created and approved', done: true, href: null, action: '' },
    { key: 'events', label: 'Events', detail: eventsDone ? plural(events.length, 'event', 'events') : 'No events yet', done: eventsDone, href: compHash({ view: 'newEvent', tournamentId: t.id }), action: 'Add an event' },
    {
      key: 'players',
      label: 'Players',
      detail: !eventsDone ? 'Add an event first' : noPlayers.length > 0 ? `${eventTitle(noPlayers[0]!)} needs players` : plural(players, 'confirmed entry', 'confirmed entries'),
      done: eventsDone && noPlayers.length === 0,
      href: eventAt(noPlayers[0] ?? events[0], 'entries'),
      action: 'Add players',
    },
    {
      key: 'draws',
      label: 'Draws',
      detail: !eventsDone ? 'After the players' : toOpen ? `Set ${eventTitle(toOpen)} to Open first` : drawsDone ? 'All published' : `${events.length - noDraw.length} of ${events.length} published`,
      done: drawsDone,
      href: toOpen ? compHash({ view: 'editEvent', eventId: toOpen.id }) : eventAt(noDraw[0] ?? events[0], 'draw'),
      action: toOpen ? 'Open the event' : noDraw[0]?.drawStatus === 'draft' ? 'Publish the draw' : 'Make the draws',
    },
    {
      key: 'schedule',
      label: 'Schedule',
      detail: matches === 0 ? 'After the draws' : scheduled ? 'Matches have times' : untimed > 0 ? `${plural(untimed, 'match has', 'matches have')} no time` : 'Plan the times and courts',
      done: scheduled,
      href: compHash({ view: 'tournament', tournamentId: t.id }),
      action: 'Plan the schedule',
    },
    { key: 'scores', label: 'Scores', detail: matches === 0 ? 'No matches yet' : `${results} of ${matches} confirmed`, done: allPlayed, href: t.slug ? scoringHash(t.slug) : null, action: 'Score the matches' },
    {
      key: 'published',
      label: 'Results online',
      detail: !allPlayed ? 'After the last result' : facts.siteDirty === false ? 'On the website' : facts.siteDirty ? 'Changes wait: update the website' : 'The owner updates the website',
      done: allPlayed && facts.siteDirty === false,
      href: null,
      action: '',
    },
  ];
}

/** The first step still open; null when the tournament is finished and online. */
export const nextStep = (steps: readonly TournamentStep[]): TournamentStep | null => steps.find((s) => !s.done) ?? null;

export type Phase = 'live' | 'upcoming' | 'finished' | 'undated';

/** Where a tournament stands on a date (YYYY-MM-DD, India). */
export function tournamentPhase(t: Pick<CompetitionTournamentDto, 'startDate' | 'endDate'>, today: string): Phase {
  if (!t.startDate) return 'undated';
  if (today < t.startDate) return 'upcoming';
  return today <= (t.endDate ?? t.startDate) ? 'live' : 'finished';
}

export const PHASE_LABEL: Record<Phase, string> = { live: 'On now', upcoming: 'Upcoming', finished: 'Finished', undated: 'Dates not set' };
const PHASE_ORDER: Record<Phase, number> = { live: 0, upcoming: 1, undated: 2, finished: 3 };

/** On now first, then the next to start, then without dates, then the latest finished. */
export function byPhase<T extends Pick<CompetitionTournamentDto, 'startDate' | 'endDate' | 'name'>>(list: readonly T[], today: string): T[] {
  return [...list].sort((a, b) => {
    const pa = tournamentPhase(a, today);
    const pb = tournamentPhase(b, today);
    if (pa !== pb) return PHASE_ORDER[pa] - PHASE_ORDER[pb];
    const d = (a.startDate ?? '').localeCompare(b.startDate ?? '');
    return (pa === 'finished' ? -d : d) || a.name.localeCompare(b.name);
  });
}

/** `competition.confirmResult` -> "Competition: confirm result", for the activity list. */
export function activityText(action: string): string {
  const [area = '', ...rest] = action.split('.');
  const words = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase().trim();
  const head = words(area);
  const tail = words(rest.join(' '));
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return tail ? `${cap(head)}: ${tail}` : cap(head);
}
