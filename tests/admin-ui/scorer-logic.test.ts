// The umpire scorer (D-159), the parts that are plain functions: its addresses, the match list, "-1" for one side, sending again, the
// time limit, the screen kept awake, the stop before leaving, and ending a match with or without confirming it. The last part also runs
// against the in-memory store, so the real rules answer. Fictional data only.
import { describe, expect, it, vi } from 'vitest';
import { guardLeaving, keepAwake, noAnswer, withTimeout, type GuardWindow, type WakeSentinel } from '../../src/admin/screens/scoring/device';
import { CHANGED_TEXT, confirmedLines, confirmMatch, finishMatch, NOT_ENDED_TEXT, SAVED_NOT_CONFIRMED, type FinishDeps } from '../../src/admin/screens/scoring/finish';
import {
  abilities,
  courtChoices,
  enqueue,
  filterMatches,
  isDoubleTap,
  minusOne,
  newModel,
  nextUp,
  NO_FILTER,
  parseScoringHash,
  planSend,
  scoringHash,
  shownState,
  tournamentOf,
  withNames,
  wouldBeLost,
  type ConsoleModel,
} from '../../src/admin/screens/scoring/logic';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import type { LiveConsoleDto, LiveMatchSummaryDto } from '../../src/lib/admin/live-scoring/types';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import { failResult, okResult, type Actor, type StoreResult } from '../../src/lib/admin/types';
import { DEFAULT_RULESET } from '../../src/lib/competition/scoring';
import { replayScoreEvents, type ScoreEventRow } from '../../src/lib/live-scores/replay';

const OWNER: Actor = { userId: 'preview-owner', role: 'owner' };
const T1 = '20000000-0000-4000-8000-000000000001';
const T2 = '20000000-0000-4000-8000-000000000002';
const C1 = '30000000-0000-4000-8000-000000000001';
const C2 = '30000000-0000-4000-8000-000000000002';

function ok<T>(r: StoreResult<T>): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.errors)}`);
  return r.data;
}
function snapshot(events: Omit<ScoreEventRow, 'seq'>[]) {
  const r = replayScoreEvents(events.map((e, i) => ({ ...e, seq: i + 1 })), DEFAULT_RULESET);
  if (!r.ok) throw new Error('replay');
  return r.snapshot;
}
const rallies = (s: string) => [...s].map((c) => ({ kind: 'rally' as const, side: c as 'A' | 'B' }));
function dto(over: Partial<LiveConsoleDto> = {}): LiveConsoleDto {
  return { matchId: 'm-1', eventId: 'e-1', confirmed: false, tournamentName: 'Demo Open Cup', label: 'MS F match 1', courtLabel: null, courtId: null, status: 'live', revision: 2, ruleset: { ...DEFAULT_RULESET }, sides: { A: 'Demo Arun', B: 'Demo Bala' }, snapshot: snapshot([]), cues: [], ...over };
}
const model = (s: string, over: Partial<LiveConsoleDto> = {}) => newModel(dto({ snapshot: snapshot(rallies(s)), ...over }));

describe('the addresses', () => {
  it('read back what they write', () => {
    for (const v of [
      { view: 'list' as const, filter: NO_FILTER },
      { view: 'list' as const, filter: { tournament: 'demo-open-cup', courtId: C1, show: 'next' as const } },
      { view: 'match' as const, matchId: '9f000000-0000-4000-8000-000000000001' },
    ]) expect(parseScoringHash(scoringHash(v))).toEqual(v);
    expect(scoringHash({ view: 'list', filter: NO_FILTER })).toBe('#/scoring');
    expect(scoringHash({ view: 'list', filter: { ...NO_FILTER, tournament: T1 } })).toBe(`#/scoring/tournament/${T1}`);
  });
  it('anything unreadable is the plain list', () => {
    for (const h of ['', '#/scoring', '#/scoring/match', '#/scoring/match/<b>', '#/scoring/tournament/a%20b', '#/players/match/x', '#/scoring?court=<x>&show=junk']) {
      expect(parseScoringHash(h)).toEqual({ view: 'list', filter: NO_FILTER });
    }
  });
});

