// D-145: a match moved by hand may not double-book a court or a player.
import { describe, expect, it } from 'vitest';
import { manualClash } from '../../src/lib/admin/competition/draw';
import type { CompMatchRow } from '../../src/lib/admin/competition/types';

const m = (id: string, at: string | null, court: string | null, a: string, b: string, status: CompMatchRow['status'] = 'scheduled'): CompMatchRow => ({
  id, eventId: 'ev', roundCode: 'R16', matchNumber: 1, groupLabel: null, sideA: a, sideB: b, scheduledAt: at, courtId: court, status, winnerSide: null, confirmed: false, revision: 1,
});
const players = new Map([['e1', ['p1']], ['e2', ['p2']], ['e3', ['p3']], ['e4', ['p4']], ['e5', ['p1', 'p5']]]);
const say = (x: CompMatchRow) => `match ${x.id}`;
const T = '2026-12-21T04:00:00.000Z';

describe('manualClash (D-145)', () => {
  it('refuses the same court within 30 minutes', () => {
    const r = manualClash({ id: 'new', sideA: 'e3', sideB: 'e4', scheduledAt: T, courtId: 'c1' }, [m('x', '2026-12-21T04:20:00.000Z', 'c1', 'e1', 'e2')], players, say);
    expect(r).toMatchObject({ field: 'courtId', message: expect.stringContaining('match x') });
  });
  it('refuses a player playing elsewhere at the same time, even in a pair', () => {
    const r = manualClash({ id: 'new', sideA: 'e5', sideB: 'e4', scheduledAt: T, courtId: 'c2' }, [m('x', T, 'c1', 'e1', 'e2')], players, say);
    expect(r?.field).toBe('scheduledAt');
  });
  it('allows a different court and other players, 30 minutes apart, itself, and finished or cancelled matches', () => {
    expect(manualClash({ id: 'new', sideA: 'e3', sideB: 'e4', scheduledAt: T, courtId: 'c2' }, [m('x', T, 'c1', 'e1', 'e2')], players, say)).toBeNull();
    expect(manualClash({ id: 'new', sideA: 'e1', sideB: 'e4', scheduledAt: T, courtId: 'c1' }, [m('x', '2026-12-21T04:30:00.000Z', 'c1', 'e1', 'e2')], players, say)).toBeNull();
    expect(manualClash({ id: 'x', sideA: 'e1', sideB: 'e2', scheduledAt: T, courtId: 'c1' }, [m('x', T, 'c1', 'e1', 'e2')], players, say)).toBeNull();
    expect(manualClash({ id: 'new', sideA: 'e1', sideB: 'e4', scheduledAt: T, courtId: 'c1' }, [m('x', T, 'c1', 'e1', 'e2', 'completed'), m('y', T, 'c1', 'e1', 'e2', 'cancelled')], players, say)).toBeNull();
    expect(manualClash({ id: 'new', sideA: 'e1', sideB: 'e4', scheduledAt: null, courtId: 'c1' }, [m('x', T, 'c1', 'e1', 'e2')], players, say)).toBeNull();
  });
});

describe('laterRoundSideProblem (D-148)', () => {
  // 4 lines: match 1 = lines 1-2, match 2 = lines 3-4, final = match 3
  const slots = ['e1', 'e2', 'e3', 'e4'].map((entryId, i) => ({ position: i + 1, entryId, group: null }));
  const row = (id: string, n: number, a: string | null, b: string | null, winner: 'A' | 'B' | null, confirmed: boolean): CompMatchRow =>
    ({ ...m(id, null, null, a ?? '', b ?? ''), sideA: a, sideB: b, matchNumber: n, roundCode: n === 3 ? 'F' : 'SF', winnerSide: winner, confirmed });
  it('accepts confirmed winners and refuses a loser or an unconfirmed winner', async () => {
    const { laterRoundSideProblem } = await import('../../src/lib/admin/competition/draw');
    const ms = [row('m1', 1, 'e1', 'e2', 'A', true), row('m2', 2, 'e3', 'e4', 'B', false), row('m3', 3, 'e1', null, null, false)];
    expect(laterRoundSideProblem({ id: 'm3', matchNumber: 3, sideA: 'e1', sideB: null }, slots, ms)).toBeNull();
    expect(laterRoundSideProblem({ id: 'm3', matchNumber: 3, sideA: 'e2', sideB: null }, slots, ms)).toMatch(/winner/);
    expect(laterRoundSideProblem({ id: 'm3', matchNumber: 3, sideA: 'e1', sideB: 'e4' }, slots, ms)).toMatch(/winner/);
    expect(laterRoundSideProblem({ id: 'm1', matchNumber: 1, sideA: 'e2', sideB: 'e1' }, slots, ms)).toBeNull();
  });
});
