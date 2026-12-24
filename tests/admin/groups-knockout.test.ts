// D-150: the knockout after the groups, made from the final group standings; winners then move on by themselves. Fictional names.
import { describe, expect, it } from 'vitest';
import { knockoutLinesFromStandings, storedKnockoutLines } from '../../src/lib/admin/competition/draw';
import type { CompMatchRow } from '../../src/lib/admin/competition/types';
import { sheetBracket, sheetGroups } from '../../src/admin/screens/competition/logic';
import { computeStandings } from '../../src/lib/competition/public/standings';
import { MemoryAdminStore, SEED } from '../../src/lib/admin/memory-store';
import { makeHandler, makeKeys, NOW, req, signToken } from './_helpers';

const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; data?: any; errors?: Record<string, string> };

async function setup() {
  const keys = await makeKeys();
  const store = new MemoryAdminStore({ now: () => NOW, randomSeed: () => 77 });
  const h = makeHandler(keys, {}, store);
  const token = await signToken(keys);
  return { call: async (action: string, body: unknown = {}) => json(await h.handle(req(action, token, body), action)) };
}

describe('knockoutLinesFromStandings (pure)', () => {
  it('puts group winners on the top lines and refuses unfinished groups and ties at the cut', () => {
    const win = (a: string, b: string) => ({ a, b, status: 'completed', winner: 'A' as const, games: [{ a: 21, b: 10 }, { a: 21, b: 10 }] });
    const A = computeStandings(['a1', 'a2', 'a3'], [win('a1', 'a2'), win('a1', 'a3'), win('a2', 'a3')]);
    const B = computeStandings(['b1', 'b2', 'b3'], [win('b1', 'b2'), win('b1', 'b3'), win('b2', 'b3')]);
    const r = knockoutLinesFromStandings(new Map([['A', A], ['B', B]]), 2);
    expect(r).toEqual({ ok: true, lines: ['a1', 'b2', 'b1', 'a2'] });
    const open = computeStandings(['b1', 'b2', 'b3'], [win('b1', 'b2')]);
    expect(knockoutLinesFromStandings(new Map([['A', A], ['B', open]]), 2)).toMatchObject({ ok: false, reason: expect.stringContaining('Group B is not finished') });
    const tied = computeStandings(['c1', 'c2', 'c3'], [win('c1', 'c2'), win('c2', 'c3'), win('c3', 'c1')]);
    expect(knockoutLinesFromStandings(new Map([['A', A], ['B', tied]]), 2)).toMatchObject({ ok: false, reason: expect.stringContaining('tie') });
  });
  it('reads the lines back from stored matches, byes included', () => {
    const row = (n: number, round: CompMatchRow['roundCode'], a: string | null, b: string | null): CompMatchRow => ({ id: `m${n}`, eventId: 'e', roundCode: round, matchNumber: n, groupLabel: null, sideA: a, sideB: b, scheduledAt: null, courtId: null, status: 'scheduled', winnerSide: null, confirmed: false, revision: 1 });
    // 6 group matches, then an 8-line knockout with byes on lines 2 and 8 (match 1 and match 4 have no row)
    const ko = [row(8, 'QF', 'x3', 'x4'), row(9, 'QF', 'x5', 'x6'), row(11, 'SF', 'x1', null), row(12, 'SF', null, 'x7'), row(13, 'F', null, null)];
    expect(storedKnockoutLines(6, ko)).toEqual(['x1', 'BYE', 'x3', 'x4', 'x5', 'x6', 'x7', 'BYE'].map((x) => (x === 'BYE' ? expect.anything() : x)));
    expect(storedKnockoutLines(6, [])).toBeNull();
  });
});