const m = (id: string, over: Partial<LiveMatchSummaryDto> = {}): LiveMatchSummaryDto => ({ matchId: id, tournamentId: T1, tournamentName: 'Demo Open Cup', label: id, sideA: 'Demo Arun', sideB: 'Demo Bala', status: 'scheduled', courtLabel: 'Court 1', courtId: C1, scheduledAt: '2026-11-07T04:00:00.000Z', ...over });

describe('the match list', () => {
  const list = [
    m('late', { scheduledAt: '2026-11-07T06:00:00.000Z' }),
    m('no-time', { scheduledAt: null }),
    m('early'),
    m('two', { courtId: C2, courtLabel: 'Court 2' }),
    m('no-court', { courtId: null, courtLabel: null, scheduledAt: '2026-11-07T03:00:00.000Z' }),
    m('playing', { status: 'live', scheduledAt: '2026-11-07T05:00:00.000Z' }),
    m('other', { tournamentId: T2, tournamentName: 'Demo Night Cup', courtId: '30000000-0000-4000-8000-000000000009' }),
  ];
  const ids = (x: LiveMatchSummaryDto[]) => x.map((y) => y.matchId);
  it('puts the match being played first, then the times in order', () => {
    expect(ids(filterMatches(list, { tournamentId: T1, courtId: null, show: 'all' }))).toEqual(['playing', 'no-court', 'early', 'two', 'late', 'no-time']);
    expect(ids(filterMatches(list, { tournamentId: T1, courtId: C1, show: 'playing' }))).toEqual(['playing']);
  });
  it('"next up" is one match per court: the first not started, never one without a court or time', () => {
    expect(ids(nextUp(list))).toEqual(['early', 'two', 'other']);
    expect(ids(filterMatches(list, { tournamentId: null, courtId: C1, show: 'next' }))).toEqual(['early']);
  });
  it('courts and the tournament of an address', () => {
    expect(courtChoices(list.filter((x) => x.tournamentId === T1)).map((c) => c.label)).toEqual(['Court 1', 'Court 2']);
    expect(courtChoices(list)[0]?.label).toBe('Court 1, Demo Night Cup');
    const known = [{ id: T1, slug: 'demo-open-cup', name: 'Demo Open Cup' }];
    expect(tournamentOf('demo-open-cup', list, known)?.id).toBe(T1);
    expect(tournamentOf(T2, list, known)?.name).toBe('Demo Night Cup');
    expect(tournamentOf('someone-elses', list, known)).toBeNull();
  });
});

describe('-1 for one side', () => {
  it('is the undo when that side won the last rally, also over the end of a game', () => {
    expect(minusOne(model('AB'), 'B')).toEqual({ act: 'undo' });
    expect(minusOne(model('A'.repeat(21)), 'A')).toEqual({ act: 'undo' });
    expect(minusOne(model('A'.repeat(42)), 'A')).toEqual({ act: 'undo' });
  });
  it('is a correction to check when the other side won it, never below 0 and never after the match', () => {
    expect(minusOne(model('AAB'), 'A')).toEqual({ act: 'fix', a: 1, b: 1 });
    expect(minusOne(model('A'), 'B')).toEqual({ act: 'none' });
    expect(minusOne(model(''), 'A')).toEqual({ act: 'none' });
    expect(minusOne(model('A'.repeat(42)), 'B')).toEqual({ act: 'none' });
  });
  it('after a correction it never takes the whole correction back', () => {
    const fixed = newModel(dto({ snapshot: snapshot([...rallies('AB'), { kind: 'correction', side: 'A', pointsA: 7, pointsB: 5 }]) }));
    expect(minusOne(fixed, 'A')).toEqual({ act: 'fix', a: 6, b: 5 });
  });
  it('nothing on a paused match that would need an undo, and nothing while a reload is asked for', () => {
    expect(minusOne(model('A', { status: 'paused' }), 'A')).toEqual({ act: 'none' });
    expect(minusOne({ ...model('A'), needsReload: true }, 'A')).toEqual({ act: 'none' });
  });
  it('refusals say the name, not "side A"', () => {
    expect(withNames('Side B has no points; at 0-0 side A serves.', { A: 'Demo Arun', B: 'Demo Bala' })).toBe('Demo Bala has no points; at 0-0 Demo Arun serves.');
  });
});

