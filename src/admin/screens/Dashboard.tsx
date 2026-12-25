import { useState, type ReactNode } from 'react';
import type { LiveMatchSummaryDto } from '../../lib/admin/live-scoring/types';
import type { EmergencyHideOutcome } from '../../lib/admin/types';
import { SUPPRESSION_KINDS } from '../../lib/archive/types';
import { formatDateRange, isIsoDate, istDateOf } from '../../lib/dates';
import { hashFor, MODE_LABEL, type AdminRoute } from '../messages';
import { compHash, whenText } from './competition/logic';
import { activityText, byPhase, PHASE_LABEL, tournamentPhase, tournamentSteps } from './competition/progress';
import { StepBar } from './competition/Steps';
import { UpdateWebsiteButton } from './UpdateWebsite';
import { Badge, btnCls, Button, Confirm, Empty, Field, Icon, LoadState, TextInput, cardCls, cx, inputCls, useAdmin, useAsync, useBusy } from '../ui';

const KIND_LABEL: Record<(typeof SUPPRESSION_KINDS)[number], string> = {
  player_id: 'A player (by player id)',
  name_normalized: 'Everyone with this name',
  youtube_id: 'A video (by YouTube video id)',
  tournament_id: 'A tournament (by tournament id)',
};

const CHECKLIST: Record<string, string> = {
  deploy_now: 'Publish the site now (done for you when the key is set up; otherwise press "Update the website").',
  purge_cache_for_urls: 'Clear Cloudflare cache for the affected web addresses.',
  set_youtube_video_private: 'Set the YouTube video to private or unlisted in YouTube Studio.',
  search_console_removals_request: 'Send a Removals request in Google Search Console.',
};

/** One headline number. A dash while it loads or when it could not be read: never a made-up zero. */
function Stat(props: { label: string; value: number | null; to: string; live?: boolean }) {
  return (
    <a href={props.to} className={cx('ps-admin-card ps-admin-kpi', props.value === 0 && 'is-zero', props.live && (props.value ?? 0) > 0 && 'is-live')}>
      <span className="ps-admin-kpi-label">{props.label}</span>
      <span className="ps-admin-kpi-value">
        {props.value === null ? <span aria-label="not loaded">-</span> : props.value}
        <Icon name="chevronRight" size={18} />
      </span>
    </a>
  );
}

