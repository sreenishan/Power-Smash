// The scoring console's pure logic (D-113): the queue of taps waiting for the server, the score the scorer sees (the last confirmed
// score with the waiting taps applied by the same engine the server uses), and what each kind of answer does to the queue.
//
// Offline-safe: every tap gets its own key when it is tapped (newTapKey) and the sequence number it expects, and keeps both when it is
// sent again, so a tap whose answer was lost is stored once (the server answers "duplicate"). Waiting taps live in memory, so a lost
// connection loses nothing. saveQueue/loadQueue can also keep them across a reload in a browser store passed in by the caller; the
// screen passes none today, because the Privacy Policy says our pages store nothing in the browser (tests/legal/reality.test.ts):
// that needs a policy sentence first (see docs/m5/integration/live.md).
import type { LiveConsoleDto, LiveMatchSummaryDto, LiveSnapshot, LiveTapDto, ScoreEventKind } from '../../../lib/admin/live-scoring/types';
import type { StoreResult } from '../../../lib/admin/types';
import type { Side } from '../../../lib/competition/types';
import type { LiveState } from '../../../lib/competition/scoring';
import { applyTracked, cuesOf, trackedFromSnapshot, type Tracked } from '../../../lib/live-scores/replay';

export interface PendingTap {
  key: string;
  kind: ScoreEventKind;
  side: Side | null;
  expectedSeq: number;
  tries: number;
  /** A correction's current-game score (0026); absent for other taps. */
  pointsA?: number;
  pointsB?: number;
}

export interface ConsoleModel {
  data: LiveConsoleDto;
  queue: PendingTap[];
  /** A plain sentence for the scorer, or null. */
  problem: string | null;
  /** The console must load the match again before more taps (another device scored, or the score could not be read back). */
  needsReload: boolean;
}

export const STALE_TEXT = 'The score was changed on another device. Reload the match and check it before scoring again.';
export const OFFLINE_TEXT = 'No connection. Your taps are kept on this phone and sent again automatically.';
// The waiting taps live only in this screen's memory (no browser storage until the privacy text allows it): signing in again starts
// the admin afresh and loses them, so the text never promises they survive a sign-in.
export const SIGNED_OUT_TEXT = 'You are signed out. Taps not sent yet are lost when you sign in again: write the score down first, then sign in and check it.';
/** A revoked assignment or an ended account: signing in again cannot help. */
export const FORBIDDEN_TEXT = 'You no longer have access to this match. Write the score down and tell the organiser or Power Smash.';

/** Sending stops (no loop of refused sends) after signed out or no access; the waiting taps stay on screen so the count is visible. */
export function sendingHalted(m: Pick<ConsoleModel, 'problem'>): boolean {
  return m.problem === SIGNED_OUT_TEXT || m.problem === FORBIDDEN_TEXT;
}

export function newModel(data: LiveConsoleDto, queue: PendingTap[] = []): ConsoleModel {
  // Waiting taps from before a reload are kept when they are one unbroken run that starts at or before the server's last tap: the
  // first may already be stored (its answer was lost), and sending it again with the same key answers "duplicate". A run that starts
  // after the server's score cannot be right and is dropped. The server decides the rest (STALE when another device scored).
  const first = queue[0]?.expectedSeq ?? 0;
  const run = queue.every((t, i) => t.expectedSeq === first + i);
  return { data, queue: run && first <= data.snapshot.lastSeq ? [...queue] : [], problem: null, needsReload: false };
}

/** The confirmed score plus every waiting tap, with what an undo would take back. Null when it cannot be rebuilt. */
export function shownTracked(m: ConsoleModel): Tracked | null {
  let t = trackedFromSnapshot(m.data.snapshot, m.data.ruleset);
  if (!t) return null;
  for (const p of m.queue) {
    const r = applyTracked(t, p.kind, p.side, { pointsA: p.pointsA ?? null, pointsB: p.pointsB ?? null });
    if (!r.ok) return null;
    t = r.tracked;
  }
  return t;
}

