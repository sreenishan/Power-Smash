// Ending a match from the scoring console (D-159): save the result (the rally log, or a walkover), and for a role that may do it confirm
// it in the same press. Two server calls, so this file decides what is true after each one, also when an answer is lost: the match is
// then loaded again and its real state is shown. Pure apart from the calls passed in.
import type { CompetitionAdminStore, ConfirmResultResult } from '../../../lib/admin/competition/types';
import type { LiveConsoleDto, LiveEndStatus, LiveScoringAdminStore } from '../../../lib/admin/live-scoring/types';
import type { Actor, StoreResult } from '../../../lib/admin/types';
import type { Side } from '../../../lib/competition/types';
import { failureText, UPDATE_MATCHES_LABEL } from '../competition/logic';
import { byRole } from '../competition/shared';
import { CALL_TIMEOUT_MS, noAnswer, withTimeout } from './device';
import { STATUS_REASON } from './logic';

export type ConsoleData = LiveConsoleDto;

export type Ending = { kind: 'end'; status: LiveEndStatus; side: Side | null } | { kind: 'walkover'; winner: Side };

export type FinishOutcome =
  | { state: 'confirmed'; data: ConsoleData; lines: string[] }
  /** Saved, not confirmed. `problem` says why when confirming was asked for. */
  | { state: 'saved'; data: ConsoleData; problem: string | null }
  /** Nothing was ended: `data` is the match as it stands. */
  | { state: 'open'; data: ConsoleData; problem: string }
  /** No answer at all: it is not known. */
  | { state: 'unknown'; problem: string };

export interface FinishDeps {
  live: Pick<LiveScoringAdminStore, 'liveScoringMatch' | 'liveScoringStatus'>;
  results: Pick<CompetitionAdminStore, 'competitionRecordResult' | 'competitionConfirmResult'>;
  actor: Actor;
  timeoutMs?: number;
}

const ENDED: ReadonlySet<string> = new Set(['completed', 'walkover', 'retired', 'abandoned']);
export const hasEnded = (status: string): boolean => ENDED.has(status);

export const SAVED_NOT_CONFIRMED = 'The result is saved but not confirmed.';
export const UNKNOWN_TEXT = 'No answer came back, so it is not known whether that was saved. Check the connection, then reload the match to see how it stands.';
export const NOT_ENDED_TEXT = 'No answer came back, and the match has not ended. Try again.';
export const CHANGED_TEXT = 'The match was changed on another device. This is how it stands now; check it before you go on.';

export const winnerOf = (data: ConsoleData, ending: Ending | null): Side | null => {
  if (ending?.kind === 'walkover') return ending.winner;
  if (ending?.kind === 'end' && ending.status === 'retired' && ending.side) return ending.side === 'A' ? 'B' : 'A';
  return data.status === 'completed' ? data.snapshot.winnerSide : null;
};

/** What the scorer reads after a confirmation: who moved on, and what happened to the knockout. */
export function confirmedLines(o: Pick<ConfirmResultResult, 'advanced' | 'problems'> & Partial<Pick<ConfirmResultResult, 'knockout'>>, winner: string | null): string[] {
  const out = ['The result is confirmed.'];
  if (o.advanced.length > 0) out.push(`${winner ?? 'The winner'} has moved on in the draw.`);
  if (o.knockout && 'created' in o.knockout) out.push(`Every group is finished, so the knockout was made: ${o.knockout.created === 1 ? '1 match' : `${o.knockout.created} matches`}.`);
  if (o.knockout && 'blocked' in o.knockout) out.push(o.knockout.blocked);
  if (o.problems.length > 0) out.push(`Check: ${o.problems.join(' ')} Then press "${UPDATE_MATCHES_LABEL}" on the event.`);
  return out;
}

