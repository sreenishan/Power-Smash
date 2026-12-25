// The console for one match (D-113, D-159), made for one hand at the court: two big buttons (a point to side A or side B), a small "-1"
// for each side, Undo, and Start / Pause / Resume / Finish. The engine's cues (interval at 11, change of ends, who serves from which
// court) are shown after every tap. Taps are sent one at a time with their own key; with no connection they wait (in memory) and are
// sent again by themselves (logic.ts). Finishing writes the result from the rally log; the owner and organizers can confirm it in the
// same press (finish.ts), a scorer only saves it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LiveEndStatus, LiveScoringAdminStore } from '../../../lib/admin/live-scoring/types';
import { overlayUrl } from '../../../lib/live-scores/in-build';
import { newTapKey } from '../../../lib/live-scores/rules';
import type { LiveState } from '../../../lib/competition/scoring';
import type { Side } from '../../../lib/competition/types';
import { Badge, btnCls, Button, Confirm, cx, Field, Icon, cardCls, inputCls, useAdmin } from '../../ui';
import { compHash, failureText } from '../competition/logic';
import { ErrorText, useCompetitionCaps } from '../competition/shared';
import { CALL_TIMEOUT_MS, guardLeaving, keepAwake, noAnswer, TAP_TIMEOUT_MS, withTimeout, type LeaveGuard } from './device';
import { CHANGED_TEXT, confirmMatch, finishMatch, hasEnded, UNKNOWN_TEXT, winnerOf, type Ending, type FinishOutcome } from './finish';
import {
  abilities,
  answer,
  DOUBLE_TAP_TEXT,
  enqueue,
  isDoubleTap,
  loadQueue,
  minusOne,
  newModel,
  planSend,
  saveQueue,
  scoreLine,
  sendingHalted,
  shownCues,
  shownTracked,
  STATUS_REASON,
  STATUS_WORDS,
  withNames,
  wouldBeLost,
  type ConsoleModel,
  type RetryPlan,
  type StorageLike,
} from './logic';

const SIDES = ['A', 'B'] as const;

export function ScoringConsole({ store, matchId, onBack, storage = null }: { store: LiveScoringAdminStore; matchId: string; onBack: () => void; storage?: StorageLike | null }) {
  const { actor } = useAdmin();
  const [model, setModel] = useState<ConsoleModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [wake, setWake] = useState(0);
  const wakeDone = useRef(0);
  const plan = useRef<RetryPlan | null>(null);

  const load = useCallback(async () => {
    const r = await withTimeout(() => store.liveScoringMatch({ matchId }, actor), CALL_TIMEOUT_MS);
    if (!r.ok) {
      setLoadError(noAnswer(r) ? 'The match could not be loaded. Check the connection and try again.' : failureText(r));
      return;
    }
    setLoadError(null);
    setModel(newModel(r.data, loadQueue(storage, matchId)));
  }, [store, matchId, actor, storage]);

  useEffect(() => {
    void load();
  }, [load]);

  // keep the waiting taps across a reload, only when a store was passed in (none today)
  useEffect(() => {
    if (model) saveQueue(storage, matchId, model.queue);
  }, [model, matchId, storage]);

  // send the first waiting tap; one at a time, in order
  useEffect(() => {
    // signed out or no access: stop sending (no loop of refused sends); the waiting count stays on screen
    if (!model || sending || model.needsReload || model.queue.length === 0 || sendingHalted(model)) return;
    const head = model.queue[0]!;
    const run = async () => {
      setSending(true);
      const base = { matchId, kind: head.kind, side: head.side, key: head.key, expectedSeq: head.expectedSeq };
      const r = await withTimeout(
        () => store.liveScoringScore(actor, head.kind === 'correction' && head.pointsA !== undefined && head.pointsB !== undefined ? { ...base, pointsA: head.pointsA, pointsB: head.pointsB } : base),
        TAP_TIMEOUT_MS,
      );
      setSending(false);
      setModel((m) => (m && m.queue[0]?.key === head.key ? answer(m, r) : m));
    };
    // a connection that came back (also while the last try was still hanging) sends at once
    plan.current = planSend(head, plan.current, Date.now(), wake !== wakeDone.current);
    wakeDone.current = wake;
    const wait = plan.current.at - Date.now();
    if (wait <= 0) {
      void run();
      return;
    }
    const timer = setTimeout(() => void run(), wait);
    return () => clearTimeout(timer);
  }, [model, sending, store, actor, matchId, wake]);

  // the connection is back, or the phone was picked up again: try at once
  useEffect(() => {
    const on = () => setWake((n) => n + 1);
    const seen = () => {
      if (document.visibilityState === 'visible') on();
    };
    window.addEventListener('online', on);
    document.addEventListener('visibilitychange', seen);
    return () => {
      window.removeEventListener('online', on);
      document.removeEventListener('visibilitychange', seen);
    };
  }, []);

  // the screen stays on while the match is being played
  const playing = model !== null && (model.data.status === 'live' || model.data.status === 'paused');
  useEffect(() => (playing ? keepAwake({ wakeLock: navigator.wakeLock, doc: document }) : undefined), [playing]);

  // leaving now would lose the taps that still wait: ask first
  const waiting = wouldBeLost(model);
  const guard = useRef<LeaveGuard | null>(null);
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  useEffect(() => {
    if (waiting === 0) {
      setLeavingTo(null);
      return;
    }
    const g = guardLeaving(window, setLeavingTo);
    guard.current = g;
    return () => g.remove();
  }, [waiting > 0]);

  if (loadError) {
    return (
      <div className="flex flex-col gap-3">
        <ErrorText text={loadError} />
        <Button onClick={() => void load()}>Try again</Button>
        <Button onClick={onBack}>Back to the matches</Button>
      </div>
    );
  }
  if (!model) return <p className="text-fg-muted" aria-live="polite">Loading...</p>;
  return (
    <>
      {leavingTo !== null ? (
        <Confirm
          title="Leave this match?"
          body={leaveText(waiting)}
          confirmLabel="Leave and lose them"
          danger
          onConfirm={() => guard.current?.go(leavingTo)}
          onCancel={() => setLeavingTo(null)}
        />
      ) : null}
      <ConsoleBody model={model} setModel={setModel} store={store} onBack={onBack} reload={load} />
    </>
  );
}