/** The engine state the scorer sees: the confirmed score plus every waiting tap. Null when it cannot be rebuilt. */
export function shownState(m: ConsoleModel): LiveState | null {
  return shownTracked(m)?.state ?? null;
}

export function shownCues(m: ConsoleModel): string[] {
  const s = shownState(m);
  return s ? cuesOf(s, m.data.sides) : [];
}

/** What the buttons may do now (the server checks again). */
export function abilities(m: ConsoleModel): { point: boolean; undo: boolean; correct: boolean; firstServer: boolean; start: boolean; pause: boolean; resume: boolean; end: boolean; walkover: boolean } {
  const t = shownTracked(m);
  const s = t?.state ?? null;
  const status = m.data.status;
  const blocked = m.needsReload || s === null;
  return {
    point: !blocked && status === 'live' && !(s?.matchOver ?? true),
    undo: !blocked && status === 'live' && (t?.hist.length ?? 0) > 0,
    correct: !blocked && (status === 'live' || status === 'paused') && !(s?.matchOver ?? true),
    firstServer: !blocked && (status === 'scheduled' || status === 'ready' || status === 'live') && (s?.rallies.length ?? 1) === 0,
    start: !m.needsReload && (status === 'scheduled' || status === 'ready'),
    pause: !m.needsReload && status === 'live' && m.queue.length === 0,
    resume: !m.needsReload && status === 'paused',
    end: !m.needsReload && (status === 'live' || status === 'paused') && m.queue.length === 0,
    // a walkover is for a side that did not play: once a point is played it is a retirement
    walkover: !blocked && ['scheduled', 'ready', 'live', 'paused'].includes(status) && m.queue.length === 0 && (s?.rallies.length ?? 1) === 0,
  };
}

/** Adds a tap (refused with a sentence when the engine refuses it on the shown score). */
export function enqueue(
  m: ConsoleModel,
  kind: ScoreEventKind,
  side: Side | null,
  key: string,
  points?: { pointsA: number; pointsB: number },
): { ok: true; model: ConsoleModel } | { ok: false; reason: string } {
  if (m.needsReload) return { ok: false, reason: STALE_TEXT };
  const t = shownTracked(m);
  if (!t) return { ok: false, reason: STALE_TEXT };
  if ((kind === 'correction') !== (points !== undefined)) return { ok: false, reason: 'A correction gives both scores.' };
  const r = applyTracked(t, kind, side, points ?? {});
  if (!r.ok) return { ok: false, reason: r.reasons[0] ?? 'That tap is not possible now.' };
  const tap: PendingTap = { key, kind, side, expectedSeq: m.data.snapshot.lastSeq + m.queue.length, tries: 0, ...(points ?? {}) };
  return { ok: true, model: { ...m, queue: [...m.queue, tap], problem: null } };
}

export type AnswerKind = 'done' | 'retry' | 'stale' | 'refused' | 'signed_out' | 'forbidden';

/** Classifies the server's answer to the first waiting tap. */
export function classify(r: StoreResult<LiveTapDto>): AnswerKind {
  if (r.ok) return 'done';
  if (r.code === 'STALE') return 'stale';
  if (r.code === 'UNAUTHORIZED') return 'signed_out';
  if (r.code === 'FORBIDDEN') return 'forbidden';
  // a backend error without a sentence is the network or a timeout: send again (same key, same sequence)
  if (r.code === 'BACKEND_ERROR' && !r.errors?.form) return 'retry';
  if (r.code === 'BACKEND_ERROR') return 'stale';
  return 'refused';
}

