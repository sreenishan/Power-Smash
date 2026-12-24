// The event screens after D-158 to D-161: tapping two places to swap them, shared clubs and districts, the stored "go through" number, the
// knockout that makes itself, paid marks, the match video and the live scorer link. Pure helpers first, then server renders (no taps:
// effects do not run). Fictional data only.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DrawPreview, DrawTab } from '../../src/admin/screens/competition/Draw';
import { EntriesTab, EntriesView } from '../../src/admin/screens/competition/Entries';
import { EventForm } from '../../src/admin/screens/competition/EventForm';
import {
  clockText, confirmResultNotice, drawKey, feeSummary, firstRoundPlaces, firstRoundShares, knockoutPreview, knockoutStage, openKnockoutPlaces, publishReach, scoreHref, seedsNote, shareWords, swapProblem, tapPlace, unpaidCount, videoHiddenReason, videoHref, websiteFeeNote,
} from '../../src/admin/screens/competition/logic';
import { ResultsTab, VideoForm } from '../../src/admin/screens/competition/Results';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import type { CompetitionEntryDto, CompetitionEventDetail, CompetitionMatchDto, CompSlotRow } from '../../src/lib/admin/competition/types';
import type { Actor } from '../../src/lib/admin/types';
import { knockoutLinesFromStandings } from '../../src/lib/admin/competition/draw';
import { computeStandings } from '../../src/lib/competition/public/standings';
import { DEFAULT_RULESET } from '../../src/lib/competition/scoring';

