// An event's matches: set a time and court, record a result game by game (checked live by the scoring engine, the same check the
// server makes), then confirm it. A confirmed result cannot be changed; only then does the winner move on in the draw.
// A match being scored live is typed here only after a question (saving ends the live scoring). The owner can link the Power Smash video of
// a match (D-160); the screen says when the website will keep that link hidden.
import { useMemo, useState } from 'react';
import type { AutoKnockout, CompetitionEventDetail, CompetitionMatchDto, ResultStatus } from '../../../lib/admin/competition/types';
import { maxGames, type Ruleset } from '../../../lib/competition/scoring';
import type { Side } from '../../../lib/competition/types';
import { gamesText, statusText } from '../../../components/competition/helpers';
import { Badge, btnCls, Button, Confirm, Empty, Field, Icon, cardCls, cx, inputCls, useAdmin } from '../../ui';
import {
  ABANDONED_NOTE,
  clockText,
  compHash,
  confirmResultNotice,
  draftFromMatch,
  emptyResultDraft,
  isBeingScored,
  knockoutStage,
  knockoutWords,
  liveResultCheck,
  matchSides,
  outcomeSentence,
  RESULT_STATUS_HELP,
  RESULT_STATUS_LABEL,
  scoreHref,
  videoHiddenReason,
  videoHref,
  whenText,
  type ResultDraft,
} from './logic';
import { ErrorText, Input, Note, OwnerJob, useAction, useCompetitionCaps, byRole } from './shared';
import { istInstant, splitIst } from '../../../lib/dates';

const RESULT_STATUSES: readonly ResultStatus[] = ['completed', 'walkover', 'retired', 'abandoned'];
const EDITABLE = new Set(['scheduled', 'ready', 'postponed']);
const HAS_RESULT = new Set(['completed', 'walkover', 'retired', 'abandoned']);

