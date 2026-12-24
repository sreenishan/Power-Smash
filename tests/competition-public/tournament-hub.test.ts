// D-159: what the tournament hub shows from the new views, on the fictional seed: rules in words, counts, videos, districts and player
// keys (fail closed), the knockout after groups with its byes, medals, progress and the tab bar.
import { describe, expect, it } from 'vitest';
import { bracketColumns, entryRows, isByeMatch, sideName } from '../../src/components/competition/helpers';
import { buildCompetitionSite, matchVideoHref, type CompetitionEventPage } from '../../src/lib/competition/public/model';
import { groupMatchCount, knockoutLinesAfterGroups } from '../../src/lib/competition/public/knockout-lines';
import { eventProgress, levelText, registrationOpen } from '../../src/lib/competition/public/overview';
import { playerHref } from '../../src/lib/competition/public/player-link';
import { medalRows } from '../../src/lib/competition/public/podium';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { tournamentTabs } from '../../src/lib/competition/public/tabs';

const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
const tournament = (slug: string, s = site) => s.tournaments.find((t) => t.slug === slug)!;
const event = (slug: string, code: string, s = site): CompetitionEventPage => tournament(slug, s).events.find((e) => e.code === code)!;
const LEAGUE = 'demo-corporate-shuttle-league-2026';
const OPEN = 'sample-city-open-2026';
const WINTER = 'mock-winter-cup-2027';

describe('facts of a tournament', () => {
  it('rules text, last day to register, level and district', () => {
    const t = tournament(WINTER);
    expect(t.rulesText).toContain('Each player may enter two events.');
    expect([t.registrationDeadline, t.district, levelText(t.level)]).toEqual(['2027-02-10', 'Sample District', 'Open']);
    expect([levelText('toString'), levelText(null), levelText('unknown')]).toEqual([null, null, null]);
  });

  it('a rules text with a phone number or a link, and a date that is not one, are left out', () => {
    const phone = ['98', '76', '54', '32', '10'].join('');
    const rows = (rules_text: string, registration_deadline: string) => buildCompetitionSite({ ...seedCompetitionData(), tournamentRules: [{ tournament_id: 'ct-4', rules_text, registration_deadline }] }, { source: 'seed' });
    for (const bad of [`Call ${phone}`, 'See www.example.test/rules']) expect(tournament(WINTER, rows(bad, '2027-02-31'))).toMatchObject({ rulesText: null, registrationDeadline: null });
  });

  it('scoring rules in words, 15 points included; unusable rules say nothing', () => {
    expect(event(WINTER, 'ms').rulesetWords).toMatch(/^Best of 3 games .* each to 15 points/);
    expect(event(LEAGUE, 'ms').rulesetWords).toMatch(/each to 21 points/);
    const raw = seedCompetitionData();
    const broken = buildCompetitionSite({ ...raw, events: raw.events.map((e) => ({ ...e, ruleset: { pointsToWin: 0 } as never })) }, { source: 'seed' });
    expect(broken.tournaments.flatMap((t) => t.events).every((e) => e.rulesetWords === null)).toBe(true);
  });

  it('entries: the published draw counts, else the confirmed count, else nothing', () => {
    expect([event(WINTER, 'ms').entryCount, event(WINTER, 'md').entryCount, event(OPEN, 'ms').entryCount]).toEqual([11, 4, 6]);
    expect(tournament(WINTER).figures).toEqual({ events: 2, entries: 15, played: 0, toPlay: 0, courts: 0 });
    const none = buildCompetitionSite({ ...seedCompetitionData(), entryCounts: [] }, { source: 'seed' });
    expect(event(WINTER, 'ms', none).entryCount).toBeNull();
  });

  it('Register is offered only before the first day, up to and including the last day to register', () => {
    const t = { status: 'scheduled', startDate: '2027-02-20', registrationDeadline: '2027-02-10' };
    expect(registrationOpen(t, '2027-02-10')).toBe(true);
    expect(registrationOpen(t, '2027-02-11')).toBe(false);
    expect(registrationOpen({ ...t, registrationDeadline: null }, '2027-02-19')).toBe(true);
    expect(registrationOpen({ ...t, registrationDeadline: null }, '2027-02-20')).toBe(false);
    for (const status of ['cancelled', 'postponed', 'completed']) expect(registrationOpen({ ...t, status }, '2027-01-01')).toBe(false);
  });
});

