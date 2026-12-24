// Group and round-robin STANDINGS for the public event pages (tournament platform phase 1, docs/TOURNAMENT_PLATFORM_PLAN.md).
// PURE: no I/O, no clock, no randomness. Input: the entries of one group (in draw order) and the CONFIRMED results between them.
//
// Counting:
//  - completed, walkover and retired results count: the winner gets a match won, the other side a match lost. Games and points
//    are added from the recorded games (a walkover has none; in a retirement the unfinished game adds its points but is no one's game).
//  - abandoned results and anything not confirmed count for nobody (the page model passes confirmed results only).
//  - a result between an entry of this group and anyone else is ignored (it belongs to another stage).
// Order (the usual round-robin rule): matches won; then, for two entries level on wins, the match between them; for three or more,
// game difference; if that leaves exactly two level, the match between them; if it leaves three or more, point difference, and again
// the match between two still level (BWF General Competition Regulations 16.2.1 to 16.2.4, D-162). Entries still level after all of
// that SHARE the position ("=2") and keep their draw order: the page never invents a deciding rule (lots are drawn by the referee,
// not by this code). Different from 16.2.5 on purpose: the results of a player who stops are kept as recorded, not deleted.
import type { GameScore, Side } from '../types';

export interface StandingResult {
  /** Entry ids of side A and side B. */
  a: string;
  b: string;
  status: 'completed' | 'walkover' | 'retired' | 'abandoned' | string;
  winner: Side | null;
  /** `finished: false` marks a game cut short (a retirement): its points count, but it is nobody's game. */
  games: readonly (GameScore & { finished?: boolean })[];
}

export interface StandingRow {
  entryId: string;
  /** 1-based; entries that cannot be separated share a position. */
  position: number;
  /** True when another row has the same position. */
  tied: boolean;
  played: number;
  won: number;
  lost: number;
  gamesWon: number;
  gamesLost: number;
  pointsWon: number;
  pointsLost: number;
}

export interface Standings {
  rows: StandingRow[];
  /** Every pair of entries in the group has a decided result: the order is final. */
  complete: boolean;
}

const COUNTS: readonly string[] = ['completed', 'walkover', 'retired'];

/** "+5", "0", "-3": a difference as the standings table prints it. */
export function differenceText(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

export function computeStandings(entryIds: readonly string[], results: readonly StandingResult[]): Standings {
  const ids = [...new Set(entryIds)];
  const inGroup = new Set(ids);
  const order = new Map(ids.map((id, i) => [id, i]));
  const rows = new Map<string, StandingRow>(
    ids.map((id) => [id, { entryId: id, position: 0, tied: false, played: 0, won: 0, lost: 0, gamesWon: 0, gamesLost: 0, pointsWon: 0, pointsLost: 0 }]),
  );
  const pairKey = (x: string, y: string): string => (x < y ? `${x}|${y}` : `${y}|${x}`);
  /** pair -> the winner's entry id (of two counted results of one pair the latest decides here; the table still counts both, and no screen stores a second one). */
  const headToHead = new Map<string, string>();

  for (const r of results) {
    if (!inGroup.has(r.a) || !inGroup.has(r.b) || r.a === r.b) continue;
    if (!COUNTS.includes(r.status) || (r.winner !== 'A' && r.winner !== 'B')) continue;
    const a = rows.get(r.a)!;
    const b = rows.get(r.b)!;
    const winner = r.winner === 'A' ? a : b;
    const loser = r.winner === 'A' ? b : a;
    a.played += 1;
    b.played += 1;
    winner.won += 1;
    loser.lost += 1;
    for (const g of r.games) {
      if (!Number.isFinite(g.a) || !Number.isFinite(g.b)) continue;
      a.pointsWon += g.a;
      a.pointsLost += g.b;
      b.pointsWon += g.b;
      b.pointsLost += g.a;
      if (g.finished === false) continue;
      if (g.a > g.b) {
        a.gamesWon += 1;
        b.gamesLost += 1;
      } else if (g.b > g.a) {
        b.gamesWon += 1;
        a.gamesLost += 1;
      }
    }
    headToHead.set(pairKey(r.a, r.b), winner.entryId);
  }

  const gameDiff = (id: string): number => rows.get(id)!.gamesWon - rows.get(id)!.gamesLost;
  const pointDiff = (id: string): number => rows.get(id)!.pointsWon - rows.get(id)!.pointsLost;
  const byDraw = (x: string, y: string): number => order.get(x)! - order.get(y)!;

  /** Split a list (already in draw order) into runs of equal key, best key first. */
  const splitBy = (list: string[], key: (id: string) => number[]): string[][] => {
    const sorted = [...list].sort((x, y) => {
      const kx = key(x);
      const ky = key(y);
      for (let i = 0; i < kx.length; i += 1) if (kx[i] !== ky[i]) return ky[i]! - kx[i]!;
      return byDraw(x, y);
    });
    const out: string[][] = [];
    for (const id of sorted) {
      const last = out[out.length - 1];
      if (last && key(last[0]!).every((v, i) => v === key(id)[i])) last.push(id);
      else out.push([id]);
    }
    return out;
  };

  /** Two entries level: the match between them decides, when it was played; otherwise they stay level. */
  const twoWay = (pair: string[]): string[][] => {
    const w = headToHead.get(pairKey(pair[0]!, pair[1]!));
    if (w === undefined) return [pair];
    return [[w], [pair.find((id) => id !== w)!]];
  };

  /** Two level: their match; while it is not played yet, game and then point difference. */
  const pairLevel = (pair: string[]): string[][] => {
    const h = twoWay(pair);
    return h.length === 2 ? h : splitBy(pair, (id) => [gameDiff(id), pointDiff(id)]);
  };

  const resolve = (tie: string[]): string[][] => {
    if (tie.length === 1) return [tie];
    if (tie.length === 2) return pairLevel(tie);
    return splitBy(tie, (id) => [gameDiff(id)]).flatMap((sub) => {
      if (sub.length === 1) return [sub];
      if (sub.length === 2) return pairLevel(sub);
      return splitBy(sub, (id) => [pointDiff(id)]).flatMap((s) => (s.length === 2 ? twoWay(s) : [s]));
    });
  };

  const ranked = splitBy(ids, (id) => [rows.get(id)!.won]).flatMap(resolve);
  const out: StandingRow[] = [];
  let position = 1;
  for (const tier of ranked) {
    for (const id of [...tier].sort(byDraw)) out.push({ ...rows.get(id)!, position, tied: tier.length > 1 });
    position += tier.length;
  }

  const needed = (ids.length * (ids.length - 1)) / 2;
  const decidedPairs = [...headToHead.keys()].length;
  return { rows: out, complete: ids.length > 1 && decidedPairs >= needed };
}
