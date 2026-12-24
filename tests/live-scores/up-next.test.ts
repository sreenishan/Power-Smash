// "Up next" on every court (D-159): from the public views' rows and from the page model. Fictional names only.
import { describe, expect, it } from 'vitest';
import { COMPETITION_VIEW_COLUMNS } from '../../src/lib/competition/db';
import { buildCompetitionSite, eventTitle } from '../../src/lib/competition/public/model';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { eventTitleText } from '../../src/lib/live-scores/public';
import { compareCourts, NEXT_EVENT_COLUMNS, NEXT_MATCH_COLUMNS, upNextFromItems, upNextFromRows } from '../../src/lib/live-scores/up-next';
import { EVENT, nextEvent, nextMatch, uuid } from './fixtures';

const TODAY = '2026-11-07';

describe('the columns read', () => {
  it('are part of the two public views and hold no slug and no private column', () => {
    for (const c of NEXT_EVENT_COLUMNS) expect(COMPETITION_VIEW_COLUMNS.public_competition_events).toContain(c);
    for (const c of NEXT_MATCH_COLUMNS) expect(COMPETITION_VIEW_COLUMNS.public_competition_matches).toContain(c);
    expect([...NEXT_MATCH_COLUMNS].some((c) => /slug|phone|email|winner/.test(c))).toBe(false);
  });
});

describe('upNextFromRows', () => {
  it('gives ready text: court, India time, event and round, both sides', () => {
    expect(upNextFromRows([nextEvent()], [nextMatch()], TODAY)).toEqual([
      { id: uuid(1), court: 'Court 2', when: '10:30 am IST', today: true, title: "Men's singles · Quarter-final", sideA: 'Demo Arun', sideB: 'Demo Bala' },
    ]);
  });
  it('another day carries its date; a day before today, no time or a played status is not next', () => {
    const rows = [
      nextMatch({ id: uuid(2), scheduled_at: '2026-11-08T05:00:00+00:00' }),
      nextMatch({ id: uuid(3), scheduled_at: '2026-11-06T05:00:00+00:00' }),
      nextMatch({ id: uuid(4), scheduled_at: null }),
      ...['live', 'completed', 'awaiting_result', 'cancelled', 'postponed'].map((status, i) => nextMatch({ id: uuid(10 + i), status })),
    ];
    const out = upNextFromRows([nextEvent()], rows, TODAY);
    expect(out.map((n) => n.id)).toEqual([uuid(2)]);
    expect(out[0]).toMatchObject({ today: false });
    expect(out[0]!.when).toMatch(/8 Nov/);
  });
  it('three per court in time order, courts in natural order, the unknown court last', () => {
    const rows = [
      nextMatch({ id: uuid(9), court_label: null }),
      nextMatch({ id: uuid(8), court_label: '10' }),
      ...[4, 3, 2, 1].map((n) => nextMatch({ id: uuid(n), court_label: '2', scheduled_at: `2026-11-07T0${n + 4}:00:00+00:00` })),
    ];
    const out = upNextFromRows([nextEvent()], rows, TODAY);
    expect(out.map((n) => [n.court, n.id])).toEqual([['Court 2', uuid(1)], ['Court 2', uuid(2)], ['Court 2', uuid(3)], ['Court 10', uuid(8)], ['Court to be confirmed', uuid(9)]]);
    expect(['Court to be confirmed', 'Court 10', 'Centre court', 'Court 9'].sort(compareCourts)).toEqual(['Centre court', 'Court 9', 'Court 10', 'Court to be confirmed']);
  });
  it('names nobody protected, even when a name slipped through the view', () => {
    const one = (event: object, match: object) => JSON.stringify(upNextFromRows([nextEvent(event)], [nextMatch(match)], TODAY));
    for (const [e, m] of [
      [{}, { side_a_protected: true, side_b_protected: null }],
      [{}, { side_a_protected: undefined, side_b_protected: 'false' }],
      [{ is_junior: true }, {}],
      [{ is_junior: null }, {}],
      [{ category: 'BS' }, {}],
      [{ age_group: 'U15' }, {}],
    ] as const) {
      const text = one(e, m);
      expect(text).toContain('Protected player');
      expect(text).not.toMatch(/Demo (Arun|Bala)/);
    }
    // a pair with one protected player is masked as a whole
    expect(one({ category: 'MD' }, { side_a_player2_name: null, side_b_player2_name: 'Demo Chitra' })).toContain('"sideA":"Protected player / Protected player","sideB":"Demo Bala / Demo Chitra"');
  });
  it('a side not known yet reads "To be decided", never "Protected player"', () => {
    expect(upNextFromRows([nextEvent()], [nextMatch({ side_b_entry: null, side_b_player1_name: null })], TODAY)[0]).toMatchObject({ sideA: 'Demo Arun', sideB: 'To be decided' });
  });
  it('leaves out a match of an event that was not read, and rows that do not fit', () => {
    expect(upNextFromRows([], [nextMatch()], TODAY)).toEqual([]);
    expect(upNextFromRows([nextEvent({ id: 'x' }), null, 3], [nextMatch()], TODAY)).toEqual([]);
    expect(upNextFromRows([nextEvent()], [null, 'x', nextMatch({ id: 'x' }), nextMatch({ round_code: 4 }), nextMatch({ event_id: `${EVENT}0` })], TODAY)).toEqual([]);
  });
});

describe('upNextFromItems (the printed page)', () => {
  const site = buildCompetitionSite(seedCompetitionData(), { source: 'seed' });
  const t = site.tournaments.find((x) => x.slug === 'sample-city-open-2026')!;
  it('prints the day with the time, so a page read tomorrow is not wrong', () => {
    const out = upNextFromItems(t.matches, '2026-11-07');
    const final = out.find((n) => n.id === 'cm-ms-f')!;
    expect(final).toMatchObject({ court: 'Centre court', title: "Men's singles · Final", sideB: 'To be decided', today: false });
    expect(final.when).toMatch(/8 Nov/);
    // the junior match is listed without a name; the untimed one is not "next"
    expect(out.find((n) => n.id === 'cm-bs-sf2')).toMatchObject({ sideA: 'Protected player', sideB: 'Protected player' });
    expect(out.some((n) => n.id === 'cm-xd-3')).toBe(false);
  });
  it('matches of days before the snapshot are not next', () => {
    expect(upNextFromItems(t.matches, '2026-11-09')).toEqual([]);
  });
});

describe('the event words', () => {
  it('are the same as on the event page', () => {
    for (const [c, a] of [['MS', null], ['XD', 'open'], ['BS', 'U15'], ['MD', '35+'], ['GS', 'sub_junior']] as const) expect(eventTitleText(c, a)).toBe(eventTitle(c, a));
  });
});
