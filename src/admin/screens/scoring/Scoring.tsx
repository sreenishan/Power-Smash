// The live scoring screen (D-113): the owner's live switch and the list of matches to score. One match opens in Console.tsx. Every view
// has its own address (D-159: #/scoring, #/scoring/tournament/<id or slug>, #/scoring/match/<id>; logic.ts parseScoringHash), so a
// reload and the phone's Back button keep the match, and an organizer can send a scorer a link.
// The screen takes its store as a prop (ScoringArea passes the admin client).
import { useEffect, useRef, useState } from 'react';
import type { LiveMatchSummaryDto, LiveScoringAdminStore, LiveScoringSettings } from '../../../lib/admin/live-scoring/types';
import { LIVE_WINDOW_SECONDS_MAX, LIVE_WINDOW_SECONDS_MIN } from '../../../lib/live-scores/rules';
import { Badge, btnCls, Button, Confirm, Empty, Field, LoadState, cardCls, cx, inputCls, useAdmin, useAsync } from '../../ui';
import { whenText } from '../competition/logic';
import { ErrorText, H2, Note } from '../competition/shared';
import { ScoringConsole } from './Console';
import {
  courtChoices,
  filterMatches,
  NO_FILTER,
  parseScoringHash,
  scoringHash,
  SHOW_KINDS,
  SHOW_LABEL,
  STATUS_WORDS,
  tournamentOf,
  type ListFilter,
  type ScoringView,
  type StorageLike,
} from './logic';

export { ConsoleBody, ScoringConsole } from './Console';

function useScoringView(): ScoringView {
  const read = () => parseScoringHash(typeof location === 'undefined' ? '' : location.hash);
  const [v, setV] = useState<ScoringView>(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return v;
}

/**
 * `storage`: where waiting taps survive a reload. None by default (they live in memory): our Privacy Policy says the site stores
 * nothing in the browser, so a browser store needs the owner's and the lawyer's yes and a policy sentence first.
 */
export function ScoringScreen({ store, storage = null }: { store: LiveScoringAdminStore; storage?: StorageLike | null }) {
  const { actor } = useAdmin();
  const view = useScoringView();
  // where "Back to the matches" goes: the list as it was filtered, or the whole list when the match was opened from a link
  const list = useRef(NO_FILTER);
  if (view.view === 'list') list.current = view.filter;
  if (view.view === 'match') {
    return <ScoringConsole key={view.matchId} store={store} matchId={view.matchId} onBack={() => { location.hash = scoringHash({ view: 'list', filter: list.current }); }} storage={storage} />;
  }
  return (
    <div className="flex flex-col gap-6">
      {actor.role === 'owner' ? (
        <Note>Score a match point by point from your phone. The website shows the score only while live scores are switched on below AND on the website, and only as &quot;Live&quot; while points keep arriving.</Note>
      ) : (
        <Note>Score your matches point by point from your phone. Only the matches of the tournaments given to you are listed. Whether the website shows live scores is the owner&apos;s choice, not yours.</Note>
      )}
      <MatchList store={store} filter={view.filter} />
      {/* the live switch is the owner's alone (admin_set_live_scores stays owner only); organizers and scorers only score */}
      {actor.role === 'owner' ? <LiveSettingsCard store={store} /> : null}
    </div>
  );
}

// ----------------------------------------------------------------------------- the owner's switch

export function LiveSettingsCard({ store }: { store: LiveScoringAdminStore }) {
  const { actor, notify, bump } = useAdmin();
  const { data, error, loading } = useAsync(() => store.liveScoringSettings(), []);
  const [confirm, setConfirm] = useState<LiveScoringSettings | null>(null);
  const [minutes, setMinutes] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (next: LiveScoringSettings) => {
    setBusy(true);
    const r = await store.liveScoringSaveSettings(actor, { ...next, reason: next.public ? 'Live scores switched on' : 'Live scores switched off' });
    setBusy(false);
    setConfirm(null);
    if (!r.ok) {
      setProblem(r.errors?.form ?? 'The setting was not saved. Try again.');
      return;
    }
    setProblem(null);
    notify(r.data.public ? 'Live scores are on (the website switch is also needed).' : 'Live scores are off.');
    bump();
  };
  return (
    <section className={cardCls} aria-labelledby="live-settings-title">
      <H2 id="live-settings-title">Live scores on the website</H2>
      <LoadState loading={loading} error={error}>
        {data && (
          <div className="mt-2 flex flex-col gap-3">
            <p className="flex items-center gap-2 font-semibold">
              Now: <Badge tone={data.public ? 'good' : 'neutral'}>{data.public ? 'On' : 'Off'}</Badge>
            </p>
            <p className="max-w-prose text-small text-fg-muted">
              A match shows as &quot;Live&quot; while its last point is less than{' '}
              {Math.round(data.windowSeconds / 60)} minute{data.windowSeconds === 60 ? '' : 's'} old.
            </p>
            <Field label="Minutes before a match stops showing as Live" htmlFor="live-window" hint="1 to 60 minutes. Leave empty to keep it as it is.">
              <input id="live-window" className={inputCls} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} maxLength={2} />
            </Field>
            <ErrorText text={problem} />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  const m = minutes.trim() === '' ? Math.round(data.windowSeconds / 60) : Number(minutes.trim());
                  const secs = m * 60;
                  if (!Number.isInteger(m) || secs < LIVE_WINDOW_SECONDS_MIN || secs > LIVE_WINDOW_SECONDS_MAX) {
                    setProblem('Type a whole number of minutes from 1 to 60.');
                    return;
                  }
                  setConfirm({ public: !data.public, windowSeconds: secs });
                }}
              >
                {data.public ? 'Turn live scores off' : 'Turn live scores on'}
              </Button>
            </div>
            {confirm && (
              <Confirm
                title={confirm.public ? 'Show live scores on the website?' : 'Stop showing live scores?'}
                body={
                  confirm.public
                    ? 'Visitors will see the score of matches you are scoring within seconds of each point (about once a minute if their connection drops). Players the website may not name show as "Protected player".'
                    : 'Visitors will no longer see live scores. Scoring here keeps working.'
                }
                confirmLabel={confirm.public ? 'Turn on' : 'Turn off'}
                busy={busy}
                onConfirm={() => void save(confirm)}
                onCancel={() => setConfirm(null)}
              />
            )}
          </div>
        )}
      </LoadState>
    </section>
  );
}

