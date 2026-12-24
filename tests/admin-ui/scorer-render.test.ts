// Server render of the umpire scorer (D-159): what a scorer and an organizer see on one match and in the list. Fictional names only.
import { createElement, type ComponentProps, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_REDIRECT_ROUTES, withAdminRedirects } from '../../scripts/finalize-headers.ts';
import { parseHash } from '../../src/admin/messages';
import { ConsoleBody, MatchChoice, ScoringScreen, TOURNAMENT_NOT_YOURS } from '../../src/admin/screens/scoring/Scoring';
import { leaveText } from '../../src/admin/screens/scoring/Console';
import { newModel, NO_FILTER, parseScoringHash } from '../../src/admin/screens/scoring/logic';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import type { LiveConsoleDto, LiveMatchSummaryDto, LiveScoringAdminStore } from '../../src/lib/admin/live-scoring/types';
import type { Actor, StoreResult } from '../../src/lib/admin/types';
import { DEFAULT_RULESET } from '../../src/lib/competition/scoring';
import { MANAGED_BEGIN_SRC, MANAGED_END_SRC, stripManaged } from '../../src/lib/infra/vercel-routes';
import { replayScoreEvents } from '../../src/lib/live-scores/replay';

const id = '9c000000-0000-4000-8000-000000000001';
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const store = {} as LiveScoringAdminStore;
function render(role: Actor['role'], el: ReactElement) {
  const ctx = { client: {}, actor: { userId: id, role }, mode: 'preview', notify: () => undefined, check: (r: StoreResult<unknown>) => r.ok, signOut: () => undefined, version: 0, bump: () => undefined } as unknown as AdminCtx;
  return renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
}
function dto(rallies: string, over: Partial<LiveConsoleDto> = {}): LiveConsoleDto {
  const r = replayScoreEvents([...rallies].map((s, i) => ({ seq: i + 1, kind: 'rally' as const, side: s as 'A' | 'B' })), DEFAULT_RULESET);
  if (!r.ok) throw new Error('replay');
  return { matchId: 'm-1', eventId: 'e-1', confirmed: false, tournamentName: 'Demo Open Cup', label: 'MS F match 1', courtLabel: 'Court 1', courtId: null, status: 'live', revision: 2, ruleset: { ...DEFAULT_RULESET }, sides: { A: 'Demo Arun', B: 'Demo Bala' }, snapshot: r.snapshot, cues: [], ...over };
}
const body = (role: Actor['role'], d: LiveConsoleDto, start?: ComponentProps<typeof ConsoleBody>['start']) =>
  render(role, createElement(ConsoleBody, { model: newModel(d), setModel: () => undefined, store, onBack: () => undefined, reload: async () => undefined, start }));

const g = globalThis as { location?: { hash: string } };
afterEach(() => {
  delete g.location;
});

describe('one match on the phone', () => {
  it('a +1 and a -1 for each side, who serves in words and as a shape, and the current game marked', () => {
    const html = body('scorer', dto('A'.repeat(21) + 'B'));
    const t = text(html);
    expect(html).toMatch(/>Point to Demo Arun<span aria-hidden="true"/);
    expect(t).toContain('-1 for Demo Arun');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>-1 for Demo Arun/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>-1 for Demo Bala/);
    expect(t).toContain('Serving: Demo Bala, left court');
    expect(html).toMatch(/<svg aria-hidden="true"/);
    expect(html).toMatch(/<th scope="col" aria-current="true"[^>]*>Game 2 now/);
    // an earlier game: one sentence and the link, no switch
    expect(t).toContain('A finished game cannot be changed here');
    expect(html).toContain('href="#/competitions/event/e-1/matches"');
  });
  it('nobody has won: the end dialog has nothing chosen and "finished" cannot be chosen', () => {
    const html = body('organizer', dto('AB'), { finishing: { choice: null, confirm: 'ask' } });
    expect(html).not.toContain('checked=""');
    expect(html).toMatch(/<input[^>]*disabled=""[^>]*\/><span[^>]*>Finished \(not possible yet/);
    expect(text(html)).toContain('A confirmed result cannot be changed. Score: 1-1.');
  });
  it('"Retired" opens with that side chosen; both ways of saving for an organizer, one for a scorer', () => {
    const start = (confirm: 'ask' | 'later') => ({ finishing: { choice: { status: 'retired' as const, side: 'A' as const }, confirm } });
    const org = body('organizer', dto('AB'), start('ask'));
    expect(org).toMatch(/checked=""[^>]*\/><span[^>]*>Demo Arun retired/);
    expect(text(org)).toContain('Demo Bala wins.');
    expect(text(org)).toContain('Finish and save match');
    expect(text(org)).toContain('Finish, confirm later');
    const sco = text(body('scorer', dto('AB'), start('later')));
    expect(sco).toContain('Finish, confirm later');
    expect(sco).not.toContain('Finish and save match');
    expect(sco).not.toContain('A confirmed result cannot be changed');
  });
  it('a match somebody has won: finish and save for the owner and organizer, only "confirm later" for a scorer', () => {
    const won = dto('A'.repeat(42));
    for (const role of ['owner', 'organizer'] as const) {
      const t = text(body(role, won));
      expect(t).toContain('Finish and save match');
      expect(t).toContain('Finish, confirm later');
      expect(t).not.toContain('Retired: ');
    }
    const t = text(body('scorer', won));
    expect(t).not.toContain('Finish and save match');
    expect(t).toContain('Finish, confirm later');
  });
  it('a walkover is offered before the first point only, and asks who goes through with nobody chosen', () => {
    expect(text(body('scorer', dto('', { status: 'scheduled' })))).toContain('Walkover');
    expect(text(body('scorer', dto('A')))).not.toContain('Walkover');
    const html = body('scorer', dto('', { status: 'scheduled' }), { walkover: true });
    expect(text(html)).toContain('Who goes through?');
    expect(text(html)).toContain('Demo Bala goes through');
    expect(html).not.toContain('checked=""');
  });
  it('an ended match has no score buttons: who may confirms it, the others read who does; a confirmed one says so', () => {
    const saved = dto('A'.repeat(42), { status: 'completed' });
    const org = text(body('organizer', saved));
    expect(org).toContain('The result is saved but not confirmed.');
    expect(org).toContain('Confirm the result');
    expect(org).not.toContain('Point to');
    const sco = text(body('scorer', saved));
    expect(sco).toContain('The organizer or the owner confirms it.');
    expect(sco).not.toContain('Confirm the result');
    const done = text(body('owner', { ...saved, confirmed: true }));
    expect(done).toContain('Result confirmed');
    expect(done).not.toContain('Confirm the result');
    expect(done).toContain('YouTube link');
    expect(org).not.toContain('YouTube');
    expect(text(body('organizer', { ...saved, status: 'abandoned' }))).toContain('An abandoned match cannot be confirmed');
  });
  it('the words before leaving', () => {
    expect(leaveText(1)).toContain('1 tap has not been sent yet');
    expect(leaveText(3)).toContain('3 taps have not been sent yet');
  });
});

