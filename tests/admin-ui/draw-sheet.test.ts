// D-156: the draw sheet, the tournament-wide order of play, group sizes and "Save and confirm" (memory store, fictional seed only).
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DrawSheetView } from '../../src/admin/screens/competition/DrawSheet';
import { OrderOfPlayView } from '../../src/admin/screens/competition/OrderOfPlay';
import { compHash, filterPlay, groupSizesText, NO_PLAY_FILTER, orderOfPlay, parseCompHash, playChoices, sheetBracket, sheetGroups, sheetParts, suggestedGroups } from '../../src/admin/screens/competition/logic';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import type { BracketColumn } from '../../src/components/competition/helpers';
import { maskForScorer } from '../../src/lib/admin/accounts/scoped-store';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import type { CompetitionEventDetail, CompetitionMatchDto } from '../../src/lib/admin/competition/types';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import type { StoreResult } from '../../src/lib/admin/types';

const ACTOR = { userId: 'preview-owner', role: 'owner' as const };
const R = 'demo reason';
const ok = <T>(r: StoreResult<T>): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.errors)}`);
  return r.data;
};
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

async function setup() {
  let n = 0;
  const client = new MemoryAdminStore({ now: () => new Date('2026-10-22T10:00:00.000Z'), newId: () => `90000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, randomSeed: () => 99 });
  const ctx: AdminCtx = { client, actor: ACTOR, mode: 'preview', notify: () => undefined, check: ((r: StoreResult<unknown>) => r.ok) as AdminCtx['check'], signOut: () => undefined, version: 0, bump: () => undefined };
  const render = (el: ReactElement) => renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
  const publish = async (eventId: string) => {
    const made = ok(await client.competitionGenerateDraw(ACTOR, { eventId, seed: 42, separateClubs: false, seeds: 0, reason: R }));
    ok(await client.competitionPublishDraw(ACTOR, { eventId, drawId: made.drawId, reason: R }));
  };
  const event = async (eventId: string) => ok(await client.competitionEvent({ eventId }, ACTOR));
  return { client, render, publish, event };
}
/** The event with a club on every player (the store itself gives clubs to adults only). */
const withClubs = (d: CompetitionEventDetail): CompetitionEventDetail => ({ ...d, entries: d.entries.map((e) => ({ ...e, players: e.players.map((p) => ({ ...p, academy: 'Demo Feather Club' })) })) });

describe('addresses', () => {
  it('the two new pages survive a round trip', () => {
    for (const v of [{ view: 'sheet', eventId: 'abc-1' }, { view: 'order', tournamentId: 'abc-2' }] as const) expect(parseCompHash(compHash(v))).toEqual(v);
  });
});

describe('group sizes', () => {
  it('suggests groups of 3 or 4', () => {
    for (let n = 6; n <= 64; n += 1) {
      const g = suggestedGroups(n);
      expect(Math.floor(n / g), `${n}`).toBeGreaterThanOrEqual(3);
      expect(Math.ceil(n / g), `${n}`).toBeLessThanOrEqual(4);
    }
    expect(groupSizesText(12, 3)).toBe('3 groups of 4');
    expect(groupSizesText(10, 3)).toBe('1 group of 4 and 2 groups of 3');
    expect(groupSizesText(3, 2)).toBe('');
    expect(groupSizesText(8, Number.NaN)).toBe('');
  });
});

describe('sheetParts', () => {
  const columns = (first: number): BracketColumn[] => {
    const out: BracketColumn[] = [];
    for (let n = first, r = 0; n >= 1; n /= 2, r += 1) out.push({ code: `r${r}`, label: `r${r}`, matches: Array.from({ length: n }, (_, i) => ({ id: `${r}-${i}`, a: { kind: 'tbd' }, b: { kind: 'tbd' } })) });
    return out;
  };
  it('keeps a draw of 32 on one sheet and cuts 128 into four parts and the last rounds, every match once', () => {
    expect(sheetParts(columns(16))).toHaveLength(1);
    const parts = sheetParts(columns(64));
    expect(parts.map((p) => p.title)).toEqual(['Part 1 of 4', 'Part 2 of 4', 'Part 3 of 4', 'Part 4 of 4', 'Last rounds']);
    const ids = parts.flatMap((p) => p.columns.flatMap((c) => c.matches.map((m) => m.id)));
    expect(ids).toHaveLength(127);
    expect(new Set(ids).size).toBe(127);
    expect(parts[1]!.columns.map((c) => c.matches[0]!.id)).toEqual(['0-16', '1-8', '2-4', '3-2', '4-1']);
    expect(sheetParts([])).toEqual([]);
  });
  it('halves the matches on a sheet when a pair or a club needs a second line, so no name is cut off', () => {
    const pair = columns(16);
    pair[0]!.matches[3]!.a = { kind: 'entry', players: [{ name: 'Demo Longfirst Mocksur', protected: false }, { name: 'Sample Partner Name', protected: false }] };
    expect(sheetParts(pair).map((p) => p.title)).toEqual(['Part 1 of 2', 'Part 2 of 2', 'Last rounds']);
    pair[0]!.matches[3]!.a = { kind: 'entry', players: [{ name: 'Demo Short', protected: false }] };
    expect(sheetParts(pair)).toHaveLength(1);
  });
});

