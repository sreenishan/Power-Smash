// The rally log replayed by the scoring engine (src/lib/competition/scoring: startMatch, recordPoint, undo). The SAME rules as
// app.competition_live_replay in supabase/migrations/0021_live_scores.sql:
//   first_server  only before the first effective rally (it may be chosen again until then)
//   rally         a point to side A or B; refused once the match is won
//   correction    "the current game is a-b, <side> serving" (0026): the current game's rallies are replaced by a synthetic run
//   undo          a compensating tap: the log never changes, the last effective entry is taken back (a rally: its point; a correction:
//                 the whole correction, back to the score before it); refused when there is none
// Pure: no I/O, no clock. Used by the memory backend, the admin service (cues for the console) and the console's own preview.
import { isGameOver, recordPoint, startMatch, type LiveResult, type LiveState, type Ruleset } from '../competition/scoring';
import type { GameScore, Side } from '../competition/types';
import type { ScoreEventKind } from './rules';

/** One row of public.match_score_events as the replay needs it. */
export interface ScoreEventRow {
  seq: number;
  kind: ScoreEventKind;
  side: Side | null;
  /** ISO instant; used for the last point time. */
  recordedAt?: string | null;
  /** A correction's current-game score (null otherwise). */
  pointsA?: number | null;
  pointsB?: number | null;
}

/** The replayed state in the shape app.competition_live_replay returns (camelCase jsonb). */
export interface LiveSnapshot {
  lastSeq: number;
  firstServer: Side | null;
  /** Effective rally winners in order, one character each ("ABBA"). */
  rallySides: string;
  rallies: number;
  gameNumber: number;
  pointsA: number;
  pointsB: number;
  gamesA: number;
  gamesB: number;
  games: GameScore[];
  server: Side | null;
  matchOver: boolean;
  winnerSide: Side | null;
  lastPointAt: string | null;
  /** Effective entries an undo can take back (rallies and corrections). Absent in answers from before 0026: rallies only. */
  entries?: number;
  /** One character per effective entry: 'r' (rally) or 'c' (correction). */
  entryKinds?: string;
  /** The rally string before the newest effective correction (null when there is none). */
  correctionBefore?: string | null;
}

/**
 * An engine state plus what an undo takes back, entry by entry: a rally always takes back one point; a correction restores the rally
 * string before it, which may be unknown (null) for an older correction the snapshot does not carry.
 */
export interface Tracked {
  state: LiveState;
  hist: readonly ({ kind: 'r' } | { kind: 'c'; before: string | null })[];
}

export type ReplayResult = { ok: true; state: LiveState; snapshot: LiveSnapshot } | { ok: false; seq: number; reasons: string[] };

/** The engine state of a first server and a rally string (null when the string cannot be replayed). */
function rebuild(ruleset: Readonly<Ruleset>, firstServer: Side | null, rallies: string): LiveState | null {
  const start = startMatch(ruleset, firstServer ? { firstServer } : {});
  if (!start.ok) return null;
  let state = start.state;
  for (const ch of rallies) {
    if (ch !== 'A' && ch !== 'B') return null;
    const next = recordPoint(state, ch);
    if (!next.ok) return null;
    state = next.state;
  }
  return state;
}

/**
 * The rally string after a correction of the current game to a-b with `server` serving, or the reason it is refused. The SAME rules
 * as app.competition_live_correct (0026): the match is not over; a-b does not end the game; at 0-0 the server is the rules' server;
 * otherwise the server has a point and the score before its last point does not end the game; something changes. The run plays level
 * first, then the leader, then the server's last point, so no step of it can end the game.
 */
export function correctedRallies(state: LiveState, a: number, b: number, server: Side): { ok: true; rallies: string } | { ok: false; reason: string } {
  const r = state.ruleset;
  const stack = state.rallies.join('');
  if (state.matchOver) return { ok: false, reason: 'The match is over; a correction is not possible.' };
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a > 30 || b > 30) return { ok: false, reason: 'Give both scores as whole numbers from 0 to 30.' };
  if (server !== 'A' && server !== 'B') return { ok: false, reason: 'Say which side is serving.' };
  if (isGameOver(a, b, r)) return { ok: false, reason: `${a}-${b} ends the game. Correct to the score before the last point, then tap +1.` };
  const done = state.games.reduce((n, g) => n + g.a + g.b, 0);
  const prefix = stack.slice(0, done);
  const server0: Side | null = done > 0 ? (prefix[done - 1] as Side) : state.firstServer;
  const nowServer: Side | null = stack.length > 0 ? (stack[stack.length - 1] as Side) : state.firstServer;
  const cur = state.current ?? { a: 0, b: 0 };
  if (cur.a === a && cur.b === b && nowServer === server) return { ok: false, reason: 'That is already the score.' };
  if (a + b === 0) {
    if (server0 === null) return { ok: false, reason: 'Choose the first server instead.' };
    if (server !== server0) return { ok: false, reason: `At 0-0 side ${server0} serves (the rules decide it).` };
    return { ok: true, rallies: prefix };
  }
  if ((server === 'A' && a === 0) || (server === 'B' && b === 0)) return { ok: false, reason: `Side ${server} has no points in this game, so it cannot be serving.` };
  const pa = a - (server === 'A' ? 1 : 0);
  const pb = b - (server === 'B' ? 1 : 0);
  if (isGameOver(pa, pb, r)) return { ok: false, reason: `Side ${server} cannot be serving at ${a}-${b}: its last point would have come after the game ended.` };
  let x = 0;
  let y = 0;
  let run = '';
  while (x < pa || y < pb) {
    if ((x <= y && x < pa) || y >= pb) { run += 'A'; x += 1; } else { run += 'B'; y += 1; }
  }
  return { ok: true, rallies: prefix + run + server };
}

