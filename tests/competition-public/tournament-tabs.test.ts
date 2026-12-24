// D-166: the Players, Draws and Seeded entries tabs, the match list by court, the dates and the other tournaments of the Overview.
import { describe, expect, it } from 'vitest';
import { byLetter, tournamentPlayers, type EntryItem } from '../../src/components/competition/helpers';
import { bracketSize, drawRows, seededEvents } from '../../src/lib/competition/public/draw-list';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { courtGroups, milestones, tournamentsByYear } from '../../src/lib/competition/public/overview';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { tournamentTabs } from '../../src/lib/competition/public/tabs';

const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
const open = site.tournaments.find((t) => t.slug === 'sample-city-open-2026')!;
const entry = (id: string, name: string | null, seed: number | null, extra: Partial<EntryItem> = {}): EntryItem => ({ id, seed, players: [{ name, protected: name === null }], ...extra });

describe('draws table', () => {
  it('one row per draw, two for groups then knockout, and no player name', () => {
    const rows = drawRows(open.events);
    const ms = rows.find((r) => r.key === 'ms')!;
    expect(ms).toMatchObject({ name: "Men's singles", size: '8', type: 'Knockout', stage: 'Main draw', href: '/competitions/sample-city-open-2026/ms/#draw-heading' });
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    const wd = site.tournaments.flatMap((t) => t.events).find((e) => e.format === 'groups_knockout' && e.code === 'wd')!;
    expect(wd.groups.map((g) => g.label)).toEqual(['Group A', 'Group B']);
    expect(drawRows([wd]).map((r) => [r.stage, r.size])).toEqual([['Group stage', '2 groups'], ['Knockout stage', '2']]);
    expect(JSON.stringify(rows)).not.toMatch(/Demo|Mock Siva/);
  });

  it('no draw yet: no size, and the link goes to the event', () => {
    const e = { code: 'ms', title: 'X', path: '/x/', format: 'knockout', drawPublished: false, podium: null, groups: [], bracket: null, matches: [] };
    expect(drawRows([e])[0]).toMatchObject({ size: '', href: '/x/', status: 'Draw not published yet' });
    expect(bracketSize([])).toBeNull();
    expect(drawRows([{ ...e, format: 'groups_knockout', drawPublished: true, groups: [{ complete: false }] }])[1]!.status).toBe('After the groups');
  });
});

describe('seeded entries', () => {
  it('seed order, only seeds, never a junior event, an unpublished draw or a withdrawn entry', () => {
    const entries = [entry('c', 'Demo C', 3), entry('u', 'Demo U', null), entry('a', 'Demo A', 1), entry('w', 'Demo W', 2, { status: 'withdrawn' })];
    const e = { junior: false, drawPublished: true, entries };
    expect(seededEvents([e])[0]!.entries.map((x) => x.id)).toEqual(['a', 'c']);
    expect(seededEvents([{ ...e, junior: true }, { ...e, drawPublished: false }, { ...e, entries: [entry('u', 'Demo U', null)] }])).toEqual([]);
  });
});

describe('players', () => {
  it('club, district and page key only from a side named in full', () => {
    const known = { name: 'Demo A', protected: false, club: 'Demo Club', district: 'Demo District', slug: 'demo-a' };
    const of = (players: EntryItem['players']) => tournamentPlayers([{ title: 'MD', path: '/md/', junior: false, entries: [{ id: 'x', players }] }]).players;
    expect(of([known])[0]).toMatchObject({ club: 'Demo Club', district: 'Demo District', slug: 'demo-a' });
    expect(of([known, { name: 'Demo Hidden', protected: true }])).toEqual([{ name: 'Demo A', events: [{ title: 'MD', path: '/md/' }] }]);
  });

  it('letters in order, other signs last; no tab when nobody may be named', () => {
    expect(byLetter([{ name: 'bala' }, { name: 'Arun' }, { name: '7 Smash' }, { name: 'Banu' }]).map((g) => [g.letter, g.items.length])).toEqual([['A', 1], ['B', 2], ['#', 1]]);
    const hidden = { ...open, events: open.events.map((e) => ({ ...e, entries: [entry('p', null, 1)] })) };
    expect(tournamentTabs(hidden, false).map((t) => t.key)).not.toContain('players');
  });
});

describe('matches and overview', () => {
  it('courts in number order, no court last, each in the given order', () => {
    const m = (id: string, court: string | null) => ({ id, court });
    expect(courtGroups([m('a', '10'), m('b', null), m('c', '2'), m('d', '10')]).map((g) => g.items.map((x) => x.id))).toEqual([['c'], ['a', 'd'], ['b']]);
  });

  it('a match carries the seeds of its sides', () => {
    const final = open.matches.find((m) => m.eventCode === 'ms' && m.round === 'F')!;
    expect(final.seeds).toEqual({ a: 1, b: null });
  });

  it('marks the latest date reached, and none for a cancelled tournament', () => {
    const t = { startDate: '2026-12-24', endDate: '2026-12-27', status: 'scheduled', registrationDeadline: '2026-12-20' };
    const now = (today: string | null, over = {}) => milestones({ ...t, ...over }, today).find((x) => x.current)?.key;
    expect([now('2026-12-01'), now('2026-12-21'), now('2026-12-24'), now('2026-12-27'), now(null), now('2026-12-25', { status: 'cancelled' })]).toEqual([undefined, 'deadline', 'start', 'end', undefined, undefined]);
    expect(milestones({ ...t, endDate: '2026-12-24' }, null).map((x) => x.label)).toEqual(['Last day to register', 'Tournament day']);
  });

  it('other tournaments by year, latest first, without this one or one without a date', () => {
    const o = (slug: string, startDate: string | null) => ({ slug, name: slug, startDate });
    expect(tournamentsByYear([o('a', '2025-05-01'), o('b', '2026-01-01'), o('c', '2026-03-01'), o('me', '2026-02-01'), o('x', null)], 'me').map((y) => [y.year, y.items.map((i) => i.slug)])).toEqual([['2026', ['c', 'b']], ['2025', ['a']]]);
  });
});