describe('draw sheet', () => {
  it('knockout: names, clubs, match numbers; an unconfirmed winner is never on the sheet', async () => {
    const { client, render, publish, event } = await setup();
    await publish(COMP_SEED.eventMs);
    let d = await event(COMP_SEED.eventMs);
    const html = text(render(createElement(DrawSheetView, { detail: withClubs(d), initialMode: 'owner' })));
    expect(html).toContain('Print the draw sheet');
    expect(html).toContain('Match 1');
    expect(html).toContain('Demo Feather Club');
    const m = d.matches.find((x) => x.sideA && x.sideB)!;
    const saved = ok(await client.competitionRecordResult(ACTOR, { matchId: m.id, expectedRevision: m.revision, status: 'completed', games: [{ a: 21, b: 10 }, { a: 21, b: 12 }], walkoverWinner: null, retiringSide: null, reason: R }));
    d = await event(COMP_SEED.eventMs);
    const winners = () => sheetBracket(d, 'owner').flatMap((c) => c.matches).filter((x) => x.winner);
    expect(winners()).toHaveLength(0);
    // the revision a save returns is the one a confirm needs ("Save and confirm" relies on it), and the winner then moves on
    const c = ok(await client.competitionConfirmResult(ACTOR, { matchId: m.id, expectedRevision: saved.revision, reason: R }));
    expect(c.advanced).toHaveLength(1);
    d = await event(COMP_SEED.eventMs);
    expect(winners()).toHaveLength(1);
  });

  it('starts with the website names: a protected player has no name and no club', async () => {
    const { render, publish, event } = await setup();
    await publish(COMP_SEED.eventWs);
    const d = withClubs(await event(COMP_SEED.eventWs));
    const hidden = d.entries.filter((e) => e.isProtected);
    expect(hidden.length).toBeGreaterThan(0);
    const html = text(render(createElement(DrawSheetView, { detail: d })));
    for (const p of hidden.flatMap((e) => e.players)) expect(html).not.toContain(p.displayName);
    for (const g of sheetGroups(d, 'public')) for (const r of g.rows) if (hidden.some((e) => e.id === r.entryId)) expect([r.name, r.club]).toEqual(['Protected player', '']);
    expect(text(render(createElement(DrawSheetView, { detail: d, initialMode: 'owner' })))).toContain('For officials only');
  });

  it('a league table shows each score from its own row and the place once a result is confirmed', async () => {
    const { client, publish, event } = await setup();
    await publish(COMP_SEED.eventWs);
    let d = await event(COMP_SEED.eventWs);
    expect(sheetGroups(d, 'owner')[0]!.rows.every((r) => r.position === '')).toBe(true);
    const m = d.matches[0]!;
    const s = ok(await client.competitionRecordResult(ACTOR, { matchId: m.id, expectedRevision: m.revision, status: 'completed', games: [{ a: 21, b: 10 }, { a: 21, b: 12 }], walkoverWinner: null, retiringSide: null, reason: R }));
    ok(await client.competitionConfirmResult(ACTOR, { matchId: m.id, expectedRevision: s.revision, reason: R }));
    d = await event(COMP_SEED.eventWs);
    const rows = sheetGroups(d, 'owner')[0]!.rows;
    const ia = rows.findIndex((r) => r.entryId === m.sideA);
    const ib = rows.findIndex((r) => r.entryId === m.sideB);
    expect(rows[ia]!.cells[ib]).toMatch(/^21\D+10.*21\D+12$/);
    expect(rows[ib]!.cells[ia]).toMatch(/^10\D+21.*12\D+21$/);
    expect(rows[ia]!.cells[ia]).toBeNull();
    expect(rows[ia]).toMatchObject({ won: 1, games: '+2', points: '+20', position: '1' });
  });

  it('a scorer never receives the club of a masked player', async () => {
    const { event } = await setup();
    const masked = maskForScorer(withClubs(await event(COMP_SEED.eventWs)));
    for (const p of masked.entries.flatMap((e) => e.players)) if (p.displayName === 'Protected player') expect(p.academy).toBeNull();
    expect(masked.entries.flatMap((e) => e.players).some((p) => p.displayName === 'Protected player')).toBe(true);
  });
});