/** The model after the server answered the FIRST waiting tap. */
export function answer(m: ConsoleModel, r: StoreResult<LiveTapDto>): ConsoleModel {
  const [head, ...rest] = m.queue;
  if (!head) return m;
  const kind = classify(r);
  if (kind === 'done' && r.ok) {
    const d = r.data;
    const data: LiveConsoleDto = { ...m.data, snapshot: d.snapshot, status: d.status, revision: d.revision };
    // the rest of the queue follows on from this answer (its sequence numbers were counted from the old score plus the queue)
    const ok = rest.every((t, i) => t.expectedSeq === d.snapshot.lastSeq + i);
    const next: ConsoleModel = { ...m, data, queue: ok ? rest : [], problem: ok ? null : STALE_TEXT, needsReload: !ok };
    const cues = shownCues(next);
    return { ...next, data: { ...data, cues } };
  }
  if (kind === 'retry') return { ...m, queue: [{ ...head, tries: head.tries + 1 }, ...rest], problem: OFFLINE_TEXT };
  if (kind === 'signed_out') return { ...m, problem: SIGNED_OUT_TEXT };
  if (kind === 'forbidden') return { ...m, problem: FORBIDDEN_TEXT };
  const text = !r.ok && typeof r.errors?.form === 'string' && r.errors.form !== '' ? r.errors.form : STALE_TEXT;
  // stale or refused: the waiting taps were counted on a score that is not the server's; drop them and reload
  return { ...m, queue: [], problem: kind === 'stale' ? STALE_TEXT : text, needsReload: true };
}

/** Seconds before sending a failed tap again: 2, 4, 8, 16, then every 30. */
export function retryDelayMs(tries: number): number {
  return Math.min(30_000, 1000 * 2 ** Math.max(1, Math.min(tries, 5)));
}

// ----------------------------------------------------------------------------- keeping the queue on this phone

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const storeKey = (matchId: string) => `ps-live-queue:${matchId}`;
const KEY_RE = /^[A-Za-z0-9_-]{8,80}$/;

export function saveQueue(storage: StorageLike | null, matchId: string, queue: readonly PendingTap[]): void {
  if (!storage) return;
  try {
    if (queue.length === 0) storage.removeItem(storeKey(matchId));
    else storage.setItem(storeKey(matchId), JSON.stringify(queue));
  } catch {
    // private window or a full store: the queue lives in memory only
  }
}

export function loadQueue(storage: StorageLike | null, matchId: string): PendingTap[] {
  if (!storage) return [];
  try {
    const raw: unknown = JSON.parse(storage.getItem(storeKey(matchId)) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (t): t is PendingTap =>
          typeof t === 'object' && t !== null && typeof t.key === 'string' && KEY_RE.test(t.key) && ['rally', 'undo', 'first_server', 'correction'].includes(t.kind) &&
          (t.side === null || t.side === 'A' || t.side === 'B') && Number.isInteger(t.expectedSeq) && t.expectedSeq >= 0 && Number.isInteger(t.tries),
      )
      .slice(0, 200);
  } catch {
    return [];
  }
}

// ----------------------------------------------------------------------------- words

export function scoreLine(s: LiveSnapshot): string {
  const done = s.games.map((g) => `${g.a}-${g.b}`).join(', ');
  if (s.matchOver) return `Final games: ${done}`;
  return `${done ? `${done}, ` : ''}game ${s.gameNumber}: ${s.pointsA}-${s.pointsB}`;
}

export const STATUS_WORDS: Readonly<Record<string, string>> = {
  scheduled: 'Not started',
  ready: 'Ready to start',
  live: 'Live',
  paused: 'Paused',
  completed: 'Finished, waiting for confirmation',
  walkover: 'Walkover, waiting for confirmation',
  retired: 'Retired, waiting for confirmation',
  abandoned: 'Abandoned, waiting for confirmation',
};

/** The fixed reasons the console sends (the audit shows which button was used). */
export const STATUS_REASON: Readonly<Record<'start' | 'pause' | 'resume' | 'end', string>> = {
  start: 'Started from the scoring console',
  pause: 'Paused from the scoring console',
  resume: 'Resumed from the scoring console',
  end: 'Ended from the scoring console',
};