function Panel({ title, id, action, children }: { title: string; id: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cx(cardCls, 'flex min-w-0 flex-col gap-3')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-h4 font-bold text-heading">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The next matches to play: being played first, then by time; matches without a time come last. */
export function nextFixtures(list: readonly LiveMatchSummaryDto[], limit = 6): LiveMatchSummaryDto[] {
  const rank = (m: LiveMatchSummaryDto) => (m.status === 'live' || m.status === 'paused' ? 0 : m.scheduledAt ? 1 : 2);
  return list
    .filter((m) => ['live', 'paused', 'ready', 'scheduled'].includes(m.status))
    .sort((x, y) => rank(x) - rank(y) || (x.scheduledAt ?? '').localeCompare(y.scheduledAt ?? '') || x.label.localeCompare(y.label))
    .slice(0, limit);
}

export function Dashboard() {
  const { client, actor, notify, check, bump } = useAdmin();
  const dash = useAsync(() => client.getDashboard(), []);
  const audit = useAsync(() => client.listAudit({ limit: 8 }), []);
  const tours = useAsync(() => client.competitionTournaments(), []);
  const players = useAsync(() => client.searchPlayers({ query: '', limit: 1, offset: 0 }), []);
  const matches = useAsync(() => client.liveScoringMatches(actor), []);
  const [busy, run] = useBusy();
  const [confirm, setConfirm] = useState(false);

  const sync = async () => {
    const r = await run(() => client.syncNow());
    setConfirm(false);
    if (r && check(r)) notify(r.data.dispatched ? 'Sync requested. New videos appear in a few minutes.' : 'Preview mode: nothing was sent.');
    bump();
  };

  const today = istDateOf(new Date()) ?? '';
  const list = tours.data;
  const events = (list ?? []).flatMap((t) => t.events);
  const total = events.reduce((n, e) => n + e.matchCount, 0);
  const finished = events.reduce((n, e) => n + e.confirmedResults, 0);
  const fixtures = nextFixtures(matches.data ?? []);
  const shown = byPhase(list ?? [], today).slice(0, 5);
  const d = dash.data;
  const todo: { label: string; value: number; to: AdminRoute }[] = d
    ? [
        { label: 'Tournaments to decide', value: d.tournamentCandidates, to: 'tournaments' as const },
        { label: 'Player requests', value: d.openProfileRequests, to: 'players' as const },
        { label: 'Possible duplicate players', value: d.duplicatePairs, to: 'players' as const },
        { label: 'Videos to check', value: d.needsReview, to: 'videos' as const },
      ].filter((x) => x.value > 0)
    : [];

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Key numbers" className="ps-admin-kpis">
        <Stat label="Tournaments" value={list ? list.length : null} to={hashFor('competitions')} />
        <Stat label="On now" value={list ? list.filter((t) => tournamentPhase(t, today) === 'live').length : null} to={hashFor('competitions')} live />
        <Stat label="Registered players" value={players.data ? players.data.total : null} to={hashFor('players')} />
        <Stat label="Matches to play" value={list ? Math.max(0, total - finished) : null} to={hashFor('scoring')} />
        <Stat label="Matches completed" value={list ? finished : null} to={hashFor('competitions')} />
      </section>

      <nav aria-label="Quick actions" className="ps-admin-quick">
        <a href={hashFor('tournaments')} className={btnCls('primary')}><Icon name="plus" size={18} />New tournament</a>
        <a href={hashFor('competitions')} className={btnCls('quiet')}><Icon name="trophy" size={18} />Entries and draws</a>
        <a href={hashFor('scoring')} className={btnCls('quiet')}><Icon name="activity" size={18} />Score a match</a>
        <a href={hashFor('inbox')} className={btnCls('quiet')}><Icon name="inbox" size={18} />Enquiries</a>
      </nav>

      <div className="ps-admin-board">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Tournaments" id="dash-tours" action={<a href={hashFor('competitions')} className="ps-admin-more">See all</a>}>
            <LoadState loading={tours.loading && !list} error={tours.error}>
              {shown.length === 0 ? <Empty>No tournaments yet. Press "New tournament" to add the first one.</Empty> : (
                <ul className="flex flex-col gap-2">
                  {shown.map((t) => {
                    const phase = tournamentPhase(t, today);
                    return (
                      <li key={t.id}>
                        <a href={compHash({ view: 'overview', tournamentId: t.id })} className="ps-admin-row ps-admin-linkcard p-3">
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <span className="min-w-0 break-words font-bold text-heading">{t.name}</span>
                              <Badge tone={phase === 'live' ? 'live' : 'neutral'}>{PHASE_LABEL[phase]}</Badge>
                            </span>
                            {t.startDate && isIsoDate(t.startDate) ? <span className="ps-num block text-small text-fg-muted">{formatDateRange(t.startDate, t.endDate && isIsoDate(t.endDate) ? t.endDate : null)}</span> : null}
                            <StepBar steps={tournamentSteps(t, { playable: matches.data, siteDirty: d ? d.siteDirty : null })} />
                          </span>
                          <Icon name="chevronRight" size={20} />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </LoadState>
          </Panel>

          <Panel title="Next matches" id="dash-fixtures" action={<a href={hashFor('scoring')} className="ps-admin-more">Live scoring</a>}>
            <LoadState loading={matches.loading && !matches.data} error={matches.error}>
              {fixtures.length === 0 ? <Empty>No match is ready to play. Matches show here once a draw is published.</Empty> : (
                <ul className="ps-admin-fixtures">
                  {fixtures.map((m) => (
                    <li key={m.matchId}>
                      <a href={`${hashFor('scoring')}/match/${m.matchId}`}>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-bold text-heading">{m.sideA} <span className="font-normal text-fg-muted">v</span> {m.sideB}</span>
                          <span className="ps-num block text-small text-fg-muted">{m.label} · {whenText(m.scheduledAt)} · {m.courtLabel ?? 'No court'}</span>
                        </span>
                        {m.status === 'live' ? <Badge tone="live">Live</Badge> : m.status === 'paused' ? <Badge>Paused</Badge> : <Icon name="chevronRight" size={18} />}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </LoadState>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Needs your attention" id="dash-todo">
            <LoadState loading={dash.loading && !d} error={dash.error}>
              {todo.length === 0 ? <p className="flex items-center gap-2 text-fg-muted"><Icon name="check" size={18} />Nothing is waiting for you.</p> : (
                <ul className="ps-admin-fixtures">
                  {todo.map((x) => (
                    <li key={x.label}><a href={hashFor(x.to)}><span className="flex-1">{x.label}</span><span className="ps-num font-bold text-heading">{x.value}</span><Icon name="chevronRight" size={18} /></a></li>
                  ))}
                </ul>
              )}
            </LoadState>
          </Panel>

          <Panel title="Website" id="dash-site">
            <LoadState loading={dash.loading && !d} error={dash.error}>
              {d ? (
                <>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {d.siteDirty ? <Badge tone="warn">Changes waiting to be published</Badge> : <Badge tone="good">Up to date</Badge>}{' '}
                    {d.lastDeployAt ? <span className="text-small text-fg-muted">Last publish: {new Date(d.lastDeployAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span> : null}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <UpdateWebsiteButton small primary={d.siteDirty} />
                    <Button small onClick={() => setConfirm(true)}>Sync videos now</Button>
                  </div>
                  {confirm ? (
                    <Confirm
                      title="Fetch new videos from YouTube now?"
                      body="This asks the sync job to run. It uses a little of the daily YouTube quota."
                      confirmLabel="Sync now"
                      busy={busy}
                      onConfirm={() => void sync()}
                      onCancel={() => setConfirm(false)}
                    />
                  ) : null}
                  <p className="text-small text-fg-muted">
                    Unknown-age players: {MODE_LABEL[d.protectedModes.unknown_match_mode]}. Possible minors: {MODE_LABEL[d.protectedModes.minor_match_mode]}.
                  </p>
                </>
              ) : null}
            </LoadState>
          </Panel>

          <Panel title="Recent activity" id="dash-activity">
            <LoadState loading={audit.loading && !audit.data} error={audit.error}>
              {audit.data && audit.data.length > 0 ? (
                <ul className="divide-y divide-line">
                  {audit.data.map((a) => (
                    <li key={a.id} className="py-2 text-small">
                      <span className="block font-semibold">{activityText(a.action)}</span>
                      <span className="ps-num text-fg-muted">{new Date(a.ts).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</span>
                      {a.reason ? <span className="block break-words text-fg-muted">{a.reason}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nothing yet.</Empty>
              )}
            </LoadState>
          </Panel>

          <EmergencyHide />
        </div>
      </div>
    </div>
  );
}

function EmergencyHide() {
  const { client, actor, notify, check, bump } = useAdmin();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof SUPPRESSION_KINDS)[number]>('player_id');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, run] = useBusy();
  const [outcome, setOutcome] = useState<(EmergencyHideOutcome & { deploy?: string }) | null>(null);

  const ready = value.trim() !== '' && reason.trim().length >= 3;
  const hide = async () => {
    const r = await run(() => client.emergencyHide(actor, { kind, value: value.trim(), reason: reason.trim() }));
    setAsking(false);
    if (r && check(r)) {
      setOutcome({ ...r.data.result, deploy: (r.data as unknown as { deploy?: string }).deploy });
      notify('Hidden. Now finish the checklist below.', r.data.undo);
      setValue('');
      setReason('');
      bump();
    }
  };

  return (
    <section className={cardCls} aria-label="Emergency hide">
      <h2 className="text-h4 font-bold text-heading">Emergency hide</h2>
      <p className="max-w-prose text-small text-fg-muted">Takes something off the public site at once and stops it coming back on the next sync. Use for takedown requests.</p>
      {!open ? (
        <div className="mt-4 grid grid-cols-1 sm:flex">
          <Button onClick={() => setOpen(true)}>Open</Button>
        </div>
      ) : (
        <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (ready) setAsking(true); }}>
          <Field label="What to hide" htmlFor="eh-kind">
            <select id="eh-kind" className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {SUPPRESSION_KINDS.map((k) => (
                <option key={k} value={k}>{KIND_LABEL[k]}</option>
              ))}
            </select>
          </Field>
          <Field label="Id or name" htmlFor="eh-value">
            <TextInput id="eh-value" value={value} onChange={setValue} />
          </Field>
          <Field label="Reason (kept in the audit trail)" htmlFor="eh-reason">
            <TextInput id="eh-reason" value={reason} onChange={setReason} />
          </Field>
          <div><Button type="submit" variant="danger" disabled={!ready}>Hide now</Button></div>
          {asking ? (
            <Confirm title="Hide this now?" body="It disappears from the site after the next publish and is blocked from coming back. You can release it later from the Undo button." confirmLabel="Yes, hide it" danger busy={busy} onConfirm={() => void hide()} onCancel={() => setAsking(false)} />
          ) : null}
        </form>
      )}
      {outcome ? (
        <div className="ps-admin-row mt-4 p-3" role="status">
          <p className="font-bold">Hidden at {new Date(outcome.hiddenAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>
          <p className="text-small text-fg-muted">
            Videos {outcome.videosHidden}, players {outcome.playersHidden}, tournaments {outcome.tournamentsHidden}, web addresses removed {outcome.redirectsRemoved}.
            {outcome.deploy === 'requested' ? ' Publish requested.' : outcome.deploy === 'failed' ? ' The website update could not be requested: press "Update the website".' : ' Automatic website update is not set up: press "Update the website".'}
          </p>
          <p className="mt-2 font-semibold">Only you can do these:</p>
          <ul className="list-disc pl-5">
            {outcome.ownerChecklist.map((c) => (
              <li key={c}>{CHECKLIST[c] ?? c}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
