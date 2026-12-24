import { describe, expect, it } from 'vitest';
import { computeStandings, differenceText, type StandingResult } from '../../src/lib/competition/public/standings';

const win = (a: string, b: string, games: Array<[number, number]>, status = 'completed'): StandingResult => {
  const won = games.filter(([x, y]) => x > y).length;
  const lost = games.filter(([x, y]) => y > x).length;
  return { a, b, status, winner: won >= lost ? 'A' : 'B', games: games.map(([x, y]) => ({ a: x, b: y })) };
};

const order = (s: ReturnType<typeof computeStandings>) => s.rows.map((r) => `${r.tied ? '=' : ''}${r.position} ${r.entryId}`);

describe('computeStandings', () => {
  it('orders by matches won and counts games and points', () => {
    const s = computeStandings(['p', 'q', 'r'], [win('p', 'q', [[21, 10], [21, 12]]), win('q', 'r', [[21, 19], [21, 18]]), win('p', 'r', [[21, 5], [21, 6]])]);
    expect(order(s)).toEqual(['1 p', '2 q', '3 r']);
    const p = s.rows[0]!;
    expect([p.played, p.won, p.lost, p.gamesWon, p.gamesLost, p.pointsWon, p.pointsLost]).toEqual([2, 2, 0, 4, 0, 84, 33]);
    expect(s.complete).toBe(true);
  });

  it('a circular three-way tie on wins is broken by game difference', () => {
    const s = computeStandings(['q', 'r', 's'], [
      win('q', 'r', [[19, 21], [21, 19], [22, 20]]),
      win('r', 's', [[21, 1], [21, 2]]),
      win('s', 'q', [[21, 19], [21, 19]]),
    ]);
    // a circular three-way tie on one win each: game difference first (r +1, s 0, q -1), then nothing left to break
    expect(order(s)).toEqual(['1 r', '2 s', '3 q']);
  });

  it('three level on wins, two of them still level on games: their own match decides before the points (BWF 16.2.3.1)', () => {
    const s = computeStandings(['q', 'r', 's', 't'], [
      win('q', 'r', [[21, 19], [2, 21], [21, 19]]),
      win('r', 's', [[21, 1], [21, 1]]),
      win('s', 'q', [[21, 19], [19, 21], [21, 19]]),
      win('q', 't', [[21, 19], [19, 21], [21, 19]]),
      win('r', 't', [[21, 1], [1, 21], [21, 19]]),
      win('s', 't', [[21, 19], [21, 19]]),
    ]);
    const row = (id: string) => s.rows.find((x) => x.entryId === id)!;
    const diff = (id: string) => row(id).gamesWon - row(id).gamesLost;
    expect([row('q').won, row('r').won, row('s').won]).toEqual([2, 2, 2]);
    expect([diff('q'), diff('r'), diff('s')]).toEqual([1, 2, 1]);
    // r first on games; q and s level on +1: s beat q, although q has the better points
    expect(row('q').pointsWon - row('q').pointsLost).toBeGreaterThan(row('s').pointsWon - row('s').pointsLost);
    expect(order(s)).toEqual(['1 r', '2 s', '3 q', '4 t']);
  });

  it('a plain two-way tie on wins uses the head-to-head result', () => {
    const s = computeStandings(['a', 'b', 'c', 'd'], [
      win('a', 'c', [[21, 0], [21, 0]]),
      win('b', 'd', [[21, 19], [21, 19]]),
      win('b', 'a', [[21, 19], [21, 19]]),
    ]);
    // b two wins, a one; c and d no wins and never met: both -2 in games, d ahead on points (-4 against -42)
    expect(order(s)).toEqual(['1 b', '2 a', '3 d', '4 c']);
  });

  it('entries that cannot be separated share the position and keep their draw order', () => {
    const s = computeStandings(['x', 'y', 'z'], []);
    expect(order(s)).toEqual(['=1 x', '=1 y', '=1 z']);
    expect(s.complete).toBe(false);
    expect(s.rows.every((r) => r.played === 0)).toBe(true);
  });

  it('a walkover counts as a match won and lost with no games; a retirement counts its games', () => {
    const s = computeStandings(['a', 'b', 'c'], [
      { a: 'a', b: 'b', status: 'walkover', winner: 'B', games: [] },
      { a: 'c', b: 'a', status: 'retired', winner: 'A', games: [{ a: 21, b: 11 }, { a: 6, b: 2, finished: false }] },
    ]);
    const a = s.rows.find((r) => r.entryId === 'a')!;
    expect([a.played, a.won, a.lost, a.gamesWon, a.gamesLost, a.pointsWon, a.pointsLost]).toEqual([2, 0, 2, 0, 1, 13, 27]);
    expect(s.complete).toBe(false);
  });

  it('ignores abandoned results, results with no winner and results against entries outside the group', () => {
    const s = computeStandings(['a', 'b'], [
      { a: 'a', b: 'b', status: 'abandoned', winner: null, games: [{ a: 10, b: 4 }] },
      { a: 'a', b: 'b', status: 'completed', winner: null, games: [] },
      { a: 'a', b: 'zz', status: 'completed', winner: 'A', games: [{ a: 21, b: 0 }] },
    ]);
    expect(s.rows.every((r) => r.played === 0)).toBe(true);
    expect(order(s)).toEqual(['=1 a', '=1 b']);
  });

  it('one entry alone is never complete; differences print with a sign', () => {
    expect(computeStandings(['solo'], []).complete).toBe(false);
    expect([differenceText(5), differenceText(0), differenceText(-3)]).toEqual(['+5', '0', '-3']);
  });
});