// ----------------------------------------------------------------------------- addresses (D-159)

export interface ListFilter {
  /** A tournament id or its slug; null = every tournament. */
  tournament: string | null;
  courtId: string | null;
  show: ShowKind;
}
export const SHOW_KINDS = ['all', 'playing', 'next'] as const;
export type ShowKind = (typeof SHOW_KINDS)[number];
export const SHOW_LABEL: Readonly<Record<ShowKind, string>> = { all: 'All matches', playing: 'Being played now', next: 'Next up on each court' };
export const NO_FILTER: ListFilter = { tournament: null, courtId: null, show: 'all' };

export type ScoringView = { view: 'list'; filter: ListFilter } | { view: 'match'; matchId: string };

const ADDRESS_PART = /^[A-Za-z0-9-]{1,120}$/;

/** `#/scoring/match/<id>`, `#/scoring/tournament/<id or slug>?court=<id>&show=next`. Anything unreadable is the plain list (never throws). */
export function parseScoringHash(hash: string): ScoringView {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?');
  const [area, kind, id] = path.split('/').filter((p) => p !== '');
  if (area !== 'scoring') return { view: 'list', filter: NO_FILTER };
  const okId = id !== undefined && ADDRESS_PART.test(id) ? id : null;
  if (kind === 'match' && okId) return { view: 'match', matchId: okId };
  const q = new URLSearchParams(query);
  const court = q.get('court') ?? '';
  const show = SHOW_KINDS.find((s) => s === q.get('show')) ?? 'all';
  return { view: 'list', filter: { tournament: kind === 'tournament' ? okId : null, courtId: ADDRESS_PART.test(court) ? court : null, show } };
}

export function scoringHash(v: ScoringView): string {
  if (v.view === 'match') return `#/scoring/match/${v.matchId}`;
  const q = new URLSearchParams();
  if (v.filter.courtId) q.set('court', v.filter.courtId);
  if (v.filter.show !== 'all') q.set('show', v.filter.show);
  const tail = q.toString();
  return `#/scoring${v.filter.tournament ? `/tournament/${v.filter.tournament}` : ''}${tail ? `?${tail}` : ''}`;
}

// ----------------------------------------------------------------------------- the match list

type ListedMatch = LiveMatchSummaryDto;
const inPlay = (m: Pick<ListedMatch, 'status'>): boolean => m.status === 'live' || m.status === 'paused';
const timeOf = (m: Pick<ListedMatch, 'scheduledAt'>): number => {
  const t = m.scheduledAt ? Date.parse(m.scheduledAt) : NaN;
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
};

/** The matches being played first, then by time (no time last), then as the server sent them. */
export function sortForScorer(list: readonly ListedMatch[]): ListedMatch[] {
  const rank = (m: ListedMatch) => (m.status === 'live' ? 0 : m.status === 'paused' ? 1 : 2);
  return list
    .map((m, i) => ({ m, i, t: timeOf(m) }))
    .sort((x, y) => rank(x.m) - rank(y.m) || (x.t === y.t ? x.i - y.i : x.t - y.t))
    .map((x) => x.m);
}

/** The first match not started yet on every court, by its time. A match without a court or a time cannot be "next". */
export function nextUp(list: readonly ListedMatch[]): ListedMatch[] {
  const seen = new Set<string>();
  return sortForScorer(list).filter((m) => {
    if (inPlay(m) || !m.courtId || timeOf(m) === Number.POSITIVE_INFINITY || seen.has(m.courtId)) return false;
    seen.add(m.courtId);
    return true;
  });
}

