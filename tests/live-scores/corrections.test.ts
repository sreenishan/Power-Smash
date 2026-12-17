// Score corrections (0026, D-130): the TypeScript mirror of app.competition_live_correct and the replay over effective entries.
// Fictional matches only.
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULESET, isGameOver, startMatch } from '../../src/lib/competition/scoring';
import {
  applyTracked,
  correctedRallies,
  replayScoreEvents,
  stateFromSnapshot,
  trackedFromSnapshot,
  type ScoreEventRow,
} from '../../src/lib/live-scores/replay';
import { newModel, enqueue, shownState, abilities } from '../../src/admin/screens/scoring/logic';
import type { LiveConsoleDto } from '../../src/lib/admin/live-scoring/types';

let seq = 0;
const at = '2026-12-17T04:30:00.000Z';
const ev = (kind: ScoreEventRow['kind'], side: ScoreEventRow['side'] = null, pts?: [number, number]): ScoreEventRow => ({
  seq: ++seq,
  kind,
  side,
  recordedAt: at,
  pointsA: pts ? pts[0] : null,
  pointsB: pts ? pts[1] : null,
});
const rallies = (sides: string) => [...sides].map((s) => ev('rally', s as 'A' | 'B'));
const reset = () => {
  seq = 0;
};
const replay = (log: ScoreEventRow[]) => {
  const r = replayScoreEvents(log, DEFAULT_RULESET);
  if (!r.ok) throw new Error(`refused at ${r.seq}: ${r.reasons.join(' ')}`);
  return r.snapshot;
};

describe('a correction sets the current game only', () => {
  it('replaces the current game and keeps finished games', () => {
    reset();
    const s = replay([...rallies('A'.repeat(21)), ...rallies('BBA'), ev('correction', 'B', [10, 12])]);
    expect(s).toMatchObject({ games: [{ a: 21, b: 0 }], gameNumber: 2, pointsA: 10, pointsB: 12, server: 'B', gamesA: 1, entries: 25, entryKinds: 'r'.repeat(24) + 'c' });
  });

  it('the named server is the one who won the last rally', () => {
    reset();
    expect(replay([ev('correction', 'A', [5, 9])])).toMatchObject({ pointsA: 5, pointsB: 9, server: 'A' });
    reset();
    expect(replay([ev('correction', 'B', [5, 9])])).toMatchObject({ pointsA: 5, pointsB: 9, server: 'B' });
  });

  it('play continues normally after a correction (setting at 20-20, cap at 30)', () => {
    reset();
    const s = replay([ev('correction', 'A', [29, 29]), ...rallies('B')]);
    expect(s).toMatchObject({ games: [{ a: 29, b: 30 }], gamesB: 1, gameNumber: 2, server: 'B' });
    reset();
    expect(replay([ev('correction', 'A', [20, 20]), ...rallies('A')])).toMatchObject({ pointsA: 21, pointsB: 20, gameNumber: 1 });
  });

  it('undo takes back the whole correction, then single points again', () => {
    reset();
    const s = replay([...rallies('AAB'), ev('correction', 'A', [9, 4]), ev('undo')]);
    expect(s).toMatchObject({ pointsA: 2, pointsB: 1, server: 'B', entries: 3, entryKinds: 'rrr', correctionBefore: null });
    reset();
    const t = replay([...rallies('AAB'), ev('correction', 'A', [9, 4]), ...rallies('B'), ev('undo'), ev('undo')]);
    expect(t).toMatchObject({ pointsA: 2, pointsB: 1, rallySides: 'AAB' });
  });

  it('correctionBefore is the score before the newest effective correction', () => {
    reset();
    const s = replay([...rallies('AB'), ev('correction', 'A', [3, 1]), ...rallies('B')]);
    expect(s).toMatchObject({ entryKinds: 'rrcr', correctionBefore: 'AB' });
  });

  it('0-0 resets the current game; the server there follows the rules', () => {
    reset();
    expect(replay([...rallies('A'.repeat(21)), ...rallies('BB'), ev('correction', 'A', [0, 0])])).toMatchObject({ pointsA: 0, pointsB: 0, server: 'A', gameNumber: 2 });
  });
});

