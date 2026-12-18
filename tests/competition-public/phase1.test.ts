// Tournament platform phase 1 on the fictional seed: standings, winners, match numbers, overview, phase and the Matches page model.
import { describe, expect, it } from 'vitest';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { matchDays, tournamentFigures, tournamentPhase } from '../../src/lib/competition/public/overview';
import { knockoutPodium, roundRobinPodium } from '../../src/lib/competition/public/podium';
import { sideName, type BracketRoundView } from '../../src/components/competition/helpers';

const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
const tournament = (slug: string) => site.tournaments.find((t) => t.slug === slug)!;
const event = (slug: string, code: string) => tournament(slug).events.find((e) => e.code === code)!;

describe('group standings on the seed', () => {
  it('XD round robin: one win on top, the rest ordered by game and point difference, not final yet', () => {
    const g = event('sample-city-open-2026', 'xd-open').groups[0]!;
    expect(g.standings.map((r) => `${r.position} ${r.entryId} ${r.played}/${r.won}/${r.lost}`)).toEqual(['1 en-xd-2 1/1/0', '2 en-xd-3 0/0/0', '3 en-xd-1 1/0/1']);
    expect(g.complete).toBe(false);
    // the pair with a protected partner stays masked in its standings row
    expect(sideName(g.standings[1]!.players)).toBe('Protected player / Protected player');
    expect(JSON.stringify(g.standings)).not.toContain('Mock Prakash D');
  });

  it('WD groups: a retirement counts the finished games only', () => {
    const groupB = event('demo-corporate-shuttle-league-2026', 'wd').groups.find((x) => x.label === 'Group B')!;
    const top = groupB.standings[0]!;
    expect([top.entryId, top.won, top.gamesWon, top.gamesLost, top.pointsWon, top.pointsLost]).toEqual(['en-wd-3', 1, 1, 0, 27, 13]);
    expect(groupB.complete).toBe(true);
  });
});

describe('winners', () => {
  it('groups then knockout: the final decides winner and runner-up', () => {
    const p = event('demo-corporate-shuttle-league-2026', 'wd').podium!;
    expect(sideName(p.winner)).toBe('Sample Meena J / Mock Latha V');
    expect(sideName(p.runnerUp)).toBe('Demo Kavya P / Sample Divya L');
    expect(p.semiFinalists).toEqual([]);
  });

  it('no podium before the final, and never for a junior event (even with a decided final)', () => {
    expect(event('sample-city-open-2026', 'ms').podium).toBeNull();
    expect(event('sample-city-open-2026', 'bs-u15').podium).toBeNull();
    expect(event('trial-college-games-2026', 'ms').podium).toBeNull();
    expect(event('sample-city-open-2026', 'xd-open').podium).toBeNull();
  });

  it('knockout: semi-final losers are joint third; a decided third-place match names the third instead', () => {
    const p = (name: string) => ({ kind: 'entry' as const, players: [{ name, protected: false }] });
    const rounds: BracketRoundView[] = [
      { code: 'SF', matches: [{ id: 's1', a: p('A1'), b: p('B1'), winner: 'A', status: 'completed' }, { id: 's2', a: p('A2'), b: p('B2'), winner: 'B', status: 'completed' }] },
      { code: 'F', matches: [{ id: 'f', a: p('A1'), b: p('B2'), winner: 'B', status: 'completed' }] },
    ];
    const plain = knockoutPodium(rounds)!;
    expect([sideName(plain.winner), sideName(plain.runnerUp), plain.semiFinalists.map(sideName)]).toEqual(['B2', 'A1', ['B1', 'A2']]);
    const withThird = knockoutPodium([...rounds, { code: '3P', matches: [{ id: 't', a: p('B1'), b: p('A2'), winner: 'B', status: 'completed' }] }])!;
    expect([sideName(withThird.third), withThird.semiFinalists]).toEqual(['A2', []]);
    // an undecided or abandoned final gives no podium
    expect(knockoutPodium([{ code: 'F', matches: [{ id: 'f', a: p('x'), b: p('y'), status: 'abandoned', winner: 'A' }] }])).toBeNull();
    expect(knockoutPodium(null)).toBeNull();
  });

  it('round robin: only a complete group with a clear first place', () => {
    const players = (id: string) => [{ name: id, protected: false }];
    const row = (entryId: string, position: number, tied = false) => ({ entryId, position, tied, played: 2, won: 0, lost: 0, gamesWon: 0, gamesLost: 0, pointsWon: 0, pointsLost: 0 });
    expect(roundRobinPodium({ complete: false, rows: [row('a', 1), row('b', 2), row('c', 3)] }, players)).toBeNull();
    expect(roundRobinPodium({ complete: true, rows: [row('a', 1, true), row('b', 1, true), row('c', 3)] }, players)).toBeNull();
    const p = roundRobinPodium({ complete: true, rows: [row('a', 1), row('b', 2, true), row('c', 2, true)] }, players)!;
    expect([sideName(p.winner), p.runnerUp, p.third]).toEqual(['a', null, null]);
  });
});

