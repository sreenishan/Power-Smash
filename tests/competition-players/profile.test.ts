// Players from entered results (D-159): who gets a page, what is counted, how far they got, and that nothing about a protected player
// or a junior event ever reaches a page. Fictional seed data and small hand-made variants of it.
import { describe, expect, it } from 'vitest';
import { buildPlayerProfiles, specialResults, type PlayerProfile } from '../../src/lib/competition/players/profile';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import type { RawCompetitionData } from '../../src/lib/competition/public/provider';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';

const profiles = (change: (raw: RawCompetitionData) => RawCompetitionData = (r) => r): PlayerProfile[] =>
  buildPlayerProfiles(buildCompetitionSite(change(seedCompetitionData()), { source: 'seed' }));
const get = (list: PlayerProfile[], slug: string): PlayerProfile => {
  const p = list.find((x) => x.slug === slug);
  if (!p) throw new Error(`no profile ${slug}`);
  return p;
};
const all = profiles();

describe('who has a page', () => {
  it('only the players the data allows, each once, A to Z', () => {
    expect(all.map((p) => p.slug)).toEqual(['demo-karthik-r', 'demo-kavya-p', 'demo-suresh-p', 'mock-bala-s', 'sample-dinesh-k', 'sample-divya-l']);
  });
  it('a junior event and a masked pair give no page and no trace, whatever the rows say', () => {
    const json = JSON.stringify(all);
    for (const word of ['Trial Junior', 'trial-junior-leak', 'Mock Prakash', 'mock-prakash-d', 'Trial Masked', 'Trial College']) expect(json).not.toContain(word);
  });
  it('no rows (the owner switch is off, or 0037 is not applied): no page at all', () => {
    expect(profiles((r) => ({ ...r, publicPlayers: [] }))).toEqual([]);
    expect(profiles((r) => ({ ...r, publicPlayers: undefined }))).toEqual([]);
  });
  it('every page key the competition pages could link to has a page', () => {
    const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
    const slugs = new Set(site.tournaments.flatMap((t) => t.events.flatMap((e) => e.matches.flatMap((m) => [...m.a, ...m.b].flatMap((p) => p.slug ?? [])))));
    expect(slugs.size).toBeGreaterThan(3);
    for (const s of slugs) expect(all.some((p) => p.slug === s), s).toBe(true);
    // also when the model lists nobody but still printed a key (a match side outside the draw)
    const bare = buildPlayerProfiles({ ...site, publicPlayers: [] });
    for (const s of slugs) expect(bare.some((p) => p.slug === s), s).toBe(true);
  });
  it('a junior event is skipped even if its players carried names and keys', () => {
    const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
    const open = { name: 'Trial Junior Leak', protected: false, slug: 'trial-junior-leak' };
    const tournaments = site.tournaments.map((t) => ({
      ...t,
      events: t.events.filter((e) => e.junior).map((e) => ({ ...e, entries: e.entries.map((x) => ({ ...x, players: [open] })), matches: e.matches.map((m) => ({ ...m, a: [open] })) })),
    }));
    expect(tournaments.some((t) => t.events.length > 0)).toBe(true);
    expect(buildPlayerProfiles({ tournaments, publicPlayers: [] })).toEqual([]);
  });
});