describe('make the knockout (D-150, through the handler)', () => {
  it('groups -> standings -> knockout -> the winner reaches the final', async () => {
    const s = await setup();
    const ev = await s.call('competition.saveEvent', { id: null, tournamentId: SEED.t1, category: 'MD', ageGroup: null, format: 'groups_knockout', ruleset: { gamesToWin: 2, pointsToWin: 21, winBy: 2, pointCap: 30, intervalAt: 11, changeEndsInDecidingGameAt: 11 }, capacity: 16, status: 'open', reason: 'demo event' });
    expect(ev.ok).toBe(true);
    const eventId = ev.data.id as string;
    const names = ['Asha Kumar', 'Bala Murugan', 'Chitra Devi', 'Deepa Raj', 'Ezhil Arasu', 'Farid Khan', 'Gita Nair', 'Hari Prasad', 'Indu Mala', 'Jaya Rani', 'Kumar Vel', 'Lata Sri'];
    const ids: string[] = [];
    for (const n of names) {
      const p = await s.call('competition.createPlayer', { tournamentId: SEED.t1, name: `Demo ${n}`, reason: 'demo player' });
      expect(p.ok).toBe(true);
      ids.push(p.data.id);
    }
    for (let i = 0; i < ids.length; i += 2) {
      expect((await s.call('competition.addEntry', { eventId, players: [ids[i], ids[i + 1]], seed: null, status: 'confirmed', reason: 'demo entry' })).ok).toBe(true);
    }
    const draw = await s.call('competition.generateDraw', { eventId, seed: 9, separateClubs: false, seeds: 0, groupCount: 2, advancePerGroup: 2, reason: 'demo draw' });
    expect(draw.ok).toBe(true);
    expect((await s.call('competition.publishDraw', { eventId, drawId: draw.data.drawId, reason: 'demo publish' })).ok).toBe(true);

    const early = await s.call('competition.makeKnockout', { eventId, advancePerGroup: 2, reason: 'demo knockout' });
    expect(early).toMatchObject({ ok: false, errors: { form: expect.stringContaining('no confirmed result') } });

    // play every match: the entry added earlier always wins (a clear order, no ties)
    const strength = new Map<string, number>(((await s.call('competition.event', { eventId })).data.entries as { id: string }[]).map((e, i) => [e.id, i]));
    const play = async (matchId: string) => {
      const m = (await s.call('competition.event', { eventId })).data.matches.find((x: { id: string }) => x.id === matchId);
      const aWins = (strength.get(m.sideA) ?? 0) < (strength.get(m.sideB) ?? 0);
      const games = aWins ? [{ a: 21, b: 10 }, { a: 21, b: 12 }] : [{ a: 10, b: 21 }, { a: 12, b: 21 }];
      const rec = await s.call('competition.recordResult', { matchId, expectedRevision: m.revision, status: 'completed', games, walkoverWinner: null, retiringSide: null, reason: 'demo result' });
      expect(rec.ok).toBe(true);
      return s.call('competition.confirmResult', { matchId, expectedRevision: rec.data.revision, reason: 'demo confirm' });
    };
    let detail = (await s.call('competition.event', { eventId })).data;
    expect(detail.draw.advancePerGroup).toBe(2);
    const groupMatches = detail.matches.filter((x: { roundCode: string }) => x.roundCode === 'group');
    const made: unknown[] = [];
    for (const m of groupMatches) {
      const r = await play(m.id);
      expect(r.ok).toBe(true);
      made.push(r.data.knockout);
    }
    // D-161: only the last confirmed group result makes the knockout, by itself
    expect(made).toEqual([...groupMatches.slice(1).map(() => null), { created: 3 }]);
    expect((await s.call('competition.makeKnockout', { eventId, advancePerGroup: 2, reason: 'demo knockout' })).ok).toBe(false);

    detail = (await s.call('competition.event', { eventId })).data;
    const ko = detail.matches.filter((x: { roundCode: string }) => x.roundCode !== 'group');
    expect(ko.map((m: { roundCode: string }) => m.roundCode).sort()).toEqual(['F', 'SF', 'SF']);
    const semis = ko.filter((m: { roundCode: string }) => m.roundCode === 'SF');
    for (const m of semis) expect(m.sideA && m.sideB).toBeTruthy();
    for (const m of semis) expect((await play(m.id)).ok).toBe(true);
    detail = (await s.call('competition.event', { eventId })).data;
    const final = detail.matches.find((x: { roundCode: string }) => x.roundCode === 'F');
    const semiWinners = semis.map((m: { sideA: string; sideB: string }) => ((strength.get(m.sideA) ?? 0) < (strength.get(m.sideB) ?? 0) ? m.sideA : m.sideB));
    expect([final.sideA, final.sideB].sort()).toEqual(semiWinners.sort());

    // D-156: the draw sheet of the same event: both groups as full tables, then the knockout with its own match numbers
    const groups = sheetGroups(detail, 'owner');
    expect(groups.map((g) => [g.label, g.rows.length])).toEqual([['Group A', 3], ['Group B', 3]]);
    expect(groups[0]!.rows.map((r) => r.position).sort()).toEqual(['1', '2', '3']);
    const sheet = sheetBracket(detail, 'owner');
    expect(sheet.map((c) => c.matches.length)).toEqual([2, 1]);
    expect(sheet[0]!.matches.every((m) => m.winner)).toBe(true);
    expect(sheet[1]!.matches[0]).toMatchObject({ matchNumber: final.matchNumber, a: { kind: 'entry' }, b: { kind: 'entry' } });
  });
});