describe('videos, districts and player keys are fail closed', () => {
  const ids = (e: CompetitionEventPage) => e.matches.filter((m) => m.video).map((m) => [m.id, m.video!.href]);

  it('a plain YouTube link from the start second, on the bracket, the results and the match list', () => {
    const wd = event(LEAGUE, 'wd');
    const href = 'https://www.youtube.com/watch?v=SAMPLEVID01&t=90s';
    expect(ids(wd)).toEqual([['cm-wd-f', href]]);
    expect(wd.results.find((r) => r.id === 'cm-wd-f')?.video?.href).toBe(href);
    expect(wd.bracket!.at(-1)!.matches[0]).toMatchObject({ dbId: 'cm-wd-f', video: { href } });
  });

  it('never for a match with a protected player or in a junior event', () => {
    expect(ids(event(OPEN, 'ms'))).toEqual([]);
    expect(ids(event(OPEN, 'bs-u15'))).toEqual([]);
    expect(JSON.stringify(site)).not.toMatch(/SAMPLEVID0[89]/);
  });

  it('only a real 11-character id, and only a sensible start', () => {
    expect(matchVideoHref({ video_id: 'javascript:1', start_seconds: null })).toBeNull();
    expect(matchVideoHref({ video_id: 'SAMPLEVID01', start_seconds: -4 })).toBe('https://www.youtube.com/watch?v=SAMPLEVID01');
    expect(matchVideoHref({ video_id: 'SAMPLEVID01', start_seconds: 1.5 })).toBe('https://www.youtube.com/watch?v=SAMPLEVID01');
  });

  it('a district only beside a player the page names, and only from the row of that very player', () => {
    const rows = entryRows(event(OPEN, 'ms').entries);
    expect(rows.find((r) => r.name === 'Demo Karthik R')).toMatchObject({ district: 'Sample District', club: 'Demo Smash Academy' });
    expect(entryRows(event(LEAGUE, 'wd').entries).find((r) => r.id === 'en-wd-1')?.district).toBe('Sample District / Mock District');
    expect(JSON.stringify(site)).not.toMatch(/Trial Junior District|Trial Masked District/);
    const swapped = buildCompetitionSite({ ...seedCompetitionData(), publicPlayers: [{ entry_id: 'en-ms-1', player_position: 1, player_slug: 'someone-else', display_name: 'Someone Else', district: 'Other District', academy: null, bio: null }] }, { source: 'seed' });
    expect(JSON.stringify(swapped)).not.toMatch(/someone-else|Other District/);
  });

  it('each public player once, with every event played here', () => {
    const p = site.publicPlayers.find((x) => x.slug === 'demo-kavya-p')!;
    expect(p.entries.map((e) => e.eventPath).sort()).toEqual([`/competitions/${LEAGUE}/wd/`, `/competitions/${LEAGUE}/ws/`]);
    expect(site.publicPlayers.map((x) => x.name)).not.toContain('Mock Prakash D');
    // the page link: only while player pages are in the build
    expect([playerHref(p.slug, false), playerHref(p.slug, true), playerHref(null, true)]).toEqual([null, `/players/${p.slug}/`, null]);
  });
});

describe('the knockout after groups', () => {
  const ms = event(LEAGUE, 'ms');

  it('is drawn whole: byes, seeds, results and the way through', () => {
    const cols = bracketColumns(ms.bracket ?? []);
    expect(cols.map((c) => `${c.code} ${c.matches.length}`)).toEqual(['QF 4', 'SF 2', 'F 1']);
    expect(cols[0]!.matches.filter(isByeMatch)).toHaveLength(2);
    expect(cols[0]!.matches.map((m) => m.dbId ?? null)).toEqual([null, 'cm-gms-11', 'cm-gms-12', null]);
    expect(cols[0]!.matches[0]!.a).toMatchObject({ kind: 'entry', seed: 1 });
    expect(ms.groups.map((g) => [g.label, g.complete, g.matches.length])).toEqual([['Group A', true, 3], ['Group B', true, 3], ['Group C', true, 3]]);
  });

  it('falls back to the stored rounds when the matches do not follow the layout', () => {
    const raw = seedCompetitionData();
    const moved = buildCompetitionSite({ ...raw, matches: raw.matches.map((m) => (m.id === 'cm-gms-14' ? { ...m, match_number: 20 } : m)) }, { source: 'seed' });
    expect(event(LEAGUE, 'ms', moved).bracket!.map((r) => r.matches.length)).toEqual([2, 2, 1]);
  });

  it('knockoutLinesAfterGroups reads byes back from the next round and refuses what does not fit', () => {
    const m = (matchNumber: number, roundCode: string, sideA: string | null, sideB: string | null) => ({ matchNumber, roundCode, sideA, sideB });
    expect(groupMatchCount([3, 3, 2])).toBe(7);
    expect(knockoutLinesAfterGroups(3, [m(5, 'SF', 'b', 'c'), m(6, 'F', 'a', null)])).toEqual(['a', 'BYE', 'b', 'c']);
    expect(knockoutLinesAfterGroups(3, [m(6, 'F', null, null)])).toBeNull();
    expect(knockoutLinesAfterGroups(3, [])).toBeNull();
    expect(knockoutLinesAfterGroups(3, [m(5, 'SF', 'b', 'c'), m(6, 'F', 'b', null)])).toBeNull();
  });

  it('medals in words: Gold, Silver and both semi-final losers Bronze', () => {
    expect(medalRows(ms.podium!).map((r) => `${r.medal} ${sideName(r.players)}`)).toEqual(['Gold Sample Dinesh K', 'Silver Demo Suresh P', 'Bronze Sample Mani R', 'Bronze Mock Ashwin J']);
    expect(medalRows(event(LEAGUE, 'ws').podium!).map((r) => r.medal)).toEqual(['Gold', 'Silver', 'Bronze']);
  });
});

describe('progress and tabs', () => {
  it('where each event stands', () => {
    expect(eventProgress(event(LEAGUE, 'ms'))).toBe('Finished');
    expect(eventProgress(event(OPEN, 'ms'))).toBe('3 of 5 matches played');
    expect(eventProgress(event(WINTER, 'ms'))).toBe('Draw not published yet');
  });

  it('a tab only when its page has something', () => {
    const keys = (slug: string, live: boolean) => tournamentTabs(tournament(slug), live).map((t) => t.key);
    expect(keys(OPEN, true)).toEqual(['overview', 'matches', 'players', 'draws', 'entries', 'seeds', 'live']);
    // over: no courts to follow
    expect(keys(LEAGUE, true)).toEqual(['overview', 'matches', 'players', 'draws', 'entries', 'seeds', 'winners']);
    expect(keys(WINTER, false)).not.toContain('winners');
    expect(keys(OPEN, false)).not.toContain('winners');
    expect(keys(OPEN, false)).not.toContain('live');
  });
});