describe('results', () => {
  const kavya = get(all, 'demo-kavya-p');
  it('counts per discipline and overall, across tournaments and events', () => {
    const { overall, byDiscipline } = kavya.stats;
    expect([overall.played, overall.won, overall.lost]).toEqual([4, 3, 1]);
    expect([byDiscipline.singles.won, byDiscipline.singles.lost]).toEqual([2, 0]);
    expect([byDiscipline.doubles.won, byDiscipline.doubles.lost]).toEqual([1, 1]);
    expect(byDiscipline.mixed.played).toBe(0);
    expect(kavya.matches).toHaveLength(4);
  });
  it('lists the matches newest first, with the score from the own side, the partner and the event page', () => {
    const [last] = kavya.matches;
    expect(last).toMatchObject({ id: 'cm-wd-f', date: '2026-09-13', won: false, roundText: 'Final', score: '21-23, 21-14, 20-22', note: '' });
    expect(last!.partner?.name).toBe('Sample Divya L');
    expect(last!.eventPath).toMatch(/^\/competitions\/.+\/.+\/$/);
    const dates = kavya.matches.map((m) => m.date!);
    expect([...dates].sort().reverse()).toEqual(dates);
    // side B: the games are turned round
    expect(get(all, 'demo-suresh-p').matches[0]).toMatchObject({ id: 'cm-gms-16', won: false, score: '19-21, 21-18, 17-21' });
  });
  it('an opponent who is protected stays "Protected player" and has no key', () => {
    const m = get(all, 'demo-karthik-r').matches.find((x) => x.id === 'cm-ms-sf1')!;
    expect(m.opponents.every((o) => o.protected !== false && !o.name && !o.slug)).toBe(true);
    expect(m.videoHref).toBeNull();
  });
  it('a result waiting for its confirmation is not there', () => {
    const bala = get(all, 'mock-bala-s');
    expect(bala.matches).toEqual([]);
    expect(bala.stats.overall.played).toBe(0);
    expect(bala.stats.limitations.notes).toEqual([]);
  });
  it('a linked video becomes a plain YouTube address', () => {
    expect(kavya.matches[0]!.videoHref).toBe('https://www.youtube.com/watch?v=SAMPLEVID01&t=90s');
  });
  it('a match without a time still counts, under the first day of its tournament', () => {
    const list = profiles((r) => ({ ...r, matches: r.matches.map((m) => ({ ...m, scheduled_at: null })) }));
    const p = get(list, 'demo-kavya-p');
    expect(p.stats.overall.played).toBe(4);
    expect(p.matches.every((m) => m.date !== null)).toBe(true);
    const noDates = profiles((r) => ({ ...r, matches: r.matches.map((m) => ({ ...m, scheduled_at: null })), tournaments: r.tournaments.map((t) => ({ ...t, start_date: null, end_date: null })) }));
    expect(get(noDates, 'demo-kavya-p').stats.overall.played).toBe(4);
    expect(get(noDates, 'demo-kavya-p').matches[0]!.date).toBeNull();
  });
  it('walkovers and retirements are told apart in words', () => {
    const set = (status: 'walkover' | 'retired') => (r: RawCompetitionData): RawCompetitionData => ({ ...r, matches: r.matches.map((m) => (m.id === 'cm-wd-a' ? { ...m, status } : m)) });
    const w = get(profiles(set('walkover')), 'demo-kavya-p');
    expect([w.stats.overall.played, w.stats.overall.won]).toEqual([3, 2]);
    expect(w.matches.find((m) => m.id === 'cm-wd-a')).toMatchObject({ won: true, note: 'Walkover' });
    expect(specialResults(w.stats.overall)).toEqual(['Went through 1 time by walkover. No match was played, so it is not counted as a win.']);
    const r = get(profiles(set('retired')), 'demo-kavya-p');
    expect(r.stats.overall.won).toBe(3);
    expect(specialResults(r.stats.overall)).toEqual(['1 win because the other side retired during the match.']);
    expect(specialResults(kavya.stats.overall)).toEqual([]);
  });
});

describe('the stage reached', () => {
  const stage = (slug: string, title: RegExp, list = all): string => get(list, slug).events.find((e) => title.test(e.eventTitle))!.stage;
  it('winner, runner-up, and still in the draw', () => {
    expect(stage('sample-dinesh-k', /Men's singles/)).toBe('Winner');
    expect(stage('demo-suresh-p', /Men's singles/)).toBe('Runner-up');
    expect(stage('demo-kavya-p', /Women's doubles/)).toBe('Runner-up');
    expect(stage('demo-kavya-p', /Women's singles/)).toBe('Winner');
    expect(stage('demo-karthik-r', /Men's singles/)).toBe('Final so far');
    expect(stage('mock-bala-s', /Men's singles/)).toBe('In the draw');
  });
  it('a losing semi-finalist, a losing quarter-finalist and a player out in the groups', () => {
    const extra = ['7', '8', '9'].map((n) => ({ entry_id: `en-gms-${n}`, player_position: 1, player_slug: `extra-${n}`, display_name: { 7: 'Mock Ashwin J', 8: 'Demo Rajan T', 9: 'Sample Vimal D' }[n]!, district: null, academy: null, bio: null }));
    const list = profiles((r) => ({ ...r, publicPlayers: [...(r.publicPlayers ?? []), ...extra] }));
    expect(stage('extra-7', /Men's singles/, list)).toBe('Semi-finalist');
    expect(stage('extra-8', /Men's singles/, list)).toBe('Quarter-final');
    expect(stage('extra-9', /Men's singles/, list)).toBe('Group stage');
  });
});