export function filterMatches(list: readonly ListedMatch[], f: { tournamentId: string | null; courtId: string | null; show: ShowKind }): ListedMatch[] {
  const here = list.filter((m) => (f.tournamentId === null || m.tournamentId === f.tournamentId) && (f.courtId === null || m.courtId === f.courtId));
  if (f.show === 'next') return nextUp(here);
  return sortForScorer(f.show === 'playing' ? here.filter(inPlay) : here);
}

/** The courts of the listed matches, for the filter ("Court 1", with the tournament when two tournaments are listed). */
export function courtChoices(list: readonly ListedMatch[]): { id: string; label: string }[] {
  const many = new Set(list.map((m) => m.tournamentId)).size > 1;
  const out = new Map<string, string>();
  for (const m of list) if (m.courtId) out.set(m.courtId, `${m.courtLabel ?? 'Court'}${many ? `, ${m.tournamentName}` : ''}`);
  return [...out].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
}

/** The tournament an address names, by id or by slug. null = not found (or not given to this person). */
export function tournamentOf(key: string, list: readonly ListedMatch[], known: readonly { id: string; slug: string; name: string }[]): { id: string; name: string } | null {
  const k = known.find((t) => t.id === key || t.slug === key);
  if (k) return { id: k.id, name: k.name };
  const m = list.find((x) => x.tournamentId === key);
  return m ? { id: m.tournamentId, name: m.tournamentName } : null;
}

// ----------------------------------------------------------------------------- "-1" for one side

export type MinusOne =
  | { act: 'undo' }
  /** Opens the correction form with this score; the scorer says who is serving, so nothing is corrected silently. */
  | { act: 'fix'; a: number; b: number }
  | { act: 'none' };

/** What "-1" for a side means now: the plain undo when that side won the last rally, otherwise a correction to check first. */
export function minusOne(m: ConsoleModel, side: Side): MinusOne {
  const t = shownTracked(m);
  const can = abilities(m);
  if (!t) return { act: 'none' };
  // the last thing recorded must be that side's rally: undoing a correction would take back the whole correction, not one point
  if (t.hist.at(-1)?.kind === 'r' && t.state.lastRallyWinner === side) return can.undo ? { act: 'undo' } : { act: 'none' };
  const cur = t.state.current;
  if (!can.correct || !cur || (side === 'A' ? cur.a : cur.b) === 0) return { act: 'none' };
  return { act: 'fix', a: cur.a - (side === 'A' ? 1 : 0), b: cur.b - (side === 'B' ? 1 : 0) };
}

/** The rules' own sentences say "side A"; the scorer reads the name. */
export function withNames(text: string, names: Readonly<{ A: string; B: string }>): string {
  return text.replace(/\bside ([AB])\b/gi, (_all, s: string) => names[s.toUpperCase() as Side]);
}

/** Two +1 taps this close together are one tap that bounced: no rally is that short. */
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_TEXT = 'Two taps came at the same moment, so only one point was counted.';
export const isDoubleTap = (lastAt: number | null, now: number): boolean => lastAt !== null && now >= lastAt && now - lastAt < DOUBLE_TAP_MS;

// ----------------------------------------------------------------------------- sending again

export interface RetryPlan {
  key: string;
  tries: number;
  /** When this tap is sent again (ms since 1970). */
  at: number;
}

/**
 * When the first waiting tap is sent (again). `now` true = the connection just came back: at once. A new tap made meanwhile does not
 * push the time back.
 */
export function planSend(head: Pick<PendingTap, 'key' | 'tries'>, prev: RetryPlan | null, nowMs: number, atOnce: boolean): RetryPlan {
  if (head.tries === 0 || atOnce) return { key: head.key, tries: head.tries, at: nowMs };
  if (prev && prev.key === head.key && prev.tries === head.tries) return prev;
  return { key: head.key, tries: head.tries, at: nowMs + retryDelayMs(head.tries) };
}

/** Taps that would be lost by leaving this match now. */
export const wouldBeLost = (m: ConsoleModel | null): number => (m && !m.needsReload ? m.queue.length : 0);