// ----------------------------------------------------------------------------- choosing a match

export function MatchList({ store, filter }: { store: LiveScoringAdminStore; filter: ListFilter }) {
  const { actor, client } = useAdmin();
  const matches = useAsync(() => store.liveScoringMatches(actor), []);
  // the names and web names of the tournaments: only needed when the address names one
  const known = useAsync(async () => (filter.tournament ? client.competitionTournaments() : { ok: true as const, data: [] }), [filter.tournament]);
  return (
    <section aria-labelledby="live-matches-title" className="flex flex-col gap-3">
      <H2 id="live-matches-title">Matches to score</H2>
      <LoadState loading={(matches.loading && !matches.data) || (known.loading && !known.data && !known.error)} error={matches.error}>
        {matches.data ? <MatchChoice list={matches.data} known={known.data ?? []} filter={filter} onFilter={(f) => location.replace(scoringHash({ view: 'list', filter: f }))} /> : null}
      </LoadState>
    </section>
  );
}

export const TOURNAMENT_NOT_YOURS = 'This tournament was not found, or it has not been given to you.';

/** The filters and the cards, split from their data so they render without effects (tests). */
export function MatchChoice({ list, known, filter, onFilter }: { list: LiveMatchSummaryDto[]; known: { id: string; slug: string; name: string }[]; filter: ListFilter; onFilter: (f: ListFilter) => void }) {
  const chosen = filter.tournament ? tournamentOf(filter.tournament, list, known) : null;
  if (filter.tournament && !chosen) {
    return (
      <Empty>
        {TOURNAMENT_NOT_YOURS} <a href={scoringHash({ view: 'list', filter: NO_FILTER })}>Show every match</a>.
      </Empty>
    );
  }
  const here = filterMatches(list, { tournamentId: chosen?.id ?? null, courtId: null, show: 'all' });
  const tournaments = [...new Map([...(chosen ? [chosen] : []), ...list.map((m) => ({ id: m.tournamentId, name: m.tournamentName }))].map((t) => [t.id, t.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  const courts = courtChoices(here);
  const shown = filterMatches(list, { tournamentId: chosen?.id ?? null, courtId: filter.courtId, show: filter.show });
  if (list.length === 0) return <Empty>No match can be scored yet. A match needs a published draw and both players known.</Empty>;
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tournaments.length > 1 ? (
          <Field label="Tournament" htmlFor="score-tournament">
            <select id="score-tournament" className={inputCls} value={chosen?.id ?? ''} onChange={(e) => onFilter({ ...filter, tournament: e.target.value || null, courtId: null })}>
              <option value="">Every tournament</option>
              {tournaments.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </Field>
        ) : null}
        {courts.length > 0 ? (
          <Field label="Court" htmlFor="score-court">
            <select id="score-court" className={inputCls} value={filter.courtId ?? ''} onChange={(e) => onFilter({ ...filter, courtId: e.target.value || null })}>
              <option value="">Every court</option>
              {courts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              {filter.courtId && !courts.some((c) => c.id === filter.courtId) ? <option value={filter.courtId}>The chosen court (no match left)</option> : null}
            </select>
          </Field>
        ) : null}
        <Field label="Show" htmlFor="score-show">
          <select id="score-show" className={inputCls} value={filter.show} onChange={(e) => onFilter({ ...filter, show: SHOW_KINDS.find((s) => s === e.target.value) ?? 'all' })}>
            {SHOW_KINDS.map((s) => <option key={s} value={s}>{SHOW_LABEL[s]}</option>)}
          </select>
        </Field>
      </div>
      {shown.length === 0 ? (
        <Empty>
          {filter.show === 'next' ? 'No match is next here: a match needs a court and a time for that.' : 'No match here can be scored right now.'}{' '}
          <a href={scoringHash({ view: 'list', filter: NO_FILTER })}>Show every match</a>.
        </Empty>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((m) => (
          <article key={m.matchId} aria-label={`Match ${m.label}`} className={cx(cardCls, 'flex flex-col')}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{m.label}</p>
              <Badge tone={m.status === 'live' ? 'live' : 'neutral'}>{STATUS_WORDS[m.status] ?? m.status}</Badge>
            </div>
            <p className="text-small text-fg-muted">{m.tournamentName}</p>
            <p className="mt-3 break-words text-h4 font-bold text-heading">{m.sideA}</p>
            <p className="text-small text-fg-muted">versus</p>
            <p className="break-words text-h4 font-bold text-heading">{m.sideB}</p>
            <p className="ps-num mt-3 text-small text-fg-muted">
              {whenText(m.scheduledAt)} · {m.courtLabel ?? 'No court'}
            </p>
            <div className="mt-auto pt-3">
              <a href={scoringHash({ view: 'match', matchId: m.matchId })} className={cx(btnCls('primary'), 'w-full')}>
                Score this match<span className="sr-only">: {m.label}</span>
              </a>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