/** Extra values of a tap: a correction's score. */
export interface TapPoints {
  pointsA?: number | null;
  pointsB?: number | null;
}

/** One tap applied to a tracked state (the console's preview, the memory backend and the replay). */
export function applyTracked(t: Tracked, kind: ScoreEventKind, side: Side | null, pts: TapPoints = {}): { ok: true; tracked: Tracked } | { ok: false; reasons: string[] } {
  const state = t.state;
  if (kind === 'first_server') {
    if (side !== 'A' && side !== 'B') return { ok: false, reasons: ['Say which side serves first.'] };
    if (state.rallies.length > 0) return { ok: false, reasons: ['The first server is chosen before the first rally.'] };
    const r = startMatch(state.ruleset, { firstServer: side });
    return r.ok ? { ok: true, tracked: { state: r.state, hist: t.hist } } : r;
  }
  if (kind === 'rally') {
    if (side !== 'A' && side !== 'B') return { ok: false, reasons: ['A point goes to side A or side B.'] };
    const r = recordPoint(state, side);
    return r.ok ? { ok: true, tracked: { state: r.state, hist: [...t.hist, { kind: 'r' }] } } : r;
  }
  if (kind === 'correction') {
    if (side !== 'A' && side !== 'B') return { ok: false, reasons: ['Say which side is serving.'] };
    const c = correctedRallies(state, pts.pointsA ?? -1, pts.pointsB ?? -1, side);
    if (!c.ok) return { ok: false, reasons: [c.reason] };
    const next = rebuild(state.ruleset, state.firstServer, c.rallies);
    if (!next) return { ok: false, reasons: ['That score cannot be reached.'] };
    return { ok: true, tracked: { state: next, hist: [...t.hist, { kind: 'c', before: state.rallies.join('') }] } };
  }
  if (side !== null) return { ok: false, reasons: ['An undo names no side.'] };
  const top = t.hist[t.hist.length - 1];
  if (!top) return { ok: false, reasons: ['Nothing to undo; no points have been recorded.'] };
  const rest = t.hist.slice(0, -1);
  if (top.kind === 'r') {
    const prev = rebuild(state.ruleset, state.firstServer, state.rallies.slice(0, -1).join(''));
    return prev ? { ok: true, tracked: { state: prev, hist: rest } } : { ok: false, reasons: ['Nothing to undo; no points have been recorded.'] };
  }
  if (top.before === null) return { ok: false, reasons: ['Wait until the score is saved, then undo again.'] };
  const prev = rebuild(state.ruleset, state.firstServer, top.before);
  return prev ? { ok: true, tracked: { state: prev, hist: rest } } : { ok: false, reasons: ['That undo is not possible now.'] };
}

/** One tap applied to a plain live state (rallies and the first server; an undo takes back one point). */
export function applyTap(state: LiveState, kind: ScoreEventKind, side: Side | null, pts: TapPoints = {}): LiveResult {
  const hist = state.rallies.map(() => ({ kind: 'r' as const }));
  const r = applyTracked({ state, hist }, kind, side, pts);
  return r.ok ? { ok: true, state: r.tracked.state } : r;
}

/** The snapshot of an engine state (pointsA/B = the current game; 0-0 once the match is over, like the SQL). */
export function snapshotOf(state: LiveState, lastSeq: number, lastPointAt: string | null, hist?: Tracked['hist']): LiveSnapshot {
  const h = hist ?? state.rallies.map(() => ({ kind: 'r' as const }));
  let correctionBefore: string | null = null;
  for (let i = h.length - 1; i >= 0; i -= 1) {
    const e = h[i];
    if (e && e.kind === 'c') { correctionBefore = e.before; break; }
  }
  return {
    lastSeq,
    firstServer: state.firstServer,
    rallySides: state.rallies.join(''),
    rallies: state.rallies.length,
    gameNumber: state.gameNumber,
    pointsA: state.current?.a ?? 0,
    pointsB: state.current?.b ?? 0,
    gamesA: state.gamesWon.a,
    gamesB: state.gamesWon.b,
    games: state.games.map((g) => ({ a: g.a, b: g.b })),
    server: state.server,
    matchOver: state.matchOver,
    winnerSide: state.winner,
    lastPointAt,
    entries: h.length,
    entryKinds: h.map((e) => e.kind).join(''),
    correctionBefore,
  };
}

