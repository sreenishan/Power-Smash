// The seven steps of a tournament, its phase and the dashboard's small helpers (D-172). Made-up data only.
import { describe, expect, it } from 'vitest';
import type { CompetitionEventSummary, CompetitionTournamentDto } from '../../src/lib/admin/competition/types';
import type { LiveMatchSummaryDto } from '../../src/lib/admin/live-scoring/types';
import { menuFor } from '../../src/admin/AdminApp';
import { NAV_GROUPS, ROUTES_ADMIN } from '../../src/admin/messages';
import { nextFixtures } from '../../src/admin/screens/Dashboard';
import { activityText, byPhase, nextStep, tournamentPhase, tournamentSteps } from '../../src/admin/screens/competition/progress';

const event = (over: Partial<CompetitionEventSummary> = {}): CompetitionEventSummary => ({
  id: 'e-1', tournamentId: 't-1', category: 'MS', ageGroup: null, isJunior: false, format: 'knockout', status: 'open', capacity: 16,
  activeEntries: 4, confirmedEntries: 4, drawStatus: 'published', matchCount: 3, confirmedResults: 0, ...over,
});
const tour = (events: CompetitionEventSummary[], over: Partial<CompetitionTournamentDto> = {}): CompetitionTournamentDto => ({
  id: 't-1', name: 'Demo Open', slug: 'demo-open', level: null, startDate: '2026-12-20', endDate: '2026-12-22', events, ...over,
});
const next = (t: CompetitionTournamentDto, facts = {}) => nextStep(tournamentSteps(t, facts))?.key ?? null;
const playable = (scheduledAt: string | null, tournamentId = 't-1') => ({ tournamentId, scheduledAt });

describe('the next step of a tournament', () => {
  it('goes through the seven steps in order', () => {
    expect(next(tour([]))).toBe('events');
    expect(next(tour([event({ confirmedEntries: 1, drawStatus: null, matchCount: 0 })]))).toBe('players');
    expect(next(tour([event({ drawStatus: null, matchCount: 0 })]))).toBe('draws');
    expect(next(tour([event({ drawStatus: 'draft', matchCount: 0 })]))).toBe('draws');
    expect(next(tour([event()]), { playable: [playable(null)] })).toBe('schedule');
    expect(next(tour([event()]), { playable: [playable('2026-12-20T04:00:00Z')] })).toBe('scores');
    expect(next(tour([event({ confirmedResults: 3 })]), { playable: [], siteDirty: true })).toBe('published');
    expect(next(tour([event({ confirmedResults: 3 })]), { playable: [], siteDirty: false })).toBeNull();
  });
  it('sends to the event that still needs work, not to the first one', () => {
    const steps = tournamentSteps(tour([event(), event({ id: 'e-2', category: 'WS', drawStatus: null, matchCount: 0 })]));
    expect(steps.find((s) => s.key === 'draws')).toMatchObject({ done: false, href: '#/competitions/event/e-2/draw', detail: '1 of 2 published' });
  });
  it('a made draw of an event still being set up: open the event first, then publish', () => {
    const made = (status: 'draft' | 'open') => nextStep(tournamentSteps(tour([event({ status, drawStatus: 'draft', matchCount: 0 })])));
    expect(made('draft')).toMatchObject({ key: 'draws', href: '#/competitions/edit/e-1', action: 'Open the event', detail: "Set Men's singles to Open first" });
    expect(made('open')).toMatchObject({ href: '#/competitions/event/e-1/draw', action: 'Publish the draw' });
  });
  it('never claims what it does not know: no match list yet, another tournament, an unknown website state', () => {
    expect(next(tour([event()]))).toBe('schedule');
    expect(next(tour([event()]), { playable: [playable(null, 't-9')] })).toBe('scores');
    expect(tournamentSteps(tour([event({ confirmedResults: 3 })]), { playable: [] }).at(-1)).toMatchObject({ done: false, detail: 'The owner updates the website' });
  });
});

describe('phase and order', () => {
  it('counts the first and the last day as on now', () => {
    for (const d of ['2026-12-20', '2026-12-22']) expect(tournamentPhase(tour([]), d)).toBe('live');
    expect(tournamentPhase(tour([]), '2026-12-19')).toBe('upcoming');
    expect(tournamentPhase(tour([]), '2026-12-23')).toBe('finished');
    expect(tournamentPhase(tour([], { endDate: null }), '2026-12-21')).toBe('finished');
    expect(tournamentPhase(tour([], { startDate: null }), '2026-12-21')).toBe('undated');
  });
  it('lists on now, then the next to start, then undated, then the latest finished', () => {
    const t = (name: string, startDate: string | null) => tour([], { name, startDate, endDate: startDate });
    const list = [t('old', '2026-01-01'), t('later', '2027-02-01'), t('none', null), t('recent', '2026-12-01'), t('now', '2026-12-21'), t('soon', '2026-12-30')];
    expect(byPhase(list, '2026-12-21').map((x) => x.name)).toEqual(['now', 'soon', 'later', 'none', 'recent', 'old']);
  });
});

describe('dashboard helpers', () => {
  it('puts live matches first, then by time, then without a time, and leaves out finished ones', () => {
    const m = (matchId: string, status: LiveMatchSummaryDto['status'], scheduledAt: string | null) => ({ matchId, status, scheduledAt, label: matchId }) as LiveMatchSummaryDto;
    const list = [m('none', 'ready', null), m('b', 'scheduled', '2026-12-21T06:00:00Z'), m('done', 'completed', '2026-12-21T01:00:00Z'), m('a', 'ready', '2026-12-21T05:00:00Z'), m('live', 'live', '2026-12-21T07:00:00Z')];
    expect(nextFixtures(list).map((x) => x.matchId)).toEqual(['live', 'a', 'b', 'none']);
    expect(nextFixtures(list, 2)).toHaveLength(2);
  });
  it('writes the activity in words', () => {
    expect(activityText('competition.confirmResult')).toBe('Competition: confirm result');
    expect(activityText('tournament.set_poster')).toBe('Tournament: set poster');
    expect(activityText('undo')).toBe('Undo');
  });
});

describe('the side menu', () => {
  it('lists every area exactly once for the owner', () => {
    const all = NAV_GROUPS.flatMap((g) => g.routes);
    expect([...all].sort()).toEqual(ROUTES_ADMIN.filter((r) => r !== 'more').sort());
    expect(menuFor('owner').flatMap((g) => g.routes)).toEqual(all);
  });
  it('shows organizers and scorers only their areas', () => {
    for (const role of ['organizer', 'scorer'] as const) expect(menuFor(role).flatMap((g) => g.routes).sort()).toEqual(['competitions', 'scoring']);
  });
});