const OWNER: Actor = { userId: 'o', role: 'owner' };
const ORG: Actor = { userId: 'g', role: 'organizer' };
const SCO: Actor = { userId: 's', role: 'scorer' };
/** An empty store: a store call while rendering would throw. */
const render = (el: ReactElement, actor: Actor = OWNER): string => {
  const ctx = { client: {}, actor, mode: 'preview', notify: () => undefined, check: () => true, signOut: () => undefined, version: 0, bump: () => undefined } as unknown as AdminCtx;
  return renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

type Extra = { academy?: string | null; district?: string | null };
const entry = (n: number, extra: Extra = {}, more: Partial<CompetitionEntryDto> = {}): CompetitionEntryDto => {
  const player = { id: `p${n}`, displayName: `Demo Player ${n}`, ageStatus: 'adult_confirmed' as const, isProtected: false, ...extra };
  return { id: `e${n}`, players: [player], seed: null, status: 'confirmed', isProtected: false, payment: 'pending', ...more };
};
const match = (n: number, more: Partial<CompetitionMatchDto> = {}): CompetitionMatchDto => ({
  id: `m${n}`, label: `MS match ${n}`, roundCode: 'SF', matchNumber: n, groupLabel: null, sideA: 'e1', sideB: 'e2', scheduledAt: null, courtId: null, courtLabel: null,
  status: 'scheduled', winnerSide: null, confirmed: false, revision: 1, games: [], video: null, ...more,
});
const slot = (position: number, entryId: string | null, group: string | null = null): CompSlotRow => ({ position, entryId, group });
function detail(more: { format?: 'knockout' | 'groups_knockout' | 'round_robin'; junior?: boolean; slots?: CompSlotRow[]; status?: 'draft' | 'published'; advance?: number | null; entries?: CompetitionEntryDto[]; matches?: CompetitionMatchDto[] } = {}): CompetitionEventDetail {
  return {
    tournament: { id: 't1', name: 'Demo Cup', level: 'open', startDate: null, endDate: null },
    event: { id: 'ev1', tournamentId: 't1', category: 'MS', ageGroup: null, isJunior: more.junior ?? false, format: more.format ?? 'knockout', ruleset: { ...DEFAULT_RULESET }, capacity: null, status: 'open' },
    entries: more.entries ?? [entry(1), entry(2), entry(3), entry(4)],
    draw: more.slots ? { id: 'd1', seed: 42, status: more.status ?? 'draft', publishedAt: null, advancePerGroup: more.advance ?? null, slots: more.slots } : null,
    matches: more.matches ?? [],
    courts: [],
  };
}
const FOUR = [slot(1, 'e1'), slot(2, 'e2'), slot(3, 'e3'), slot(4, null)];
/** Two entries that have not separated, but every match is done as far as the group knows. */
const TIED = { ...computeStandings(['e1', 'e2'], []), complete: true, rows: computeStandings(['e1', 'e2'], []).rows.map((r) => ({ ...r, tied: true, position: 1 })) };
const GROUPS = [slot(1, 'e1', 'A'), slot(2, 'e2', 'A'), slot(3, 'e3', 'B'), slot(4, 'e4', 'B')];

describe('tap two places to swap them', () => {
  it('first tap picks, second tap adds, tapping a picked place takes it back, a new draw starts again', () => {
    const one = tapPlace(null, 'd1', 3);
    expect(one).toEqual({ drawKey: 'd1', a: 3, b: null });
    expect(tapPlace(one, 'd1', 3)).toBeNull();
    const two = tapPlace(one, 'd1', 5);
    expect(two).toEqual({ drawKey: 'd1', a: 3, b: 5 });
    expect(tapPlace(two, 'd1', 5)).toEqual({ drawKey: 'd1', a: 3, b: null });
    expect(tapPlace(two, 'd1', 3)).toEqual({ drawKey: 'd1', a: 5, b: null });
    expect(tapPlace(one, 'd2', 5)).toEqual({ drawKey: 'd2', a: 5, b: null });
  });
  it('a draft made again under the same id drops the pick: other players stand there now', () => {
    const d = { id: 'd1', slots: FOUR };
    const again = { id: 'd1', slots: [slot(1, 'e3'), slot(2, 'e2'), slot(3, 'e1'), slot(4, null)] };
    expect(drawKey({ ...d, slots: [...FOUR].reverse() })).toBe(drawKey(d));
    expect(drawKey(again)).not.toBe(drawKey(d));
    const picked = tapPlace(null, drawKey(d), 1);
    expect(tapPlace(picked, drawKey(again), 2)).toEqual({ drawKey: drawKey(again), a: 2, b: null });
  });
  it('refuses in words what the server would refuse', () => {
    expect(swapProblem('knockout', FOUR, 1, 3)).toBeNull();
    expect(swapProblem('knockout', FOUR, 3, 4)).toBeNull();
    const twoByes = [slot(1, 'e1'), slot(2, null), slot(3, 'e2'), slot(4, null)];
    expect(swapProblem('knockout', twoByes, 2, 4)).toContain('Both places are empty');
    expect(swapProblem('knockout', twoByes, 2, 3)).toContain('nobody in it');
  });
  it('places 2k-1 and 2k are first-round match k, also when a pair of empty places is not shown', () => {
    const slots = [slot(1, 'e1'), slot(2, 'e2'), slot(3, null), slot(4, null), slot(5, 'e3'), slot(6, null), slot(7, 'e4'), slot(8, null)];
    const { columns } = knockoutPreview(slots, detail().entries, [], 'owner');
    const places = [...firstRoundPlaces(slots, columns).values()].map((p) => [p.a.position, p.b.position]);
    expect(places).toEqual([[1, 2], [5, 6], [7, 8]]);
  });
  it('a draft shows its first-round names and byes as buttons, not pressed; the dropdowns stay', () => {
    const html = render(createElement(DrawTab, { detail: detail({ slots: FOUR }) }));
    for (const n of [1, 2, 3, 4]) expect(html).toMatch(new RegExp(`<button[^>]*id="place-${n}"[^>]*aria-pressed="false"[^>]*min-h-tap`));
    expect(html).not.toContain('id="place-5"');
    expect(text(html)).toMatch(/Line 4: Bye/);
    expect(html).toContain('data-tap-to-swap');
    expect(html).toContain('data-swap-places');
    expect(html).not.toContain('role="alertdialog"');
  });
  it('group rows are buttons too; a published draw and a scorer get none', () => {
    const groups = render(createElement(DrawPreview, { detail: detail({ format: 'groups_knockout', slots: GROUPS }) }), ORG);
    expect(groups.match(/aria-pressed="false"/g)).toHaveLength(4);
    expect(text(groups)).toContain('Group B:');
    expect(render(createElement(DrawPreview, { detail: detail({ slots: FOUR, status: 'published' }) }))).not.toContain('aria-pressed');
    expect(render(createElement(DrawPreview, { detail: detail({ slots: FOUR }) }), SCO)).not.toContain('aria-pressed');
  });
});

describe('first-round pairs of one club or district', () => {
  it('are found from the stored places; a pair counts only when both partners share it', () => {
    const entries = [entry(1, { academy: 'Demo Academy', district: 'Salem' }), entry(2, { academy: ' demo academy', district: 'Erode' }), entry(3, { district: 'Karur' }), entry(4, { district: 'Karur' })];
    const slots = [slot(1, 'e1'), slot(2, 'e2'), slot(3, 'e3'), slot(4, 'e4')];
    const shares = firstRoundShares(detail({ entries, slots }));
    expect(shares).toEqual([{ match: 1, club: 'Demo Academy', district: null }, { match: 2, club: null, district: 'Karur' }]);
    expect(shares.map(shareWords)).toEqual(['Same club: Demo Academy.', 'Same district: Karur.']);
    const mixed = entry(1, { academy: 'Demo Academy' });
    mixed.players.push({ ...mixed.players[0]!, id: 'p9', academy: null });
    expect(firstRoundShares(detail({ entries: [mixed, entry(2, { academy: 'Demo Academy' })], slots: [slot(1, 'e1'), slot(2, 'e2')] }))).toEqual([]);
    const t = text(render(createElement(DrawPreview, { detail: detail({ entries, slots }) })));
    expect(t).toContain('2 first-round matches have two sides from the same club or district.');
    expect(t).toContain('Same district: Karur.');
  });
});

describe('making and publishing the draw', () => {
  it('seeds: the BWF number is a note, and more is still allowed', () => {
    expect(seedsNote(20, 4)).toBe('The BWF uses at most 4 seeds for 20 entries.');
    expect(seedsNote(20, 8)).toContain('You can still use more.');
    expect(seedsNote(1, 0)).toBe('');
  });
  it('knockout: districts apart is offered but not ticked, clubs apart is ticked', () => {
    const html = render(createElement(DrawTab, { detail: detail() }));
    const box = (words: string) => html.slice(html.lastIndexOf('<input', html.indexOf(words)), html.indexOf(words));
    expect(box('Keep districts apart')).not.toContain('checked');
    expect(box('Keep players from the same club apart')).toContain('checked');
    expect(text(html)).toContain('The BWF uses at most 2 seeds for 4 entries.');
  });
  it('groups: the stored number is shown and is the default in both forms', () => {
    const matches = [match(1, { roundCode: 'group', groupLabel: 'A' })];
    const draft = render(createElement(DrawTab, { detail: detail({ format: 'groups_knockout', slots: GROUPS, advance: 1 }) }));
    expect(text(draft)).toContain('1 goes through from each group. The knockout is made by itself when the last group result is confirmed.');
    expect(draft).toMatch(/id="draw-advance"[^>]*value="1"/);
    const published = render(createElement(DrawTab, { detail: detail({ format: 'groups_knockout', slots: GROUPS, advance: 1, status: 'published', matches }) }));
    expect(published).toMatch(/id="ko-advance"[^>]*value="1"/);
    // an older draw has no stored number: nothing is claimed, and 2 stays the starting value
    const old = render(createElement(DrawTab, { detail: detail({ format: 'groups_knockout', slots: GROUPS, status: 'published', matches }) }));
    expect(text(old)).not.toContain('made by itself');
    expect(old).toMatch(/id="ko-advance"[^>]*value="2"/);
  });
  it('the button says that publishing locks; the draw number says "same settings"', () => {
    const t = text(render(createElement(DrawTab, { detail: detail({ slots: FOUR }) })));
    expect(t).toContain('Lock and publish the draw');
    expect(t).toContain('with the same settings');
  });
  it('the publish question tells the truth about the website', () => {
    expect(publishReach(true)).toBe('It shows on powersmash.in after the next website update.');
    expect(publishReach(false)).toContain('not on the website until');
  });
});

describe('results', () => {
  it('the notice says what happened to the knockout', () => {
    const none = { created: 0, updated: 0, advanced: [], problems: [] };
    expect(confirmResultNotice({ ...none, knockout: { created: 3 } })).toBe('Result confirmed. The knockout is made: 3 matches.');
    expect(confirmResultNotice({ ...none, knockout: { blocked: 'Group A has a tie.' } })).toBe('Result confirmed. The knockout is not made yet. Group A has a tie.');
    expect(confirmResultNotice({ ...none, knockout: null })).toBe('Result confirmed.');
  });
  it('a knockout that is due points at the Draw tab (not for a scorer)', () => {
    const d = detail({ format: 'groups_knockout', slots: GROUPS, status: 'published', matches: [match(1, { roundCode: 'group', status: 'completed', winnerSide: 'A', confirmed: true })] });
    expect(knockoutStage(d)).toBe('due');
    expect(text(render(createElement(ResultsTab, { detail: d })))).toContain('the knockout is not made yet');
    expect(text(render(createElement(ResultsTab, { detail: d }), SCO))).not.toContain('the knockout is not made yet');
    // it did not happen by itself, so the Draw tab does not promise it any more
    const due = text(render(createElement(DrawTab, { detail: { ...d, draw: { ...d.draw!, advancePerGroup: 1 } } })));
    expect(due).toContain('1 goes through from each group.');
    expect(due).not.toContain('made by itself');
    expect(knockoutStage({ ...d, matches: [...d.matches, match(2, { roundCode: 'F' })] })).toBe('made');
    expect(knockoutStage({ ...d, matches: [match(1, { roundCode: 'group' })] })).toBe('groups');
  });
  it('a tie or a withdrawn qualifier is settled on the Draw tab, with one choice for each open place', () => {
    const level = [match(1), match(2)].map((m, i) => ({ ...m, eventId: 'ev1', roundCode: 'group' as const, groupLabel: 'AB'[i]!, sideA: `e${2 * i + 1}`, sideB: `e${2 * i + 2}`, status: 'completed' as const, winnerSide: 'A' as const, confirmed: true }));
    const d = detail({ format: 'groups_knockout', slots: GROUPS, status: 'published', advance: 1, matches: level });
    const gone = { ...d, entries: d.entries.map((e) => (e.id === 'e1' ? { ...e, status: 'withdrawn' as const } : e)) };
    expect(openKnockoutPlaces(gone, 1)).toEqual([{ group: 'A', place: 1, why: 'withdrawn', options: ['e2'] }]);
    const form = text(render(createElement(DrawTab, { detail: gone })));
    expect(form).toContain('Group A, place 1 (player withdrew)');
    const tie = knockoutLinesFromStandings(new Map([['A', TIED], ['B', TIED]]), 1);
    const words = tie.ok ? '' : tie.reason;
    expect(words).toContain('on the Draw tab');
    expect(confirmResultNotice({ created: 0, updated: 0, advanced: [], problems: [], knockout: { blocked: words } })).toContain('tie for place 1');
  });
  it('links to the live scorer; over a live match the plain "Record result" is gone', () => {
    const waiting = render(createElement(ResultsTab, { detail: detail({ matches: [match(1)] }) }));
    expect(waiting).toMatch(/<a href="#\/scoring\/match\/m1"[^>]*>Score this match<\/a>/);
    const live = render(createElement(ResultsTab, { detail: detail({ matches: [match(1, { status: 'live' })] }) }), SCO);
    expect(text(live)).toContain('Open the live scorer');
    expect(text(live)).toContain('Type the result instead');
    expect(text(live)).not.toContain('Record result');
    expect(scoreHref(match(1, { sideB: null }))).toBeNull();
    expect(scoreHref(match(1, { status: 'completed' }))).toBeNull();
  });
  it('an abandoned match is never offered for confirming and says what to do', () => {
    const t = text(render(createElement(ResultsTab, { detail: detail({ matches: [match(1, { status: 'abandoned' })] }) })));
    expect(t).not.toContain('Confirm result');
    expect(t).toContain('An abandoned match cannot be confirmed');
    expect(t).toContain('Change the result');
  });
});

describe('the video of a match', () => {
  const video = { videoId: ['Ab1', 'Cd2', 'Ef3', 'Gh'].join(''), startSeconds: 90 };
  it('opens at its start time', () => {
    expect(videoHref(video)).toBe(`https://www.youtube.com/watch?v=${video.videoId}&t=90s`);
    expect(videoHref({ ...video, startSeconds: null })).toBe(`https://www.youtube.com/watch?v=${video.videoId}`);
    expect(videoHref({ videoId: 'bad', startSeconds: 5 })).toBeNull();
    expect([clockText(90), clockText(3723)]).toEqual(['1:30', '1:02:03']);
  });
  it('stays hidden for a junior event, an unknown side and a protected or unknown entry', () => {
    expect(videoHiddenReason(detail(), match(1))).toBeNull();
    expect(videoHiddenReason(detail({ junior: true }), match(1))).toContain('junior');
    expect(videoHiddenReason(detail(), match(1, { sideB: null }))).toContain('until both sides are known');
    expect(videoHiddenReason(detail({ entries: [entry(1), entry(2, {}, { isProtected: true })] }), match(1))).toContain('Protected player');
    expect(videoHiddenReason(detail({ entries: [entry(1)] }), match(1))).toContain('Protected player');
  });
  it('is offered to the owner only, also on a confirmed match', () => {
    const d = detail({ matches: [match(1, { status: 'completed', winnerSide: 'A', confirmed: true, video })] });
    expect(text(render(createElement(ResultsTab, { detail: d })))).toContain('Video linked');
    for (const who of [ORG, SCO]) expect(text(render(createElement(ResultsTab, { detail: d }), who))).not.toMatch(/video/i);
    const form = render(createElement(VideoForm, { m: d.matches[0]!, detail: d, onDone: () => undefined }));
    expect(form).toMatch(/target="_blank" rel="noopener noreferrer"/);
    expect(text(form)).toContain('starting at 1:30');
    expect(text(form)).toContain('Paste only Power Smash videos.');
    expect(text(form)).toContain('Remove the video link');
  });
});

describe('entry fees on the entries', () => {
  const entries = [entry(1, {}, { payment: 'paid' }), entry(2, {}, { payment: 'waived' }), entry(3)];
  it('counts and marks what is not paid, for the owner and the organizer', () => {
    expect(unpaidCount(entries)).toBe(1);
    for (const who of [OWNER, ORG]) {
      const html = render(createElement(EntriesTab, { detail: detail({ entries }) }), who);
      const t = text(html);
      expect(t).toContain('1 of 3 entries not paid.');
      expect(t).toContain('Show only entries not paid');
      expect(t).toContain('Fee waived');
      expect(html).toContain('aria-label="Entry fee of Demo Player 1"');
    }
  });
  it('an event without a fee shows nobody as not paid, but a fee taken on the day can still be marked', () => {
    for (const fee of [null, 0]) {
      const t = text(render(createElement(EntriesView, { detail: detail({ entries }), fee })));
      expect(t).toContain('so nobody is shown as not paid.');
      expect(t).not.toMatch(/Not paid|Show only entries not paid|of 3 entries/);
      expect(t).toContain('Mark as paid');
      expect(t).toContain('Fee waived');
    }
    expect(feeSummary(entries, 50000).words).toBe('1 of 3 entries not paid.');
    expect(feeSummary(entries, undefined).noFee).toBe(false);
  });
  it('says that a fee paid through the website is not marked here', () => {
    expect(websiteFeeNote(true)).toContain('under Registrations');
    expect(websiteFeeNote(false)).toContain('ask the owner before you ask a player to pay');
  });
  it('a scorer never sees a payment', () => {
    const t = text(render(createElement(EntriesTab, { detail: detail({ entries }) }), SCO));
    expect(t).not.toMatch(/paid|waive|Entry fee/i);
  });
});

describe('the event form', () => {
  const form = (actor: Actor, fee: { paise: number | null } | null) => {
    const { isJunior: _junior, ...rest } = detail().event;
    return render(createElement(EventForm, { tournamentId: 't1', tournamentName: 'Demo Cup', initial: { ...rest, isJunior: false }, hasEntries: true, fee }), actor);
  };
  it('offers one game to 30 and tells the BWF date', () => {
    const t = text(form(OWNER, null));
    expect(t).toContain('One game to 30');
    expect(t).toMatch(/best of 3 games to 15 from 4 January 2027/);
  });
  it('shows the fee with a link to Registrations to the owner only', () => {
    const html = form(OWNER, { paise: 50000 });
    expect(text(html)).toMatch(/500 for each entry/);
    expect(html).toContain('href="#/registrations"');
    expect(text(form(OWNER, { paise: null }))).toContain('No entry fee is set.');
    expect(form(ORG, null)).not.toContain('data-entry-fee');
  });
});