describe('the list', () => {
  const list: LiveMatchSummaryDto[] = [
    { matchId: 'm-1', tournamentId: 't-1', tournamentName: 'Demo Open Cup', label: 'MS QF match 1', sideA: 'Demo Arun', sideB: 'Protected player', status: 'scheduled', courtLabel: 'Court 1', courtId: 'c-1', scheduledAt: '2026-11-14T04:00:00.000Z' },
    { matchId: 'm-2', tournamentId: 't-2', tournamentName: 'Demo Night Cup', label: 'MS QF match 2', sideA: 'Demo Chitra', sideB: 'Demo Bala', status: 'live', courtLabel: null, courtId: null, scheduledAt: null },
  ];
  const known = [{ id: 't-1', slug: 'demo-open-cup', name: 'Demo Open Cup' }];
  const show = (filter: typeof NO_FILTER) => render('scorer', createElement(MatchChoice, { list, known, filter, onFilter: () => undefined }));
  it('shows the time and the court, and links to the match address', () => {
    const html = show(NO_FILTER);
    const t = text(html);
    expect(t).toContain('14 November 2026, 9:30 am IST · Court 1');
    expect(t).toContain('Time not set · No court');
    expect(html).toContain('href="#/scoring/match/m-1"');
    for (const label of ['Tournament', 'Court', 'Show']) expect(html).toMatch(new RegExp(`<label for="[^"]+"[^>]*>${label}<`));
  });
  it('an address with a web name shows that tournament; an unknown one says so and offers every match', () => {
    const one = text(show({ ...NO_FILTER, tournament: 'demo-open-cup' }));
    expect(one).toContain('MS QF match 1');
    expect(one).not.toContain('MS QF match 2');
    const none = show({ ...NO_FILTER, tournament: 'someone-elses' });
    expect(text(none)).toContain(TOURNAMENT_NOT_YOURS);
    expect(none).toContain('href="#/scoring"');
  });
  it('a match address opens the console straight away, inside the Scoring area', () => {
    g.location = { hash: '#/scoring/match/m-1' };
    expect(parseHash(g.location.hash)).toBe('scoring');
    const t = text(render('scorer', createElement(ScoringScreen, { store })));
    expect(t).toContain('Loading');
    expect(t).not.toContain('Matches to score');
  });
});

describe('the plain admin addresses', () => {
  const go = (path: string) => {
    for (const r of ADMIN_REDIRECT_ROUTES) {
      const hit = new RegExp(r.src as string).exec(path);
      if (hit) return (r.headers?.['Location'] ?? '').replace('$1', hit[1] ?? '');
    }
    return null;
  };
  it('lead into the admin page, with or without the last slash, and to an address the scorer reads', () => {
    expect(go('/admin/tournaments/')).toBe('/admin/#/tournaments');
    expect(go('/admin/tournaments')).toBe('/admin/#/tournaments');
    const to = go('/admin/tournaments/demo-open-cup/scorer/');
    expect(to).toBe('/admin/#/scoring/tournament/demo-open-cup');
    expect(parseScoringHash((to as string).slice('/admin/'.length))).toEqual({ view: 'list', filter: { ...NO_FILTER, tournament: 'demo-open-cup' } });
    for (const p of ['/admin/', '/admin/tournaments/x/', '/admin/tournaments/a/b/scorer/', '/admin/tournaments/a%0ab/scorer/', '/tournaments/x/scorer/']) expect(go(p), p).toBeNull();
  });
  it('sit inside the managed block, so a second run does not add them twice', () => {
    const c = withAdminRedirects({ version: 3, routes: [{ src: MANAGED_BEGIN_SRC }, { src: MANAGED_END_SRC }, { handle: 'filesystem' }] });
    expect(c.routes?.slice(1, 3)).toEqual(ADMIN_REDIRECT_ROUTES);
    expect(stripManaged(c.routes ?? [])).toEqual([{ handle: 'filesystem' }]);
  });
});
