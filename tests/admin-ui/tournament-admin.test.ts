// The tournament overview, the page texts and rules of an approved tournament, and the player pages switch (server renders with an
// empty store: a store call while rendering would throw). Fictional data only.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { HomeView } from '../../src/admin/screens/competition/CompetitionsArea';
import { compHash, parseCompHash } from '../../src/admin/screens/competition/logic';
import { PageDetailsFields } from '../../src/admin/screens/competition/PageDetails';
import { parseTournamentHash, scoringHash, tournamentHash } from '../../src/admin/screens/competition/tournament-links';
import { PAGE_IS_OWNERS, TournamentOverviewView } from '../../src/admin/screens/competition/TournamentOverview';
import { deadlineText, TournamentRulesFields } from '../../src/admin/screens/competition/TournamentRules';
import { PLAYER_PAGES_RELEASE, PLAYER_PAGES_WARNING, PlayerPagesSwitch } from '../../src/admin/screens/Settings';
import { Candidate, TOURNAMENT_SWITCH_NOTE, Tournaments } from '../../src/admin/screens/Tournaments';
import { parseHash } from '../../src/admin/messages';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import type { AdminClient } from '../../src/lib/admin/http-store';
import type { CompetitionTournamentDto } from '../../src/lib/admin/competition/types';
import type { Actor, StoreResult, TournamentCandidate } from '../../src/lib/admin/types';
import { emptyListingDetails } from '../../src/lib/contracts/listing-details';