describe('match numbers', () => {
  it('the order of play and the results carry the organiser match number', () => {
    const ms = event('sample-city-open-2026', 'ms');
    expect(ms.schedule.map((s) => s.matchNumber)).toEqual([6, 7]);
    expect(ms.results.map((r) => r.matchNumber)).toEqual([2, 3, 5]);
  });
});

describe('tournament overview', () => {
  it('figures count events, entries, matches played and to play, and courts in use', () => {
    expect(tournament('sample-city-open-2026').figures).toEqual({ events: 3, entries: 13, played: 5, toPlay: 4, courts: 6 });
  });

  it('phase: a match in progress means on now; the organiser status completed means completed', () => {
    expect(tournament('sample-city-open-2026').phase).toBe('on_now');
    expect(tournament('demo-corporate-shuttle-league-2026').phase).toBe('completed');
  });

  it('phase from the dates and the matches', () => {
    const base = { status: 'scheduled', startDate: '2026-11-07', endDate: '2026-11-08', matchStatuses: [] as string[] };
    expect(tournamentPhase(base, '2026-11-06')).toBe('upcoming');
    expect(tournamentPhase(base, '2026-11-07')).toBe('on_now');
    expect(tournamentPhase(base, '2026-11-09')).toBe('completed');
    expect(tournamentPhase({ ...base, endDate: null }, '2026-11-08')).toBe('completed');
    expect(tournamentPhase({ ...base, status: 'postponed' }, '2026-11-07')).toBe('upcoming');
    expect(tournamentPhase({ ...base, status: 'cancelled' }, '2026-11-01')).toBe('completed');
    const undated = { status: null, startDate: null, endDate: null };
    expect(tournamentPhase({ ...undated, matchStatuses: [] }, '2026-11-01')).toBe('upcoming');
    expect(tournamentPhase({ ...undated, matchStatuses: ['completed', 'scheduled'] }, '2026-11-01')).toBe('on_now');
    expect(tournamentPhase({ ...undated, matchStatuses: ['completed', 'walkover'] }, '2026-11-01')).toBe('completed');
  });

  it('figures of an empty tournament are zero', () => {
    expect(tournamentFigures([])).toEqual({ events: 0, entries: 0, played: 0, toPlay: 0, courts: 0 });
  });
});

describe('the Matches page model', () => {
  it('every match of every event, with its event, and an address under the tournament', () => {
    const t = tournament('sample-city-open-2026');
    expect(t.matchesPath).toBe('/competitions/sample-city-open-2026/matches/');
    expect(t.matches).toHaveLength(10);
    const f = t.matches.find((m) => m.id === 'cm-ms-f')!;
    expect([f.eventCode, f.eventTitle, f.round, f.matchNumber, f.confirmed, sideName(f.b)]).toEqual(['ms', "Men's singles", 'F', 7, false, 'To be decided']);
    const qf = t.matches.find((m) => m.id === 'cm-ms-qf2')!;
    expect([qf.confirmed, qf.winner, qf.games.length]).toEqual([true, 'B', 3]);
    // an unconfirmed result shows no winner and no games
    const sf2 = t.matches.find((m) => m.id === 'cm-ms-sf2')!;
    expect([sf2.confirmed, sf2.winner, sf2.games]).toEqual([false, null, []]);
  });

  it('days in India time, untimed matches last', () => {
    const days = matchDays(tournament('sample-city-open-2026').matches);
    expect(days.map((d) => d.dateIso)).toEqual(['2026-11-07', '2026-11-08', null]);
    expect(days[2]!.title).toBe('Date to be confirmed');
    expect(days[0]!.items[0]!.id).toBe('cm-bs-sf1');
  });
});