describe('taps', () => {
  it('two taps at the same moment are one', () => {
    expect(isDoubleTap(null, 1000)).toBe(false);
    expect(isDoubleTap(1000, 1150)).toBe(true);
    expect(isDoubleTap(1000, 1300)).toBe(false);
  });
  it('a walkover only before the first point', () => {
    expect(abilities(model('', { status: 'scheduled' })).walkover).toBe(true);
    expect(abilities(model('')).walkover).toBe(true);
    expect(abilities(model('A')).walkover).toBe(false);
  });
  it('sends a new tap at once, waits longer after each failure, and a returning connection sends at once', () => {
    expect(planSend({ key: 'k', tries: 0 }, null, 1000, false).at).toBe(1000);
    const first = planSend({ key: 'k', tries: 5 }, null, 1000, false);
    expect(first.at).toBe(31_000);
    // another tap made ten seconds later does not start the wait again
    expect(planSend({ key: 'k', tries: 5 }, first, 11_000, false).at).toBe(31_000);
    expect(planSend({ key: 'k', tries: 5 }, first, 12_000, true).at).toBe(12_000);
    expect(planSend({ key: 'k', tries: 6 }, first, 31_000, false).at).toBe(61_000);
  });
  it('counts what leaving would lose', () => {
    const q = (enqueue(model(''), 'rally', 'A', 'fake-key-0001') as { ok: true; model: ConsoleModel }).model;
    expect(shownState(q)?.current).toEqual({ a: 1, b: 0 });
    expect([wouldBeLost(null), wouldBeLost(model('')), wouldBeLost(q)]).toEqual([0, 0, 1]);
  });
});

describe('the phone', () => {
  it('a request that hangs or breaks counts as no connection', async () => {
    vi.useFakeTimers();
    try {
      const p = withTimeout(() => new Promise<StoreResult<number>>(() => undefined), 10_000);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await p).toEqual(failResult('BACKEND_ERROR'));
    } finally {
      vi.useRealTimers();
    }
    expect(noAnswer(await withTimeout(() => Promise.reject(new Error('x')), 50))).toBe(true);
    expect(await withTimeout(async () => okResult(1), 50)).toEqual(okResult(1));
    expect(noAnswer(failResult('BACKEND_ERROR', { form: 'A sentence.' }))).toBe(false);
  });
  it('keeps the screen on, asks again when the page is shown, and lets go on leaving', async () => {
    const listeners = new Set<() => void>();
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async (): Promise<WakeSentinel> => ({ release }));
    const doc = { visibilityState: 'visible', addEventListener: (_t: string, f: () => void) => listeners.add(f), removeEventListener: (_t: string, f: () => void) => listeners.delete(f) } as unknown as Document;
    const stop = keepAwake({ wakeLock: { request }, doc });
    await Promise.resolve();
    for (const f of listeners) f();
    expect(request).toHaveBeenCalledTimes(2);
    await Promise.resolve();
    await Promise.resolve();
    stop();
    expect(release).toHaveBeenCalledTimes(2);
    expect(listeners.size).toBe(0);
    // not supported, or refused: nothing breaks
    expect(() => keepAwake({ wakeLock: undefined, doc })()).not.toThrow();
    expect(() => keepAwake({ wakeLock: { request: () => Promise.reject(new Error('no')) }, doc })()).not.toThrow();
  });
  it('stops the Back button and links while taps wait, puts the address back, and goes on only when asked to', () => {
    const on = new Map<string, (e: Event) => void>();
    const location = { hash: '#/scoring/match/m-1' };
    const win = {
      location,
      history: { pushState: (_s: unknown, _t: string, url: string) => { location.hash = url; } },
      addEventListener: (t: string, f: (e: Event) => void) => void on.set(t, f),
      removeEventListener: (t: string) => void on.delete(t),
    } as unknown as GuardWindow;
    const ask = vi.fn();
    const guard = guardLeaving(win, ask);
    const stop = vi.fn();
    location.hash = '#/competitions';
    on.get('hashchange')?.({ stopImmediatePropagation: stop } as unknown as Event);
    expect(stop).toHaveBeenCalledOnce();
    expect(ask).toHaveBeenCalledWith('#/competitions');
    expect(location.hash).toBe('#/scoring/match/m-1');
    const prevent = vi.fn();
    on.get('beforeunload')?.({ preventDefault: prevent } as unknown as Event);
    expect(prevent).toHaveBeenCalledOnce();
    guard.go('#/competitions');
    expect(location.hash).toBe('#/competitions');
    expect(on.size).toBe(0);
  });
});