describe('a correction the rules refuse', () => {
  const s0 = () => {
    const r = startMatch(DEFAULT_RULESET, { firstServer: 'A' });
    if (!r.ok) throw new Error('start');
    return r.state;
  };
  const refuse = (a: number, b: number, server: 'A' | 'B', re: RegExp) => {
    const r = correctedRallies(s0(), a, b, server);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(re);
  };

  it('a score that ends the game', () => {
    refuse(21, 15, 'A', /ends the game/);
    refuse(30, 29, 'A', /ends the game/);
    refuse(22, 20, 'A', /ends the game/);
  });
  it('a server with no points, or one whose last point came after the game ended', () => {
    refuse(0, 5, 'A', /no points/);
    refuse(20, 21, 'A', /cannot be serving at 20-21/);
  });
  it('the wrong server at 0-0, the same score, out-of-range numbers', () => {
    refuse(0, 0, 'B', /At 0-0 side A serves/);
    refuse(0, 0, 'A', /already the score/);
    refuse(31, 2, 'A', /0 to 30/);
    refuse(-1, 2, 'B', /0 to 30/);
  });
  it('after the match is won', () => {
    seq = 0;
    const r = replayScoreEvents([...rallies('A'.repeat(42)), ev('correction', 'A', [3, 3])], DEFAULT_RULESET);
    expect(r.ok).toBe(false);
  });
});

describe('every reachable open score can be corrected to (exhaustive, BWF ruleset)', () => {
  it('the synthetic run never ends the game and lands on the score with the right server', () => {
    const start = startMatch(DEFAULT_RULESET, { firstServer: 'A' });
    if (!start.ok) throw new Error('start');
    let n = 0;
    for (let a = 0; a <= 30; a += 1) {
      for (let b = 0; b <= 30; b += 1) {
        for (const server of ['A', 'B'] as const) {
          const c = correctedRallies(start.state, a, b, server);
          const possible = !isGameOver(a, b, DEFAULT_RULESET) && (a + b === 0 ? server === 'A' : (server === 'A' ? a : b) > 0 &&
            !isGameOver(a - (server === 'A' ? 1 : 0), b - (server === 'B' ? 1 : 0), DEFAULT_RULESET));
          if (a + b === 0 && server === 'A') continue; // "already the score"
          expect(c.ok, `${a}-${b} ${server}`).toBe(possible);
          if (!c.ok) continue;
          const st = stateFromSnapshot({ firstServer: 'A', rallySides: c.rallies }, DEFAULT_RULESET);
          expect(st?.current, `${a}-${b}`).toEqual({ a, b });
          if (a + b > 0) expect(st?.server).toBe(server);
          n += 1;
        }
      }
    }
    expect(n).toBeGreaterThan(800);
  });
});

describe('the console preview mirrors the server', () => {
  const dto = (snapshot: LiveConsoleDto['snapshot']): LiveConsoleDto =>
    ({ matchId: 'm', tournamentName: 'T', label: 'L', courtLabel: null, status: 'live', revision: 1, ruleset: DEFAULT_RULESET, snapshot, sides: { A: 'Side A', B: 'Side B' }, cues: [] }) as unknown as LiveConsoleDto;

  it('a queued correction and its undo give the same score as the replay', () => {
    seq = 0;
    const snap = replay(rallies('AAB'));
    let m = newModel(dto(snap));
    const q1 = enqueue(m, 'correction', 'A', 'tKEY00000001', { pointsA: 9, pointsB: 4 });
    expect(q1.ok).toBe(true);
    if (!q1.ok) return;
    m = q1.model;
    expect(shownState(m)?.current).toEqual({ a: 9, b: 4 });
    expect(abilities(m).undo).toBe(true);
    const q2 = enqueue(m, 'undo', null, 'tKEY00000002');
    expect(q2.ok).toBe(true);
    if (q2.ok) expect(shownState(q2.model)?.current).toEqual({ a: 2, b: 1 });
  });

  it('a server snapshot ending in a correction can be undone offline', () => {
    seq = 0;
    const snap = replay([...rallies('AB'), ev('correction', 'B', [4, 6])]);
    const t = trackedFromSnapshot(snap, DEFAULT_RULESET);
    expect(t?.hist.at(-1)).toEqual({ kind: 'c', before: 'AB' });
    const r = t ? applyTracked(t, 'undo', null) : null;
    expect(r?.ok && r.tracked.state.current).toEqual({ a: 1, b: 1 });
  });

  it('a refused correction is explained before anything is sent', () => {
    seq = 0;
    const m = newModel(dto(replay(rallies('A'))));
    const r = enqueue(m, 'correction', 'A', 'tKEY00000003', { pointsA: 21, pointsB: 3 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/ends the game/);
  });
});
