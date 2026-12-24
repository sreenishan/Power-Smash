// Courts, planner defaults, the clash report and the order-of-play list (pure logic and server renders; fictional data only).
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClashList, ConflictPanel, type ConflictCheck } from '../../src/admin/screens/competition/ConflictPanel';
import { filterPlay, NO_PLAY_FILTER, orderOfPlay, windowsProblems } from '../../src/admin/screens/competition/logic';
import { OrderOfPlayView } from '../../src/admin/screens/competition/OrderOfPlay';
import { CourtRow } from '../../src/admin/screens/competition/Schedule';
import { clashMarks, clashSummary, courtsPreview, courtsToAdd, markRows, matchLinks, minutesForm, nextWindow, publicRows, tournamentWindows } from '../../src/admin/screens/competition/schedule-logic';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import type { AdminClient } from '../../src/lib/admin/http-store';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import type { CompetitionEventDetail, ConflictReport } from '../../src/lib/admin/competition/types';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import type { Actor, StoreResult } from '../../src/lib/admin/types';

const T1 = '20000000-0000-4000-8000-000000000001';
const OWNER: Actor = { userId: 'preview-owner', role: 'owner' };
const ORG: Actor = { userId: 'demo-org', role: 'organizer' };
const SCO: Actor = { userId: 'demo-sco', role: 'scorer' };
const R = 'demo reason';
const ok = <T>(r: StoreResult<T>): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.errors)}`);
  return r.data;
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
// an empty store: any call while rendering would throw
const render = (el: ReactElement, actor: Actor = OWNER) => {
  const ctx: AdminCtx = { client: {} as AdminClient, actor, mode: 'preview', notify: () => undefined, check: ((r: StoreResult<unknown>) => r.ok) as AdminCtx['check'], signOut: () => undefined, version: 0, bump: () => undefined };
  return renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
};
const checkOf = (report: ConflictReport | null, more: Partial<ConflictCheck> = {}): ConflictCheck => ({ allowed: true, numbers: { durationMinutes: 30, restMinutes: 20 }, setNumbers: () => undefined, loading: false, report, problem: null, ...more });

/** Both seed events published: the men's singles knockout and the women's singles league (with one protected player). */
async function details(): Promise<{ ms: CompetitionEventDetail; ws: CompetitionEventDetail }> {
  let n = 0;
  const client = new MemoryAdminStore({ now: () => new Date('2026-10-22T10:00:00.000Z'), newId: () => `91000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, randomSeed: () => 99 });
  const out: CompetitionEventDetail[] = [];
  for (const eventId of [COMP_SEED.eventMs, COMP_SEED.eventWs]) {
    const made = ok(await client.competitionGenerateDraw(OWNER, { eventId, seed: 42, separateClubs: false, seeds: 0, reason: R }));
    ok(await client.competitionPublishDraw(OWNER, { eventId, drawId: made.drawId, reason: R }));
    out.push(ok(await client.competitionEvent({ eventId }, OWNER)));
  }
  return { ms: out[0]!, ws: out[1]! };
}