describe('finishing a match, the answers', () => {
  const over = dto({ snapshot: snapshot(rallies('A'.repeat(42))) });
  const done = { kind: 'end' as const, status: 'completed' as const, side: null };
  const confirmed = okResult({ id: 'm-1', confirmed: true as const, revision: 4, created: 0, updated: 1, advanced: [{ matchId: 'x', side: 'A' as const, entryId: 'e' }], problems: [], knockout: null });
  const deps = (over_: { status?: unknown; match?: unknown; confirm?: unknown; record?: unknown }) => {
    const calls = { status: vi.fn(async () => over_.status), match: vi.fn(async () => over_.match), confirm: vi.fn(async () => over_.confirm), record: vi.fn(async () => over_.record) };
    const d = { live: { liveScoringStatus: calls.status, liveScoringMatch: calls.match }, results: { competitionConfirmResult: calls.confirm, competitionRecordResult: calls.record }, actor: OWNER, timeoutMs: 50 } as unknown as FinishDeps;
    return { d, calls };
  };
  const endedData: LiveConsoleDto = { ...over, status: 'completed', revision: 3 };
  const ended = okResult(endedData);

  it('one press ends and confirms, with the revision of the first answer', async () => {
    const { d, calls } = deps({ status: ended, confirm: confirmed });
    const o = await finishMatch(d, over, done, true);
    expect(o).toMatchObject({ state: 'confirmed', lines: ['The result is confirmed.', 'Demo Arun has moved on in the draw.'] });
    expect(calls.confirm).toHaveBeenCalledWith(OWNER, expect.objectContaining({ matchId: 'm-1', expectedRevision: 3 }));
  });
  it('"confirm later" never calls the confirmation', async () => {
    const { d, calls } = deps({ status: ended, confirm: confirmed });
    expect(await finishMatch(d, over, done, false)).toMatchObject({ state: 'saved', problem: null });
    expect(calls.confirm).not.toHaveBeenCalled();
  });
  it('says saved but not confirmed when only the second call fails', async () => {
    const o = await finishMatch(deps({ status: ended, confirm: failResult('INVALID', { form: 'The next match is locked.' }) }).d, over, done, true);
    expect(o).toMatchObject({ state: 'saved', problem: `${SAVED_NOT_CONFIRMED} The next match is locked.`, data: { status: 'completed', revision: 3 } });
  });
  it('a lost answer to the confirmation is looked up, and a second press that hears "already confirmed" is a success', async () => {
    const o = await finishMatch(deps({ status: ended, confirm: failResult('BACKEND_ERROR'), match: okResult({ ...endedData, confirmed: true, revision: 4 }) }).d, over, done, true);
    expect(o).toMatchObject({ state: 'confirmed', data: { confirmed: true } });
    expect(await confirmMatch(deps({ confirm: failResult('INVALID', { form: 'The result is already confirmed.' }) }).d, endedData, null)).toMatchObject({ state: 'confirmed' });
  });
  it('a lost answer to "end" shows the real state: ended but never confirmed unseen, or still open', async () => {
    for (const status of [failResult('BACKEND_ERROR'), failResult('STALE')]) {
      const { d, calls } = deps({ status, match: ended, confirm: confirmed });
      const o = await finishMatch(d, over, done, true);
      expect(o).toMatchObject({ state: 'saved', data: { status: 'completed' } });
      expect(o.state === 'saved' && o.problem).toContain(SAVED_NOT_CONFIRMED);
      expect(calls.confirm).not.toHaveBeenCalled();
    }
    expect(await finishMatch(deps({ status: failResult('BACKEND_ERROR'), match: okResult(over) }).d, over, done, true)).toMatchObject({ state: 'open', problem: NOT_ENDED_TEXT });
    expect(await finishMatch(deps({ status: failResult('STALE'), match: okResult({ ...over, revision: 9 }) }).d, over, done, true)).toMatchObject({ state: 'open', problem: CHANGED_TEXT, data: { revision: 9 } });
    expect(await finishMatch(deps({ status: failResult('BACKEND_ERROR'), match: failResult('BACKEND_ERROR') }).d, over, done, true)).toMatchObject({ state: 'unknown' });
  });
  it('a real refusal keeps the server\'s sentence and loads nothing', async () => {
    const { d, calls } = deps({ status: failResult('INVALID', { form: 'The match is not over yet.' }) });
    expect(await finishMatch(d, over, done, true)).toMatchObject({ state: 'open', problem: 'The match is not over yet.' });
    expect(calls.match).not.toHaveBeenCalled();
  });
  it('the knockout sentence, made or not, and what is left to check', () => {
    const base = { advanced: [], problems: [] };
    expect(confirmedLines({ ...base, knockout: { created: 4 } }, null)).toEqual(['The result is confirmed.', 'Every group is finished, so the knockout was made: 4 matches.']);
    expect(confirmedLines({ ...base, knockout: { blocked: 'Two players are level in group A.' } }, null)[1]).toBe('Two players are level in group A.');
    expect(confirmedLines({ advanced: [], problems: ['X failed.'] }, null)[1]).toContain('Update matches');
  });
});