const load = (d: FinishDeps, matchId: string): Promise<StoreResult<ConsoleData>> => withTimeout(() => d.live.liveScoringMatch({ matchId }, d.actor), d.timeoutMs ?? CALL_TIMEOUT_MS);
const lost = (r: StoreResult<unknown>): boolean => !r.ok && (r.code === 'STALE' || noAnswer(r));

export async function confirmMatch(d: FinishDeps, data: ConsoleData, ending: Ending | null): Promise<FinishOutcome> {
  const winner = winnerOf(data, ending);
  const r = await withTimeout(
    () => d.results.competitionConfirmResult(d.actor, { matchId: data.matchId, expectedRevision: data.revision, reason: `Result confirmed ${byRole(d.actor.role)}` }),
    d.timeoutMs ?? CALL_TIMEOUT_MS,
  );
  if (r.ok) return { state: 'confirmed', data: { ...data, revision: r.data.revision, confirmed: true }, lines: confirmedLines(r.data, winner === null ? null : data.sides[winner]) };
  // an earlier press worked and only its answer was lost
  if (/already confirmed/i.test(r.errors?.form ?? '')) return { state: 'confirmed', data: { ...data, confirmed: true }, lines: ['The result is confirmed.'] };
  let now = data;
  if (lost(r)) {
    const fresh = await load(d, data.matchId);
    if (fresh.ok) {
      now = fresh.data;
      if (now.confirmed) return { state: 'confirmed', data: now, lines: ['The result is confirmed.'] };
      if (!hasEnded(now.status)) return { state: 'open', data: now, problem: CHANGED_TEXT };
    }
  }
  return { state: 'saved', data: now, problem: `${SAVED_NOT_CONFIRMED} ${noAnswer(r) ? 'No answer came back to the confirmation. Press "Confirm the result" to try again.' : failureText(r)}` };
}

export async function finishMatch(d: FinishDeps, data: ConsoleData, ending: Ending, confirmNow: boolean): Promise<FinishOutcome> {
  const ms = d.timeoutMs ?? CALL_TIMEOUT_MS;
  const { matchId, revision: expectedRevision } = data;
  let saved: ConsoleData;
  let refused: StoreResult<unknown> | null = null;
  if (ending.kind === 'end') {
    const r = await withTimeout(
      () => d.live.liveScoringStatus(d.actor, { matchId, action: 'end', endStatus: ending.status, retiringSide: ending.status === 'retired' ? ending.side : null, expectedRevision, reason: STATUS_REASON.end }),
      ms,
    );
    if (!r.ok) refused = r;
    saved = r.ok ? r.data : data;
  } else {
    const r = await withTimeout(
      () => d.results.competitionRecordResult(d.actor, { matchId, expectedRevision, status: 'walkover', games: [], walkoverWinner: ending.winner, retiringSide: null, reason: `Walkover recorded from the scoring console ${byRole(d.actor.role)}` }),
      ms,
    );
    if (!r.ok) refused = r;
    saved = r.ok ? { ...data, status: 'walkover', revision: r.data.revision } : data;
  }
  if (refused) {
    if (!lost(refused)) return { state: 'open', data, problem: failureText(refused) };
    const fresh = await load(d, matchId);
    if (!fresh.ok) return { state: 'unknown', problem: UNKNOWN_TEXT };
    if (fresh.data.confirmed) return { state: 'confirmed', data: fresh.data, lines: ['The result is confirmed.'] };
    // the first press worked and its answer was lost, or another device ended it: never confirm a result this person has not seen
    if (hasEnded(fresh.data.status)) return { state: 'saved', data: fresh.data, problem: confirmNow ? `${SAVED_NOT_CONFIRMED} Check it, then press "Confirm the result".` : null };
    return { state: 'open', data: fresh.data, problem: noAnswer(refused) ? NOT_ENDED_TEXT : CHANGED_TEXT };
  }
  return confirmNow ? confirmMatch(d, saved, ending) : { state: 'saved', data: saved, problem: null };
}