const ID = '20000000-0000-4000-8000-000000000001';
const actor = (role: 'owner' | 'organizer' | 'scorer'): Actor => ({ userId: `demo-${role}`, role });
const render = (el: ReactElement, role: 'owner' | 'organizer' | 'scorer' = 'owner') => {
  const ctx: AdminCtx = { client: {} as AdminClient, actor: actor(role), mode: 'preview', notify: () => undefined, check: ((r: StoreResult<unknown>) => r.ok) as AdminCtx['check'], signOut: () => undefined, version: 0, bump: () => undefined };
  return renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const t: CompetitionTournamentDto = {
  id: ID, name: 'Demo Open Cup', slug: 'demo-open-cup-2026', level: 'district', startDate: '2026-11-14', endDate: '2026-11-15',
  events: [{ id: '81000000-0000-4000-8000-000000000001', tournamentId: ID, category: 'MS', ageGroup: null, isJunior: false, format: 'knockout', status: 'open', capacity: 16, activeEntries: 8, confirmedEntries: 8, drawStatus: 'published', matchCount: 7, confirmedResults: 4 }],
};
const candidate: TournamentCandidate = { id: ID, name: 'Demo Open Cup', seriesKey: 'demo open cup', editionYear: 2026, matchCount: 0, region: 'tamil_nadu', isPromoted: true, source: 'admin', visibility: 'public', status: 'published' };

const g = globalThis as { location?: { hash: string } };
afterEach(() => {
  delete g.location;
});

describe('addresses', () => {
  it('the overview and the parts of a tournament card have their own address', () => {
    expect(parseCompHash(compHash({ view: 'overview', tournamentId: ID }))).toEqual({ view: 'overview', tournamentId: ID });
    for (const part of ['details', 'page', 'rules'] as const) {
      expect(parseTournamentHash(tournamentHash(ID, part))).toEqual({ id: ID, part });
      expect(parseHash(tournamentHash(ID, part))).toBe('tournaments');
    }
    expect(parseTournamentHash('#/tournaments')).toBeNull();
    expect(parseTournamentHash('#/tournaments/<script>/rules')).toBeNull();
    expect(parseTournamentHash(`#/tournaments/${ID}/other`)).toEqual({ id: ID, part: 'details' });
    expect(scoringHash('demo-open-cup-2026')).toBe('#/scoring/tournament/demo-open-cup-2026');
  });
});

describe('tournament overview per role', () => {
  const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  it('the owner reaches every job', () => {
    const html = render(createElement(TournamentOverviewView, { t }));
    expect(links(html)).toEqual(expect.arrayContaining([
      `#/competitions/event/${t.events[0]!.id}/entries`, `#/competitions/new/${ID}`, `#/competitions/tournament/${ID}`, `#/competitions/order/${ID}`,
      '#/scoring/tournament/demo-open-cup-2026', '#/registrations', `#/tournaments/${ID}/page`, `#/tournaments/${ID}/rules`, '/competitions/demo-open-cup-2026/',
    ]));
    expect(text(html)).toContain('4 of 7 results confirmed');
  });
  it('an organizer has no owner area and reads whose job it is; a scorer has no courts and no event setup', () => {
    const org = render(createElement(TournamentOverviewView, { t }), 'organizer');
    expect(links(org)).toContain(`#/competitions/tournament/${ID}`);
    expect(text(org)).toContain(PAGE_IS_OWNERS);
    const sco = render(createElement(TournamentOverviewView, { t }), 'scorer');
    expect(links(sco)).toContain('#/scoring/tournament/demo-open-cup-2026');
    for (const html of [org, sco]) for (const l of links(html)) expect(l).not.toMatch(/^#\/(registrations|tournaments)/);
    for (const l of links(sco)) expect(l).not.toMatch(/competitions\/(new|tournament)\//);
  });
  it('without matches there is nothing to play or score yet', () => {
    const l = links(render(createElement(TournamentOverviewView, { t: { ...t, events: [] } })));
    expect(l.some((x) => /order|scoring/.test(x!))).toBe(false);
  });
  it('the Competitions home links to it', () => {
    expect(render(createElement(HomeView, { list: [t], loading: false, error: null, owner: true }))).toContain(`#/competitions/overview/${ID}`);
  });
});

describe('an approved tournament under Tournaments', () => {
  it('offers its page texts and its rules; a waiting one does not', () => {
    const on = text(render(createElement(Candidate, { t: candidate, approved: true })));
    expect(on).toContain('Page on the website');
    expect(on).toContain('Rules and registration deadline');
    const off = text(render(createElement(Candidate, { t: { ...candidate, status: 'pending' }, approved: false, open: 'rules' })));
    expect(off).not.toContain('Page on the website');
    expect(off).toContain('Approve this tournament first');
  });
  it('an address opens the asked part', () => {
    expect(render(createElement(Candidate, { t: candidate, approved: true, open: 'rules' }))).toContain('data-tournament-rules');
    expect(render(createElement(Candidate, { t: candidate, approved: true, open: 'page' }))).toContain('data-page-details');
  });
  it('an address goes to the Approved tab, the plain list starts with the submissions', () => {
    const selected = (html: string) => /aria-selected="true"[^>]*>([^<]+)/.exec(html)?.[1];
    expect(selected(render(createElement(Tournaments)))).toContain('Submitted');
    g.location = { hash: tournamentHash(ID, 'page') };
    expect(selected(render(createElement(Tournaments)))).toContain('Approved');
  });
  it('the note no longer says the website ignores these changes', () => {
    expect(TOURNAMENT_SWITCH_NOTE).toContain('Update the website');
    expect(TOURNAMENT_SWITCH_NOTE).not.toMatch(/does not read|only for now/);
  });
  it('page details: a labelled box for each of the six texts', () => {
    const html = render(createElement(PageDetailsFields, { tournamentId: ID, initial: { ...emptyListingDetails(), entryFee: 'Rs 300' }, reason: 'demo', onDone: () => undefined }));
    expect(html.match(/<label/g)).toHaveLength(6);
    expect(html).toMatch(/<textarea[^>]*>Rs 300<\/textarea>/); // several lines since D-171
  });
});

describe('rules and the last day to register', () => {
  it('shows what is saved, with a phone date box and a character count', () => {
    const html = render(createElement(TournamentRulesFields, { tournamentId: ID, initial: { rulesText: 'Feather shuttles.', registrationDeadline: '2026-11-10' }, today: '2026-11-01', onDone: () => undefined }));
    expect(html).toMatch(/type="date"[^>]*value="2026-11-10"/);
    expect(text(html)).toContain('17 of 3000 characters');
    expect(text(html)).toContain('until the end of 10 November 2026');
  });
  it('the last day itself still counts; the day after does not', () => {
    expect(deadlineText('2026-11-10', '2026-11-10')).toContain('until the end of');
    expect(deadlineText('2026-11-10', '2026-11-11')).toContain('has passed');
    expect(deadlineText('', '2026-11-11')).toBe('Leave it empty for no last day.');
  });
});

describe('player pages from results', () => {
  it('says the state in words, what goes public, that a release switch is needed too, and asks before changing', () => {
    const off = render(createElement(PlayerPagesSwitch, { on: false }));
    expect(text(off)).toContain('Now: off');
    expect(text(off)).toContain(PLAYER_PAGES_WARNING);
    expect(text(off)).toContain(PLAYER_PAGES_RELEASE);
    expect(text(off)).toContain('Switch player pages on');
    expect(off).not.toContain('role="alertdialog"');
    expect(text(render(createElement(PlayerPagesSwitch, { on: true })))).toContain('Switch player pages off');
  });
});