describe('order of play', () => {
  async function two() {
    const s = await setup();
    await s.publish(COMP_SEED.eventMs);
    await s.publish(COMP_SEED.eventWs);
    return { ...s, ms: await s.event(COMP_SEED.eventMs), ws: await s.event(COMP_SEED.eventWs) };
  }
  const change = (d: CompetitionEventDetail, i: number, c: Partial<CompetitionMatchDto>): CompetitionEventDetail => ({ ...d, matches: d.matches.map((m, j) => (j === i ? { ...m, ...c } : m)) });
  const at = '2026-11-14T04:00:00.000Z';

  it('sorts by time, filters by event, round, court and status', async () => {
    const { ms, ws, render } = await two();
    const timed = change(change(ws, 0, { scheduledAt: at, courtId: 'c1', courtLabel: 'Court 1' }), 1, { status: 'live' });
    const rows = orderOfPlay([ms, timed]);
    expect(rows).toHaveLength(ms.matches.length + ws.matches.length);
    expect(rows[0]).toMatchObject({ id: ws.matches[0]!.id, day: '2026-11-14', court: 'Court 1' });
    expect(filterPlay(rows, { ...NO_PLAY_FILTER, eventId: ms.event.id })).toHaveLength(ms.matches.length);
    expect(filterPlay(rows, { ...NO_PLAY_FILTER, state: 'live' }).map((r) => r.id)).toEqual([ws.matches[1]!.id]);
    expect(filterPlay(rows, { ...NO_PLAY_FILTER, court: 'Court 1' })).toHaveLength(1);
    expect(filterPlay(rows, { ...NO_PLAY_FILTER, round: 'Final' })).toHaveLength(1);
    const choices = playChoices(rows);
    expect(choices.rounds.at(-1)).toBe('Final');
    expect(choices.courts).toEqual(['Court 1', 'No court']);
    const html = render(createElement(OrderOfPlayView, { name: 'Demo Open Cup', events: [ms, timed] }));
    for (const id of ['play-event', 'play-round', 'play-court', 'play-state']) expect(html).toContain(`for="${id}"`);
  });

  it('marks a court or a player booked twice, across events, and only while the matches are open', async () => {
    const { ms, ws } = await two();
    const a = change(ms, 0, { scheduledAt: at, courtId: 'c1', courtLabel: 'Court 1' });
    const sameCourt = change(ws, 0, { scheduledAt: '2026-11-14T04:10:00.000Z', courtId: 'c1', courtLabel: 'Court 1' });
    expect(orderOfPlay([a, sameCourt]).filter((r) => r.clash).map((r) => r.id).sort()).toEqual([ms.matches[0]!.id, ws.matches[0]!.id].sort());
    const other = change(ws, 0, { scheduledAt: at, courtId: 'c2', courtLabel: 'Court 2' });
    expect(orderOfPlay([a, other]).some((r) => r.clash)).toBe(false);
    // the same person entered in both events
    const person = ms.entries.find((e) => e.id === ms.matches[0]!.sideA)!.players[0]!;
    const shared = { ...other, entries: other.entries.map((e) => (e.id === ws.matches[0]!.sideA ? { ...e, players: [person] } : e)) };
    expect(orderOfPlay([a, shared]).filter((r) => r.clash)).toHaveLength(2);
    expect(orderOfPlay([change(a, 0, { status: 'completed' }), shared]).some((r) => r.clash)).toBe(false);
    expect(orderOfPlay([a, change(other, 0, { scheduledAt: '2026-11-14T04:30:00.000Z', courtId: 'c1' })]).some((r) => r.clash)).toBe(false);
  });
});