/** Shown before the page is left while taps wait. */
export const leaveText = (waiting: number): string => `${waiting === 1 ? '1 tap has' : `${waiting} taps have`} not been sent yet and will be lost if you leave. Stay here until the connection is back.`;

/** The end dialog: how it ended (null = not chosen yet) and whether it is confirmed now, later, or asked. */
interface Finishing {
  choice: { status: LiveEndStatus; side: Side | null } | null;
  confirm: 'now' | 'later' | 'ask';
}

export function ConsoleBody({
  model,
  setModel,
  store,
  onBack,
  reload,
  start,
}: {
  model: ConsoleModel;
  setModel: (m: ConsoleModel) => void;
  store: LiveScoringAdminStore;
  onBack: () => void;
  reload: () => Promise<void>;
  /** Opens a dialog at once (render tests). */
  start?: { finishing?: Finishing; walkover?: boolean };
}) {
  const { actor, client, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const [finishing, setFinishing] = useState<Finishing | null>(start?.finishing ?? null);
  const [walkover, setWalkover] = useState<{ winner: Side | null } | null>(start?.walkover ? { winner: null } : null);
  const [asking, setAsking] = useState(false);
  const [ended, setEnded] = useState<Ending | null>(null);
  const [lines, setLines] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const lastPoint = useRef<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fix, setFix] = useState<{ a: string; b: string; server: Side | null; minus: Side | null } | null>(null);
  const d = model.data;
  const can = abilities(model);
  const tracked = shownTracked(model);
  const state = tracked?.state ?? null;
  const cues = shownCues(model);
  const lastIsCorrection = tracked?.hist.at(-1)?.kind === 'c';
  const name = (s: Side) => d.sides[s];
  const mayConfirm = caps.confirmResult;
  const over = hasEnded(d.status);

  const add = (r: ReturnType<typeof enqueue>): boolean => {
    setProblem(r.ok ? null : withNames(r.reason, d.sides));
    if (r.ok) setModel(r.model);
    return r.ok;
  };
  const tap = (kind: 'rally' | 'undo' | 'first_server', side: Side | null) => {
    if (kind === 'rally') {
      const now = Date.now();
      if (isDoubleTap(lastPoint.current, now)) return setProblem(DOUBLE_TAP_TEXT);
      lastPoint.current = now;
    }
    if (add(enqueue(model, kind, side, newTapKey()))) setFix(null);
  };
  const minus = (side: Side) => {
    const m = minusOne(model, side);
    if (m.act === 'undo') tap('undo', null);
    if (m.act === 'fix') {
      setFix({ a: String(m.a), b: String(m.b), server: null, minus: side });
      setProblem(null);
    }
  };
  /** One call at a time, also when a button is pressed twice before the screen changes. */
  const once = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const status = (action: 'start' | 'pause' | 'resume') =>
    once(async () => {
      const r = await withTimeout(() => store.liveScoringStatus(actor, { matchId: d.matchId, action, endStatus: null, retiringSide: null, expectedRevision: d.revision, reason: STATUS_REASON[action] }), CALL_TIMEOUT_MS);
      if (r.ok) {
        setProblem(null);
        setModel(newModel(r.data, model.queue));
        bump();
        return;
      }
      if (r.code !== 'STALE' && !noAnswer(r)) return setProblem(failureText(r));
      // the press may have worked and only its answer was lost: show the match as it really stands
      const fresh = await withTimeout(() => store.liveScoringMatch({ matchId: d.matchId }, actor), CALL_TIMEOUT_MS);
      if (!fresh.ok) {
        setModel({ ...model, needsReload: true, problem: UNKNOWN_TEXT });
        return;
      }
      setModel(newModel(fresh.data, model.queue));
      setProblem(fresh.data.status === (action === 'pause' ? 'paused' : 'live') ? null : r.code === 'STALE' ? CHANGED_TEXT : 'No answer came back and nothing changed. Try again.');
    });
  const show = (o: FinishOutcome) => {
    setFinishing(null);
    setWalkover(null);
    setAsking(false);
    if (o.state === 'unknown') {
      setModel({ ...model, needsReload: true, problem: o.problem });
      return;
    }
    setModel(newModel(o.data));
    setLines(o.state === 'confirmed' ? o.lines : null);
    setProblem(o.state === 'confirmed' ? null : o.problem);
    if (o.state === 'saved' && !o.problem) notify(mayConfirm ? 'The result is saved. It goes on the website after it is confirmed.' : 'The result is saved. The organizer or the owner confirms it.');
    if (o.state !== 'open') bump();
  };
  const deps = { live: store, results: client, actor };
  const finish = (ending: Ending | null, confirmNow: boolean) => {
    if (!ending) return setProblem(walkover ? 'Choose who goes through.' : 'Choose how the match ended.');
    setEnded(ending);
    setProblem(null);
    void once(async () => show(await finishMatch(deps, d, ending, confirmNow)));
  };
  const saveFix = () => {
    if (!fix) return;
    if (!/^\d{1,2}$/.test(fix.a) || !/^\d{1,2}$/.test(fix.b)) return setProblem('Type both scores as numbers from 0 to 30.');
    if (!fix.server) return setProblem('Say who is serving now.');
    if (add(enqueue(model, 'correction', fix.server, newTapKey(), { pointsA: Number(fix.a), pointsB: Number(fix.b) }))) setFix(null);
  };
  const openFinish = (f: Finishing) => {
    setFinishing(f);
    setWalkover(null);
    setProblem(null);
  };
  const matchesTab = compHash({ view: 'event', eventId: d.eventId, tab: 'matches' });
  const dialogEnding: Ending | null = finishing ? (finishing.choice ? { kind: 'end', ...finishing.choice } : null) : walkover?.winner ? { kind: 'walkover', winner: walkover.winner } : null;
  const dialogProblem = finishing || walkover || asking ? problem : null;

  return (
    <div className="ps-console flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="text-h4 font-bold text-heading">{d.label}</h2>
          <p className="text-small text-fg-muted">{d.tournamentName}{d.courtLabel ? ` · ${d.courtLabel}` : ''}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={d.confirmed ? 'good' : d.status === 'live' ? 'live' : 'neutral'}>{d.confirmed ? 'Result confirmed' : (STATUS_WORDS[d.status] ?? d.status)}</Badge>
          <Button small onClick={onBack}>Back to the matches</Button>
        </div>
      </header>

      {over && winnerOf(d, ended) ? (
        <p className="ps-console-winner"><Icon name="trophy" size={28} /><span className="min-w-0 break-words"><span className="block text-small font-semibold">Winner</span>{name(winnerOf(d, ended)!)}</span></p>
      ) : null}
      <ScoreTable state={state} names={d.sides} saved={scoreLine(d.snapshot)} />

      {over ? null : (
        <>
          <ServiceIndicator state={state} names={d.sides} />
          <div role="status" aria-live="polite" className="ps-admin-callout ps-admin-callout-info flex-col !gap-0 font-bold">
            {cues.length > 0 ? cues.map((c) => <p key={c}>{c}</p>) : <p>Ready.</p>}
          </div>
        </>
      )}

      {model.queue.length > 0 && (
        <p className="text-small font-semibold" aria-live="polite">
          {model.queue.length === 1 ? '1 tap waiting to be sent.' : `${model.queue.length} taps waiting to be sent.`}
        </p>
      )}
      <ErrorText text={model.problem ?? (dialogProblem ? null : problem)} />
      {model.needsReload && (
        <Button variant="primary" onClick={() => void reload()}>
          Reload the match
        </Button>
      )}

      {over ? (
        <section className={cx(cardCls, 'flex flex-col gap-3')} aria-label="Result">
          <div role="status" aria-live="polite" className="flex flex-col gap-1 font-semibold">
            {(lines ?? [d.confirmed ? 'The result is confirmed.' : mayConfirm ? 'The result is saved but not confirmed.' : 'The result is saved. The organizer or the owner confirms it.']).map((l) => <p key={l}>{l}</p>)}
          </div>
          {!d.confirmed && d.status === 'abandoned' ? <p className="text-small text-fg-muted">An abandoned match cannot be confirmed: record a walkover or a new result on the Matches tab.</p> : null}
          {!d.confirmed && mayConfirm && d.status !== 'abandoned' && !model.needsReload && !asking ? (
            <Button variant="primary" onClick={() => { setAsking(true); setProblem(null); }}>
              Confirm the result
            </Button>
          ) : null}
          {asking ? (
            <Confirm
              title="Confirm the result?"
              body={<FinalWarning state={state} names={d.sides} winner={winnerOf(d, ended)} withScore={d.status !== 'walkover'} />}
              confirmLabel="Confirm the result"
              busy={busy}
              onConfirm={() => void once(async () => show(await confirmMatch(deps, d, ended)))}
              onCancel={() => setAsking(false)}
            />
          ) : null}
          <a href={matchesTab} className={btnCls('quiet')}>
            {caps.matchVideo ? 'Matches tab: YouTube link and details' : 'Open the Matches tab'}
          </a>
          <Button onClick={onBack}>Score another match</Button>
        </section>
      ) : (
        <>
          {can.firstServer && (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-small font-semibold text-heading">Who serves first?</legend>
              <div className="grid grid-cols-2 gap-2">
                {SIDES.map((s) => <Button key={s} className="min-w-0 break-words" onClick={() => tap('first_server', s)}>{name(s)}</Button>)}
              </div>
            </fieldset>
          )}

          <div className="grid grid-cols-2 gap-3">
            {SIDES.map((s) => (
              <Button key={s} variant="primary" disabled={!can.point} onClick={() => tap('rally', s)} className="ps-console-point min-h-[6rem] min-w-0 flex-col break-words !px-2 py-3">
                Point to {name(s)}
                <span aria-hidden="true" className="ps-num text-h2 font-extrabold">+1</span>
              </Button>
            ))}
            {SIDES.map((s) => (
              <Button key={`minus-${s}`} small disabled={minusOne(model, s).act === 'none'} onClick={() => minus(s)} className="min-w-0 break-words !px-2 py-2">
                -1 for {name(s)}
              </Button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Button disabled={!can.undo} onClick={() => tap('undo', null)} className="min-h-[3.5rem]">
              {lastIsCorrection ? 'Undo the correction' : 'Undo the last point'}
            </Button>
            <Button
              disabled={!can.correct}
              onClick={() => {
                const cur = state?.current ?? { a: 0, b: 0 };
                setFix({ a: String(cur.a), b: String(cur.b), server: state?.server ?? null, minus: null });
                setProblem(null);
              }}
              className="min-h-[3.5rem]"
            >
              Correct the score
            </Button>
          </div>
          {fix && (
            <fieldset className={cx(cardCls, 'flex min-w-0 flex-col gap-3')}>
              <legend className="text-small font-semibold text-heading">Correct this game's score (game {state?.gameNumber ?? 1})</legend>
              {fix.minus ? (
                <p className="font-semibold" role="status">{name(fix.minus)} did not win the last point, so check this score and say who is serving, then save it.</p>
              ) : (
                <p className="text-small text-fg-muted">Finished games stay as they are. To end a game, set the score before the last point, then tap the point.</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                {SIDES.map((sd) => (
                  <Field key={sd} label={name(sd)} htmlFor={`ps-fix-${sd}`}>
                    <input
                      id={`ps-fix-${sd}`}
                      className={inputCls}
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      value={sd === 'A' ? fix.a : fix.b}
                      onChange={(e) => setFix({ ...fix, [sd === 'A' ? 'a' : 'b']: e.target.value.replace(/\D/g, '') })}
                    />
                  </Field>
                ))}
              </div>
              <p className="text-small font-semibold text-heading">Who is serving now?</p>
              <div className="grid grid-cols-2 gap-2">
                {SIDES.map((sd) => (
                  <Button key={sd} className="min-w-0 break-words" variant={fix.server === sd ? 'primary' : 'quiet'} onClick={() => setFix({ ...fix, server: sd })}>
                    {fix.server === sd ? `✓ ${name(sd)} serving` : `${name(sd)} serving`}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={saveFix}>
                  Save the correction
                </Button>
                <Button onClick={() => setFix(null)}>Cancel</Button>
              </div>
            </fieldset>
          )}

          <div className="flex flex-wrap gap-2">
            {can.start && (
              <Button variant="primary" busy={busy} onClick={() => void status('start')}>
                Start the match
              </Button>
            )}
            {can.pause && (
              <Button busy={busy} onClick={() => void status('pause')}>
                Pause
              </Button>
            )}
            {can.resume && (
              <Button variant="primary" busy={busy} onClick={() => void status('resume')}>
                Resume
              </Button>
            )}
          </div>

          {!finishing && !walkover && (can.end || can.walkover) ? (
            <section aria-label="Finish" className="flex flex-col gap-3">
              {can.end && state?.matchOver ? (
                <>
                  {mayConfirm ? (
                    <Button variant="primary" className="min-h-[3.5rem]" onClick={() => openFinish({ choice: { status: 'completed', side: null }, confirm: 'now' })}>
                      Finish and save match
                    </Button>
                  ) : null}
                  <Button variant={mayConfirm ? 'quiet' : 'primary'} className="min-h-[3.5rem]" onClick={() => openFinish({ choice: { status: 'completed', side: null }, confirm: 'later' })}>
                    Finish, confirm later
                  </Button>
                </>
              ) : null}
              {can.end && !state?.matchOver ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {SIDES.map((s) => (
                      <Button key={s} small className="min-w-0 break-words !px-2 py-2" onClick={() => openFinish({ choice: { status: 'retired', side: s }, confirm: mayConfirm ? 'ask' : 'later' })}>
                        Retired: {name(s)}
                      </Button>
                    ))}
                  </div>
                  <Button variant="danger" onClick={() => openFinish({ choice: null, confirm: mayConfirm ? 'ask' : 'later' })}>
                    End the match
                  </Button>
                </>
              ) : null}
              {can.walkover && caps.recordResult ? (
                <Button onClick={() => { setWalkover({ winner: null }); setProblem(null); }}>Walkover</Button>
              ) : null}
            </section>
          ) : null}

          {finishing || walkover ? (
            <FinishDialog
              title={walkover ? 'Walkover: who goes through?' : 'End the match?'}
              canConfirm={mayConfirm && (walkover !== null || (finishing?.confirm !== 'later' && finishing?.choice?.status !== 'abandoned'))}
              canSave={walkover !== null || finishing?.confirm !== 'now' || finishing.choice?.status === 'abandoned'}
              busy={busy}
              problem={dialogProblem}
              warning={<FinalWarning state={state} names={d.sides} winner={dialogEnding ? endingWinner(dialogEnding, state) : null} withScore={!walkover} />}
              onFinish={(now) => finish(dialogEnding, now)}
              onCancel={() => { setFinishing(null); setWalkover(null); setProblem(null); }}
            >
              {walkover ? (
                <fieldset className="mt-3 flex flex-col gap-2">
                  <legend className="font-bold">Who goes through? The other side did not play.</legend>
                  {SIDES.map((s) => (
                    <Choice key={s} group="walkover-choice" checked={walkover.winner === s} onChange={() => setWalkover({ winner: s })}>
                      {name(s)} goes through
                    </Choice>
                  ))}
                </fieldset>
              ) : (
                <fieldset className="mt-3 flex flex-col gap-2">
                  <legend className="font-bold">How did it end?</legend>
                  {(
                    [
                      ['completed', null, state?.matchOver ? `Finished: ${state.winner ? name(state.winner) : ''} won` : 'Finished (not possible yet: nobody has won)'],
                      ['retired', 'A', `${name('A')} retired`],
                      ['retired', 'B', `${name('B')} retired`],
                      ['abandoned', null, 'Abandoned (no winner)'],
                    ] as const
                  ).map(([st, sd, text]) => (
                    <Choice
                      key={`${st}-${sd ?? ''}`}
                      group="end-choice"
                      checked={finishing?.choice?.status === st && finishing.choice.side === sd}
                      // a match that somebody has won is finished, not retired or abandoned
                      disabled={st === 'completed' ? !state?.matchOver : state?.matchOver === true}
                      onChange={() => finishing && setFinishing({ ...finishing, choice: { status: st, side: sd } })}
                    >
                      {text}
                    </Choice>
                  ))}
                </fieldset>
              )}
            </FinishDialog>
          ) : null}

          {(state?.games.length ?? 0) > 0 ? (
            <p className="text-small text-fg-muted">
              A finished game cannot be changed here: press &quot;Finish, confirm later&quot;, then use &quot;Change the result&quot; on the <a href={matchesTab}>Matches tab</a> before the result is confirmed.
            </p>
          ) : null}
        </>
      )}

      <OverlayLinks matchId={d.matchId} courtId={d.courtId} courtLabel={d.courtLabel} />
    </div>
  );
}

const endingWinner = (e: Ending, state: LiveState | null): Side | null => (e.kind === 'walkover' ? e.winner : e.status === 'retired' ? (e.side === 'A' ? 'B' : 'A') : e.status === 'completed' ? (state?.winner ?? null) : null);

/** The score table: one column per game, the game being played marked with a word, a border and a tint. */
function ScoreTable({ state, names, saved }: { state: LiveState | null; names: { A: string; B: string }; saved: string }) {
  const points = state && !state.matchOver ? state.current : null;
  const of = (g: { a: number; b: number }, s: Side) => (s === 'A' ? g.a : g.b);
  const ahead = (g: { a: number; b: number }, s: Side) => of(g, s) > of(g, s === 'A' ? 'B' : 'A');
  return (
    <section className={cx(cardCls, 'ps-console-board')} aria-label="Score">
      <table className="w-full text-center ps-num">
        <caption className="sr-only">Score</caption>
        <thead>
          <tr>
            <th scope="col" className="text-left"><span className="sr-only">Side</span></th>
            {(state?.games ?? []).map((_, i) => (
              <th scope="col" key={i}>Game {i + 1}</th>
            ))}
            {points && <th scope="col" aria-current="true" className="is-now">Game {state?.gameNumber} now</th>}
          </tr>
        </thead>
        <tbody>
          {SIDES.map((s) => (
            <tr key={s}>
              <th scope="row">
                {names[s]}
                {state?.server === s ? <span className="block text-small font-semibold text-link"> (serving)</span> : null}
              </th>
              {(state?.games ?? []).map((g, i) => (
                <td key={i} className={cx('ps-console-game', ahead(g, s) && 'is-ahead')}>{of(g, s)}</td>
              ))}
              {points && <td className={cx('ps-console-now', ahead(points, s) && 'is-ahead')}>{of(points, s)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-small text-fg-muted">Saved on the server: {saved}</p>
    </section>
  );
}

/** Who serves and from which court, as words and as a small half court with the serving box filled (seen from behind the server). */
function ServiceIndicator({ state, names }: { state: LiveState | null; names: { A: string; B: string } }) {
  if (!state?.server || !state.serviceCourt) return null;
  const right = state.serviceCourt === 'right';
  return (
    <p className="flex items-center gap-3 font-semibold">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 48 32" width={48} height={32} className="shrink-0 text-heading">
        <rect x="1" y="1" width="46" height="30" fill="none" stroke="currentColor" strokeWidth="2" />
        <rect x={right ? 24 : 1} y="1" width="23" height="30" fill="currentColor" />
        <path d="M24 1v30" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span className="min-w-0 break-words">
        Serving: {names[state.server]}, {state.serviceCourt} court
      </span>
    </p>
  );
}

function FinalWarning({ state, names, winner, withScore }: { state: LiveState | null; names: { A: string; B: string }; winner: Side | null; withScore: boolean }) {
  const games = [...(state?.games ?? []), ...(state && !state.matchOver && state.current && state.current.a + state.current.b > 0 ? [state.current] : [])];
  return (
    <>
      <strong>A confirmed result cannot be changed.</strong>
      {withScore && games.length > 0 ? ` Score: ${games.map((g) => `${g.a}-${g.b}`).join(', ')}.` : ''}
      {winner ? ` ${names[winner]} wins.` : ''}
    </>
  );
}

function Choice({ group, checked, disabled, onChange, children }: { group: string; checked: boolean; disabled?: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-tap items-center gap-2">
      <input type="radio" name={group} className="h-5 w-5 shrink-0" checked={checked} disabled={disabled} onChange={onChange} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  );
}

/** One question before the match is ended. A role that may confirm gets both ways; a scorer only saves. */
function FinishDialog(props: { title: string; canConfirm: boolean; canSave: boolean; busy: boolean; problem: string | null; warning: ReactNode; onFinish: (confirmNow: boolean) => void; onCancel: () => void; children: ReactNode }) {
  return (
    <Confirm
      title={props.title}
      body={props.canConfirm ? <>&quot;Finish and save match&quot; saves the result and confirms it. {props.warning}</> : 'The score is saved as the result. It goes on the website only after it is confirmed. This cannot be undone here.'}
      confirmLabel={props.canConfirm ? 'Finish and save match' : 'Finish, confirm later'}
      busy={props.busy}
      onConfirm={() => props.onFinish(props.canConfirm)}
      onCancel={props.onCancel}
    >
      {props.children}
      <ErrorText text={props.problem} />
      {props.canConfirm && props.canSave ? (
        <Button className="mt-3" disabled={props.busy} onClick={() => props.onFinish(false)}>
          Finish, confirm later
        </Button>
      ) : null}
    </Confirm>
  );
}

/**
 * The OBS overlay addresses for this match and its court (D-131), to paste into an OBS "Browser Source" (1920 x 1080). The court link
 * follows whichever match is live on that court, so it can stay in OBS for the whole day.
 */
function OverlayLinks({ matchId, courtId, courtLabel }: { matchId: string; courtId: string | null; courtLabel: string | null }) {
  const { notify } = useAdmin();
  const origin = typeof window === 'undefined' ? 'https://powersmash.in' : window.location.origin;
  const links: { label: string; url: string }[] = [
    ...(courtId ? [{ label: `${courtLabel ?? 'This court'} (follows the live match on the court)`, url: overlayUrl(origin, 'court', courtId) }] : []),
    { label: 'This match only', url: overlayUrl(origin, 'match', matchId) },
  ];
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Overlay link copied. In OBS: Sources, +, Browser, paste it as the URL, width 1920, height 1080.');
    } catch {
      notify('Copy did not work here: press and hold the link to copy it.');
    }
  };
  return (
    <details className={cardCls}>
      <summary className="min-h-tap cursor-pointer text-small font-semibold text-heading">Scoreboard overlay for OBS</summary>
      <p className="mt-2 text-small text-fg-muted">
        A transparent scoreboard for your live stream. Add &quot;&amp;pos=br&quot; to move it to the bottom right, or &quot;&amp;scale=1.5&quot; to make it bigger.
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.url} className="flex flex-col gap-1">
            <span className="text-small">{l.label}</span>
            <code className="break-all text-small">{l.url}</code>
            <Button small onClick={() => void copy(l.url)} className="self-start">
              Copy link
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