describe('planner defaults', () => {
  it('fills in one window per day of the tournament, across a month end, at most 14', () => {
    expect(tournamentWindows('2026-10-31', '2026-11-02').map((w) => w.date)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
    expect(tournamentWindows('2026-11-14', null)).toEqual([{ date: '2026-11-14', start: '09:00', end: '18:00' }]);
    expect(tournamentWindows('2026-11-14', '2026-11-10')).toHaveLength(1);
    expect(tournamentWindows('2026-11-01', '2026-12-30')).toHaveLength(14);
    expect(tournamentWindows(null, null)).toEqual([{ date: '', start: '09:00', end: '18:00' }]);
    expect(windowsProblems(tournamentWindows('2026-11-14', '2026-11-15'))).toEqual([]);
  });
  it('"Add a day" follows on from the last day with its hours', () => {
    expect(nextWindow([{ date: '2026-11-30', start: '08:00', end: '20:00' }])).toEqual({ date: '2026-12-01', start: '08:00', end: '20:00' });
    expect(nextWindow([{ date: '', start: '08:00', end: '20:00' }]).date).toBe('');
  });
  it('reads the minutes or says which box is wrong; no rest at all is allowed', () => {
    expect(minutesForm('30', '20')).toEqual({ value: { durationMinutes: 30, restMinutes: 20 }, errors: {} });
    expect(minutesForm('45', '0').value).toEqual({ durationMinutes: 45, restMinutes: 0 });
    const bad = minutesForm('', 'soon');
    expect(bad.value).toBeNull();
    expect(bad.errors.duration).toContain('Type how long one match takes');
    expect(bad.errors.rest).toContain('shortest rest');
  });
});

describe('how many courts', () => {
  it('adds only the names that are missing, however they are typed', () => {
    expect(courtsToAdd('4', ['Court 1', ' court  3', 'Centre court'])).toEqual(['Court 2', 'Court 4']);
    expect(courtsToAdd('2', ['Court 1', 'Court 2'])).toEqual([]);
    for (const bad of ['', '0', '31', 'six', '2.5']) expect(courtsToAdd(bad, [])).toBeNull();
  });
  it('says beforehand what the button does', () => {
    expect(courtsPreview('3', ['Court 1'])).toBe('Adds Court 2, Court 3. A court cannot be deleted later, only renamed.');
    expect(courtsPreview('1', ['Court 1'])).toContain('there already');
    expect(courtsPreview('99', [])).toBe('Type a number from 1 to 30.');
  });
  it('a court has a rename button that names the court, and no delete; a role without courts has no button', () => {
    const court = { id: 'c1', tournamentId: T1, venueId: null, label: 'Court 1', sort: 1 };
    const html = text(render(createElement(CourtRow, { court, place: '', canRename: true })));
    expect(html).toContain('Rename Court 1');
    expect(html).not.toContain('Delete');
    expect(render(createElement(CourtRow, { court, place: '', canRename: false }))).not.toContain('<button');
  });
});

describe('the clash report', () => {
  const report: ConflictReport = {
    matches: 4,
    conflicts: [
      { kind: 'short_rest', matchIds: ['m1', 'm2'], message: 'Demo Player One has 5 minutes of rest.' },
      { kind: 'court_overlap', matchIds: ['m2', 'm3'], message: 'Court 1 is used twice.' },
    ],
  };
  it('one plain sentence for clashes, no clashes and nothing to check', () => {
    expect(clashSummary(report)).toBe('2 clashes found in 4 matches.');
    expect(clashSummary({ matches: 12, conflicts: [] })).toBe('No clashes found in 12 matches.');
    expect(clashSummary({ matches: 1, conflicts: [] })).toBe('No clashes found in 1 match.');
    expect(clashSummary({ matches: 0, conflicts: [] })).toContain('nothing to check');
  });
  it('a match in two clashes carries both sentences', () => {
    expect(clashMarks(report).get('m2')).toEqual(['Demo Player One has 5 minutes of rest.', 'Court 1 is used twice.']);
  });
  it('lists each clash with a link to both matches', () => {
    const links = new Map(['m1', 'm2', 'm3'].map((id) => [id, { text: `Demo event, match ${id}`, href: `#/competitions/event/e/matches` }]));
    const html = render(createElement(ClashList, { report, links }));
    expect(text(html)).toContain('Demo Player One has 5 minutes of rest.');
    expect(html.match(/<a /g)).toHaveLength(4);
    expect(text(html)).toContain('Open Demo event, match m1');
  });
  it('the panel has 30 and 20 filled in, never prints, and a scorer does not get it', () => {
    const html = render(createElement(ConflictPanel, { tournamentId: T1, check: checkOf({ matches: 3, conflicts: [] }), links: new Map() }));
    expect(html).toMatch(/<section[^>]*ps-noprint/);
    expect(html).toMatch(/id="clash-duration"[^>]*value="30"/);
    expect(html).toMatch(/id="clash-rest"[^>]*value="20"/);
    expect(text(html)).toContain('No clashes found in 3 matches.');
    expect(render(createElement(ConflictPanel, { tournamentId: T1, check: checkOf(null, { allowed: false }) }), SCO)).toBe('');
  });
  it("shows the server's own sentence when the check is refused", () => {
    expect(text(render(createElement(ConflictPanel, { tournamentId: T1, check: checkOf(null, { problem: 'The demo server said no.' }) })))).toContain('The demo server said no.');
  });
});

describe('order of play', () => {
  it('marks and filters from the report, not from the 30-minute rule', async () => {
    const { ms, ws } = await details();
    const at = '2026-11-14T04:00:00.000Z';
    const timed = { ...ms, matches: ms.matches.map((m, i) => (i < 2 ? { ...m, scheduledAt: i === 0 ? at : '2026-11-14T04:20:00.000Z', courtId: 'c1', courtLabel: 'Court 1' } : m)) };
    // two 20-minute matches back to back on one court: the rough rule marks them, a report made with 20 minutes does not
    const rough = orderOfPlay([timed, ws]);
    expect(rough.filter((r) => r.clash)).toHaveLength(2);
    expect(markRows(rough, { matches: 2, conflicts: [] }).filter((r) => r.clash)).toHaveLength(0);
    const id = ws.matches[0]!.id;
    const marked = markRows(rough, { matches: 2, conflicts: [{ kind: 'other', matchIds: [id], message: 'Demo clash.' }] });
    expect(filterPlay(marked, { ...NO_PLAY_FILTER, clashes: true }).map((r) => r.id)).toEqual([id]);
    expect(matchLinks([ws]).get(id)?.href).toBe(`#/competitions/event/${ws.event.id}/matches`);
  });

  it('starts with the website names; a protected player is named only under "All names", with a warning', async () => {
    const { ms, ws } = await details();
    const hidden = ws.entries.filter((e) => e.isProtected).flatMap((e) => e.players.map((p) => p.displayName));
    expect(hidden.length).toBeGreaterThan(0);
    const props = { name: 'Demo Open Cup', events: [ms, ws], tournamentId: T1 };
    const pub = text(render(createElement(OrderOfPlayView, props)));
    for (const name of hidden) expect(pub).not.toContain(name);
    expect(pub).toContain('Protected player');
    expect(pub).toContain('Demo Comp Anand Mockwell');
    expect(pub).toContain('As on the website');
    const all = text(render(createElement(OrderOfPlayView, { ...props, initialMode: 'owner' })));
    for (const name of hidden) expect(all).toContain(name);
    expect(all).toContain('For officials only. Do not display.');
  });

  it('on the website view the names in a clash never print; under "All names" the clash does', async () => {
    const { ms, ws } = await details();
    const secret = 'Demo Secret Name has no rest.';
    const report: ConflictReport = { matches: 2, conflicts: [{ kind: 'short_rest', matchIds: [ws.matches[0]!.id], message: secret }] };
    const props = { name: 'Demo Open Cup', events: [ms, ws], tournamentId: T1, check: checkOf(report) };
    const sheet = (html: string) => html.slice(html.indexOf('<article'));
    const pub = sheet(render(createElement(OrderOfPlayView, props)));
    expect(pub).not.toContain(secret);
    expect(pub).toMatch(/ps-sheet-clash ps-noprint/);
    expect(sheet(render(createElement(OrderOfPlayView, { ...props, initialMode: 'owner' as const })))).toContain(secret);
  });

  it('an organizer may choose; a scorer gets no choice and no clash panel, even if "All names" is asked for', async () => {
    const { ms, ws } = await details();
    const props = { name: 'Demo Open Cup', events: [ms, ws], tournamentId: T1 };
    expect(text(render(createElement(OrderOfPlayView, props), ORG))).toContain('All names (for officials only)');
    const sco = text(render(createElement(OrderOfPlayView, { ...props, initialMode: 'owner', check: checkOf(null, { allowed: false }) }), SCO));
    expect(sco).not.toContain('All names');
    expect(sco).not.toContain('Check for clashes');
    for (const name of ws.entries.filter((e) => e.isProtected).flatMap((e) => e.players.map((p) => p.displayName))) expect(sco).not.toContain(name);
  });

  it('a result that is not confirmed shows no score and no ending on the website view; an unknown entry is protected', async () => {
    const { ms } = await details();
    const m = ms.matches[0]!;
    const played = { ...ms, matches: ms.matches.map((x) => (x.id === m.id ? { ...x, status: 'retired' as const, games: [{ a: 21, b: 3, finished: true }] } : x)) };
    const row = publicRows(orderOfPlay([played]), [played]).find((r) => r.id === m.id)!;
    expect(row).toMatchObject({ score: '', status: 'Played' });
    const gone = { ...ms, entries: [] };
    expect(publicRows(orderOfPlay([ms]), [gone]).find((r) => r.id === m.id)).toMatchObject({ a: 'Protected player', b: 'Protected player' });
  });
});