/** Replays a rally log (any order in, sorted by seq). A log the rules refuse names the first bad tap. */
export function replayScoreEvents(events: readonly ScoreEventRow[], ruleset: Readonly<Ruleset>): ReplayResult {
  const start = startMatch(ruleset);
  if (!start.ok) return { ok: false, seq: 0, reasons: start.reasons };
  let t: Tracked = { state: start.state, hist: [] };
  let lastSeq = 0;
  let lastPointAt: string | null = null;
  for (const e of [...events].sort((x, y) => x.seq - y.seq)) {
    const next = applyTracked(t, e.kind, e.side, { pointsA: e.pointsA ?? null, pointsB: e.pointsB ?? null });
    if (!next.ok) return { ok: false, seq: e.seq, reasons: next.reasons };
    t = next.tracked;
    lastSeq = e.seq;
    if (e.kind !== 'first_server') lastPointAt = e.recordedAt ?? lastPointAt;
  }
  return { ok: true, state: t.state, snapshot: snapshotOf(t.state, lastSeq, lastPointAt, t.hist) };
}

/**
 * The tracked state behind a snapshot: its rallies, and what an undo takes back. A snapshot from before 0026 (no entryKinds) holds
 * rallies only. Only the newest correction's earlier score is known; an undo past an older correction waits for the server.
 */
export function trackedFromSnapshot(snapshot: Pick<LiveSnapshot, 'firstServer' | 'rallySides' | 'entryKinds' | 'correctionBefore'>, ruleset: Readonly<Ruleset>): Tracked | null {
  const state = stateFromSnapshot(snapshot, ruleset);
  if (!state) return null;
  const kinds = snapshot.entryKinds ?? 'r'.repeat(state.rallies.length);
  const newestC = kinds.lastIndexOf('c');
  const hist = [...kinds].map((k, i) =>
    k === 'c' ? { kind: 'c' as const, before: i === newestC ? (snapshot.correctionBefore ?? null) : null } : { kind: 'r' as const },
  );
  return { state, hist };
}

/**
 * The engine state behind a snapshot from the database (first server + effective rallies), so the console gets the engine's own
 * cues (interval, change of ends). Null when the snapshot cannot be replayed under this ruleset.
 */
export function stateFromSnapshot(snapshot: Pick<LiveSnapshot, 'firstServer' | 'rallySides'>, ruleset: Readonly<Ruleset>): LiveState | null {
  const start = startMatch(ruleset, snapshot.firstServer ? { firstServer: snapshot.firstServer } : {});
  if (!start.ok) return null;
  let state = start.state;
  for (const ch of snapshot.rallySides) {
    if (ch !== 'A' && ch !== 'B') return null;
    const next = recordPoint(state, ch);
    if (!next.ok) return null;
    state = next.state;
  }
  return state;
}

/** The plain-English cues for the scorer after the last tap (the engine's flags, the BWF Laws by default). */
export function cuesOf(state: LiveState, names: Readonly<{ A: string; B: string }> = { A: 'Side A', B: 'Side B' }): string[] {
  const out: string[] = [];
  if (state.matchOver && state.winner) {
    out.push(`Match over: ${names[state.winner]} wins ${state.gamesWon.a}-${state.gamesWon.b} in games. End the match to record the result.`);
    return out;
  }
  const lastGame = state.games[state.games.length - 1];
  if (state.gameJustEnded && lastGame) {
    const w: Side = lastGame.a > lastGame.b ? 'A' : 'B';
    out.push(`Game ${state.games.length} to ${names[w]}, ${lastGame.a}-${lastGame.b}. Interval between games: change ends.`);
  } else {
    if (state.interval && state.current) {
      const leader: Side = state.current.a > state.current.b ? 'A' : 'B';
      out.push(`Interval: ${names[leader]} reached ${state.ruleset.intervalAt}.`);
    }
    if (state.changeEnds) out.push('Change ends now (deciding game).');
  }
  if (state.server && state.serviceCourt) out.push(`${names[state.server]} to serve, from the ${state.serviceCourt} service court.`);
  else if (state.rallies.length === 0) out.push('Choose who serves first, or tap the first point.');
  return out;
}