describe('finishing a match, with the in-memory store', () => {
  async function open() {
    let n = 0;
    const store = new MemoryAdminStore({ now: () => new Date('2026-11-07T05:00:00.000Z'), newId: () => `97000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, randomSeed: () => 99 });
    const g = ok(await store.competitionGenerateDraw(OWNER, { eventId: COMP_SEED.eventMs, seed: 42, separateClubs: false, seeds: 2, reason: 'demo reason' }));
    ok(await store.competitionPublishDraw(OWNER, { eventId: COMP_SEED.eventMs, drawId: g.drawId, reason: 'demo reason' }));
    const first = ok(await store.liveScoringMatches(OWNER))[0]!;
    return { deps: { live: store, results: store, actor: OWNER } as FinishDeps, store, data: ok(await store.liveScoringMatch({ matchId: first.matchId }, OWNER)) };
  }
  it('a walkover is saved and confirmed, and the chosen side moves on', async () => {
    const { deps, store, data } = await open();
    const o = await finishMatch(deps, data, { kind: 'walkover', winner: 'B' }, true);
    expect(o.state).toBe('confirmed');
    if (o.state !== 'confirmed') return;
    expect(o.lines).toContain(`${data.sides.B} has moved on in the draw.`);
    expect(ok(await store.liveScoringMatch({ matchId: data.matchId }, OWNER))).toMatchObject({ status: 'walkover', confirmed: true });
  });
  it('a retirement is saved only, then confirmed with its own press; a second confirmation is harmless', async () => {
    const { deps, store, data } = await open();
    const live = ok(await store.liveScoringStatus(OWNER, { matchId: data.matchId, action: 'start', endStatus: null, retiringSide: null, expectedRevision: data.revision, reason: 'demo reason' }));
    ok(await store.liveScoringScore(OWNER, { matchId: data.matchId, kind: 'rally', side: 'A', key: 'fake-key-0001', expectedSeq: 0 }));
    const ending = { kind: 'end' as const, status: 'retired' as const, side: 'A' as const };
    const saved = await finishMatch(deps, live, ending, false);
    expect(saved).toMatchObject({ state: 'saved', problem: null, data: { status: 'retired', confirmed: false } });
    if (saved.state !== 'saved') return;
    const o = await confirmMatch(deps, saved.data, ending);
    expect(o.state === 'confirmed' && o.lines).toContain(`${data.sides.B} has moved on in the draw.`);
    expect((await confirmMatch(deps, saved.data, ending)).state).toBe('confirmed');
  });
});