export function ResultsTab({ detail }: { detail: CompetitionEventDetail }) {
  const caps = useCompetitionCaps();
  const [waitingOnly, setWaitingOnly] = useState(false);
  /** What the last confirmed group result did to the knockout (kept here: the match card may leave the list once it is confirmed). */
  const [knockout, setKnockout] = useState<AutoKnockout>(null);
  const stage = knockoutStage(detail);
  const list = detail.matches.filter((m) => !waitingOnly || !m.confirmed);
  if (detail.matches.length === 0) {
    return caps.draw ? (
      <Empty>
        No matches yet. They are made when you publish the draw. <a href={compHash({ view: 'event', eventId: detail.event.id, tab: 'draw' })}>Go to the draw</a>.
      </Empty>
    ) : (
      <Empty>No matches yet. They appear here when the organizer publishes the draw.</Empty>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <label className="ps-admin-row flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2 font-medium">
        <input type="checkbox" className="h-5 w-5" checked={waitingOnly} onChange={(e) => setWaitingOnly(e.target.checked)} />
        Only matches without a confirmed result
      </label>
      {caps.schedule ? (
        <p className="text-small text-fg-muted">
          Set times for many matches at once under <a href={compHash({ view: 'tournament', tournamentId: detail.tournament.id })}>Courts and schedule</a>.
        </p>
      ) : null}
      {!caps.confirmResult ? <OwnerJob>You record results. The organizer or the owner checks each one and confirms it; times and courts are set by them too.</OwnerJob> : null}
      {knockout && 'created' in knockout ? <div role="status"><Note>{knockoutWords(knockout)} Its matches are in this list.</Note></div> : null}
      {stage === 'due' && caps.draw ? (
        <div role="status">
          <Note tone="warn">
            {knockout && 'blocked' in knockout ? knockout.blocked : 'Every group result is confirmed, but the knockout is not made yet.'} <a href={compHash({ view: 'event', eventId: detail.event.id, tab: 'draw' })}>Go to the Draw tab</a>.
          </Note>
        </div>
      ) : null}
      {list.length === 0 ? <Empty>Every result is confirmed.</Empty> : <div className="grid items-start gap-3 xl:grid-cols-2">{list.map((m) => <MatchCard key={m.id} m={m} detail={detail} onKnockout={setKnockout} />)}</div>}
    </div>
  );
}

function MatchCard({ m, detail, onKnockout }: { m: CompetitionMatchDto; detail: CompetitionEventDetail; onKnockout: (k: AutoKnockout) => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const [open, setOpen] = useState<'result' | 'live' | 'time' | 'confirm' | 'video' | null>(null);
  const act = useAction();
  const sides = matchSides(m, detail.entries);
  const bothKnown = m.sideA !== null && m.sideB !== null;
  const canRecord = caps.recordResult && !m.confirmed && bothKnown && m.status !== 'cancelled';
  // an abandoned match has no winner, so there is nothing to confirm: the card says what to do instead
  const abandoned = m.status === 'abandoned' && !m.confirmed;
  const canConfirm = caps.confirmResult && !m.confirmed && !abandoned && HAS_RESULT.has(m.status);
  const beingScored = isBeingScored(m);
  const liveScorer = caps.recordResult ? scoreHref(m) : null;
  const video = m.video ?? null;
  const canTime = caps.editMatch && !m.confirmed && EDITABLE.has(m.status);
  const score = gamesText(m.games);
  const confirm = async () => {
    const r = await act.run(() => client.competitionConfirmResult(actor, { matchId: m.id, expectedRevision: m.revision, reason: `Result confirmed ${byRole(actor.role)}` }));
    setOpen(null);
    if (!r) return;
    onKnockout(r.knockout ?? null);
    notify(confirmResultNotice(r));
    bump();
  };
  return (
    <article aria-label={`Match ${m.label}`} className={cardCls}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="ps-admin-code">{m.label}</p>
        <p className="flex flex-wrap gap-1.5">
          <Badge>{statusText(m.status)}</Badge>
          {HAS_RESULT.has(m.status) ? <Badge tone={m.confirmed ? 'good' : 'warn'}>{m.confirmed ? 'Result confirmed' : 'Result not confirmed yet'}</Badge> : null}
          {caps.matchVideo && video ? <Badge>Video linked</Badge> : null}
        </p>
      </div>
      <div className="ps-admin-match mt-3">
        <p className={cx('ps-admin-match-side', m.winnerSide === 'A' && 'is-winner')}><span className="ps-admin-match-name">{sides.a}</span>{m.winnerSide === 'A' ? <Icon name="check" size={18} /> : null}</p>
        <p className="ps-admin-vs px-3">versus</p>
        <p className={cx('ps-admin-match-side !border-t-0', m.winnerSide === 'B' && 'is-winner')}><span className="ps-admin-match-name">{sides.b}</span>{m.winnerSide === 'B' ? <Icon name="check" size={18} /> : null}</p>
        <p className="ps-admin-match-foot ps-num">{whenText(m.scheduledAt)}{m.courtLabel ? ` · ${m.courtLabel}` : ' · No court'}</p>
      </div>
      {score ? <p className="mt-3">Score: <span className="ps-admin-score">{score}</span>{m.winnerSide ? ` · winner: ${m.winnerSide === 'A' ? sides.a : sides.b}` : ''}</p> : m.status === 'walkover' && m.winnerSide ? <p className="mt-3 font-semibold">Walkover to {m.winnerSide === 'A' ? sides.a : sides.b}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {liveScorer && beingScored ? <a href={liveScorer} className={btnCls('primary', true)}>Open the live scorer</a> : null}
        {canRecord ? (
          <Button small variant={canConfirm || beingScored ? 'quiet' : 'primary'} onClick={() => setOpen(open === 'result' || open === 'live' ? null : beingScored ? 'live' : 'result')}>
            {open === 'result' ? 'Close the result form' : beingScored ? 'Type the result instead' : HAS_RESULT.has(m.status) ? 'Change the result' : 'Record result'}
          </Button>
        ) : null}
        {liveScorer && !beingScored ? <a href={liveScorer} className={btnCls('quiet', true)}>Score this match</a> : null}
        {canConfirm ? <Button small variant="primary" onClick={() => setOpen('confirm')}>Confirm result</Button> : null}
        {canTime ? <Button small onClick={() => setOpen(open === 'time' ? null : 'time')}>{open === 'time' ? 'Close time and court' : 'Time and court'}</Button> : null}
        {caps.matchVideo ? <Button small onClick={() => setOpen(open === 'video' ? null : 'video')}>{open === 'video' ? 'Close the video link' : 'YouTube video'}</Button> : null}
      </div>
      {!bothKnown && !m.confirmed ? <p className="mt-2 text-small text-fg-muted">The players are not known yet: they come from earlier results once those are confirmed.</p> : null}
      {beingScored ? <p className="mt-2 text-small text-fg-muted">This match is being scored live now.</p> : null}
      {abandoned ? <p className="mt-2 text-small">{ABANDONED_NOTE}</p> : null}
      <ErrorText text={act.error} />
      {open === 'confirm' && canConfirm ? (
        <Confirm
          title={`Confirm the result of ${m.label}?`}
          body={<><strong>A confirmed result cannot be changed.</strong> The winner moves on in the draw and the result counts for rankings.{score ? ` Score: ${score}.` : ''}</>}
          confirmLabel="Confirm result"
          busy={act.busy}
          onConfirm={() => void confirm()}
          onCancel={() => setOpen(null)}
        />
      ) : null}
      {open === 'live' && canRecord ? (
        <Confirm
          title="Type the result while this match is being scored live?"
          body="Saving a result here ends the live scoring on the scorer's phone. Do this only when the scorer cannot go on."
          confirmLabel="Type the result"
          danger
          onConfirm={() => setOpen('result')}
          onCancel={() => setOpen(null)}
        />
      ) : null}
      {open === 'result' && canRecord ? <ResultForm m={m} ruleset={detail.event.ruleset} sides={sides} onKnockout={onKnockout} onDone={() => setOpen(null)} /> : null}
      {open === 'time' && canTime ? <TimeForm m={m} detail={detail} onDone={() => setOpen(null)} /> : null}
      {open === 'video' && caps.matchVideo ? <VideoForm m={m} detail={detail} onDone={() => setOpen(null)} /> : null}
    </article>
  );
}

/** The owner's link to the Power Smash video of one match (exported so tests render it without a tap). */
export function VideoForm({ m, detail, onDone }: { m: CompetitionMatchDto; detail: CompetitionEventDetail; onDone: () => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const [url, setUrl] = useState('');
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const p = `video-${m.id}`;
  const video = m.video ?? null;
  const href = video ? videoHref(video) : null;
  const hidden = videoHiddenReason(detail, m);
  const save = async (link: string | null) => {
    setAsking(false);
    if (link === '') return act.fail('Paste the YouTube link first.', { url: 'Paste the YouTube link first.' });
    const r = await act.run(() => client.competitionSetMatchVideo(actor, { matchId: m.id, url: link, reason: link === null ? 'Match video removed by owner' : 'Match video linked by owner' }));
    if (!r) return;
    notify(link === null ? 'Video link removed.' : 'Video link saved.');
    bump();
    onDone();
  };
  return (
    <form aria-label={`YouTube video of ${m.label}`} className="mt-3 flex flex-col gap-3 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(url.trim()); }}>
      {video ? (
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-small">A video is linked{video.startSeconds ? `, starting at ${clockText(video.startSeconds)}` : ''}.</span>
          {href ? <a href={href} target="_blank" rel="noopener noreferrer" className={btnCls('quiet', true)}><Icon name="externalLink" size={18} />Open to check<span className="sr-only"> (opens YouTube in a new tab)</span></a> : null}
        </p>
      ) : null}
      <p className="text-small text-fg-muted">Paste only Power Smash videos.</p>
      <Field label={video ? 'New YouTube link' : 'YouTube link'} htmlFor={p} hint="To start at this match in a long video, use a link with a start time.">
        <Input id={p} value={url} maxLength={300} onChange={setUrl} error={act.fields['url']} />
      </Field>
      <ErrorText id={`${p}-error`} text={act.fields['url']} />
      <ErrorText text={act.error && act.error !== act.fields['url'] ? act.error : null} />
      {hidden ? <Note tone="warn">{hidden}</Note> : <p className="text-small text-fg-muted">The link shows on the website after you press &quot;Update the website&quot;.</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={act.busy}>Save the video link</Button>
        {video ? <Button onClick={() => setAsking(true)}>Remove the video link</Button> : null}
      </div>
      {asking ? <Confirm title="Remove this video link?" body="The match stays as it is, and the video itself is not touched." confirmLabel="Remove the link" danger busy={act.busy} onConfirm={() => void save(null)} onCancel={() => setAsking(false)} /> : null}
    </form>
  );
}

function ResultForm({ m, ruleset, sides, onKnockout, onDone }: { m: CompetitionMatchDto; ruleset: Ruleset; sides: { a: string; b: string }; onKnockout: (k: AutoKnockout) => void; onDone: () => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const most = maxGames(ruleset);
  // Starts from the saved result (games, ending, walkover winner, retiring side), or an empty form when there is none.
  const [d, setD] = useState<ResultDraft>(() => draftFromMatch(m, Math.min(ruleset.gamesToWin, most)));
  const [touched, setTouched] = useState(HAS_RESULT.has(m.status));
  const [asking, setAsking] = useState(false);
  const caps = useCompetitionCaps();
  const act = useAction();
  /** Nobody won an abandoned match, so it is only saved, never confirmed. */
  const canConfirm = caps.confirmResult && d.status !== 'abandoned';
  const check = useMemo(() => liveResultCheck(d, ruleset), [d, ruleset]);
  const p = `res-${m.id}`;
  const update = (next: ResultDraft) => {
    setD(next);
    setTouched(true);
  };
  const setGame = (i: number, side: 'a' | 'b', v: string) => update({ ...d, games: d.games.map((g, j) => (j === i ? { ...g, [side]: v } : g)) });
  const save = async (andConfirm = false) => {
    setAsking(false);
    setTouched(true);
    if (!check.ok || !check.record) return act.fail('The result does not add up yet. See the notes above the button.');
    const rec = check.record;
    const r = await act.run(() => client.competitionRecordResult(actor, { matchId: m.id, expectedRevision: m.revision, ...rec, reason: `Result recorded ${byRole(actor.role)}` }));
    if (!r) return;
    if (andConfirm) {
      // D-156: the same two steps in one press. If the second is refused, the result stays saved and waits for "Confirm result".
      const c = await act.run(() => client.competitionConfirmResult(actor, { matchId: m.id, expectedRevision: r.revision, reason: `Result confirmed ${byRole(actor.role)}` }));
      if (c) onKnockout(c.knockout ?? null);
      notify(c ? confirmResultNotice(c) : 'Result saved, but not confirmed. Press "Confirm result" to try again.');
    } else notify(rec.status === 'abandoned' ? 'Saved as abandoned. Nobody goes through until a new result is recorded.' : 'Result saved. Check it, then press "Confirm result".');
    bump();
    onDone();
  };
  const sideRadio = (name: string, legend: string, value: Side | null, onPick: (s: Side) => void) => (
    <fieldset>
      <legend className="font-semibold">{legend}</legend>
      {(['A', 'B'] as const).map((s) => (
        <label key={s} className="flex min-h-tap items-center gap-2">
          <input type="radio" name={`${p}-${name}`} className="h-5 w-5" checked={value === s} onChange={() => onPick(s)} />
          <span className="break-words">{s === 'A' ? sides.a : sides.b}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <form aria-label={`Result of ${m.label}`} className="mt-3 flex flex-col gap-3 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {isBeingScored(m) ? <Note tone="warn">This match is being scored live. Saving here ends the live scoring.</Note> : null}
      <fieldset>
        <legend className="text-small font-semibold text-heading">How did it end?</legend>
        {RESULT_STATUSES.map((s) => (
          <label key={s} className="ps-admin-row mt-2 flex min-h-tap cursor-pointer items-start gap-3 px-3 py-2 has-[:checked]:border-ps-court has-[:checked]:bg-ps-court-tint">
            <input type="radio" name={`${p}-status`} className="mt-1 h-5 w-5" checked={d.status === s} onChange={() => update({ ...d, status: s, walkoverWinner: null, retiringSide: null, games: s === 'walkover' ? [] : d.games.length === 0 ? emptyResultDraft(1).games : d.games })} />
            <span><span className="font-semibold">{RESULT_STATUS_LABEL[s]}</span><span className="block text-small text-fg-muted">{RESULT_STATUS_HELP[s]}</span></span>
          </label>
        ))}
      </fieldset>
      {d.status === 'walkover' ? sideRadio('wo', 'Who goes through?', d.walkoverWinner, (s) => update({ ...d, walkoverWinner: s })) : null}
      {d.status === 'retired' ? sideRadio('ret', 'Who stopped playing?', d.retiringSide, (s) => update({ ...d, retiringSide: s })) : null}
      {d.status !== 'walkover' ? (
        <>
          {d.games.map((g, i) => (
            <fieldset key={i} className="grid grid-cols-2 gap-3">
              <legend className="col-span-2 font-semibold">{`Game ${i + 1}`}</legend>
              <Field label={`${sides.a}: points`} htmlFor={`${p}-g${i}-a`}>
                <Input id={`${p}-g${i}-a`} value={g.a} inputMode="numeric" maxLength={2} onChange={(v) => setGame(i, 'a', v)} />
              </Field>
              <Field label={`${sides.b}: points`} htmlFor={`${p}-g${i}-b`}>
                <Input id={`${p}-g${i}-b`} value={g.b} inputMode="numeric" maxLength={2} onChange={(v) => setGame(i, 'b', v)} />
              </Field>
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            {d.games.length < most ? <Button small onClick={() => update({ ...d, games: [...d.games, { a: '', b: '' }] })}>Add a game</Button> : null}
            {d.games.length > 0 ? <Button small onClick={() => update({ ...d, games: d.games.slice(0, -1) })}>Remove the last game</Button> : null}
          </div>
        </>
      ) : null}
      <div id={`${p}-check`} aria-live="polite" className="ps-admin-row p-3 text-small">
        {!touched ? <p>Type the scores; they are checked against the rules of this event as you type.</p> : check.ok ? (
          <p className="font-semibold">Looks right. {outcomeSentence(check, sides, d.status)}</p>
        ) : (
          <ul className="list-disc pl-5 font-semibold text-ps-live">
            {check.messages.map((t) => <li key={t}>{t}</li>)}
          </ul>
        )}
      </div>
      {d.status === 'abandoned' ? <p className="text-small">{ABANDONED_NOTE}</p> : null}
      <ErrorText text={act.error} />
      <div className="flex flex-wrap gap-2">
        {canConfirm ? <Button variant="primary" busy={act.busy} onClick={() => { setTouched(true); if (check.ok) setAsking(true); else act.fail('The result does not add up yet. See the notes above the button.'); }}>Save and confirm</Button> : null}
        <Button type="submit" variant={canConfirm ? 'quiet' : 'primary'} busy={act.busy}>{canConfirm ? 'Save, confirm later' : 'Save the result'}</Button>
      </div>
      {asking && check.ok && canConfirm ? (
        <Confirm
          title={`Save and confirm ${m.label}?`}
          body={<><strong>A confirmed result cannot be changed.</strong> {outcomeSentence(check, sides, d.status)}{check.winner !== null ? ' The winner moves on in the draw now.' : ''}</>}
          confirmLabel="Save and confirm"
          busy={act.busy}
          onConfirm={() => void save(true)}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </form>
  );
}

function TimeForm({ m, detail, onDone }: { m: CompetitionMatchDto; detail: CompetitionEventDetail; onDone: () => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const start = splitIst(m.scheduledAt);
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [court, setCourt] = useState(m.courtId ?? '');
  const act = useAction();
  const p = `time-${m.id}`;
  const save = async () => {
    let at: string | null = null;
    if (date.trim() !== '' || time.trim() !== '') {
      at = istInstant(date.trim(), time.trim());
      if (!at) return act.fail('Check the date and time.', { scheduledAt: 'Type the date like 2026-11-14 and the time like 09:30 (24-hour clock), or leave both empty.' });
    }
    const r = await act.run(() =>
      client.competitionSaveMatch(actor, {
        id: m.id,
        expectedRevision: m.revision,
        eventId: detail.event.id,
        roundCode: m.roundCode,
        matchNumber: m.matchNumber,
        groupLabel: m.groupLabel,
        sideA: m.sideA,
        sideB: m.sideB,
        scheduledAt: at,
        courtId: court === '' ? null : court,
        reason: `Match time and court set ${byRole(actor.role)}`,
      }),
    );
    if (!r) return;
    notify('Time and court saved.');
    bump();
    onDone();
  };
  return (
    <form aria-label={`Time and court of ${m.label}`} className="mt-3 flex flex-col gap-3 border-t border-line pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${p}-date`} hint="For example 2026-11-14.">
          <Input id={`${p}-date`} value={date} placeholder="YYYY-MM-DD" maxLength={10} onChange={setDate} error={act.fields['scheduledAt']} />
        </Field>
        <Field label="Start time (India time)" htmlFor={`${p}-time`} hint="24-hour clock, for example 09:30 or 14:00.">
          <Input id={`${p}-time`} value={time} placeholder="HH:MM" maxLength={5} onChange={setTime} error={act.fields['scheduledAt']} errorId={`${p}-date-error`} />
        </Field>
      </div>
      <ErrorText id={`${p}-date-error`} text={act.fields['scheduledAt']} />
      <Field label="Court" htmlFor={`${p}-court`}>
        <select id={`${p}-court`} className={inputCls} value={court} onChange={(e) => setCourt(e.target.value)}>
          <option value="">No court yet</option>
          {detail.courts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </Field>
      <ErrorText text={act.error} />
      <div><Button type="submit" variant="primary" busy={act.busy}>Save time and court</Button></div>
    </form>
  );
}
