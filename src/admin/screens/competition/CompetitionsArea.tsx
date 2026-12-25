// The Competitions area of the admin (D-108 to D-114): tournaments with their events, then one screen per job (an event's entries, draw
// and results; a tournament's courts and schedule; rankings). Sub-pages live in the hash (#/competitions/event/<id>/draw) so the phone's
// back button works. Each sub-page is its own lazy chunk.
import { lazy, Suspense, useEffect, useState } from 'react';
import type { CompetitionTournamentDto } from '../../../lib/admin/competition/types';
import type { AdminErrorCode } from '../../../lib/admin/types';
import { formatDateRange, isIsoDate, istDateOf } from '../../../lib/dates';
import { Badge, btnCls, Empty, Icon, LoadState, cardCls, useAdmin, useAsync } from '../../ui';
import { EventRow } from './EventRow';
import { compHash, LEVEL_LABEL, parseCompHash, type CompView } from './logic';
import { byPhase, PHASE_LABEL, tournamentPhase } from './progress';
import { BackLink, H2, OwnerJob, PublicSwitchNote, useCompetitionCaps } from './shared';

const EventDetail = lazy(() => import('./EventDetail').then((m) => ({ default: m.EventDetail })));
const EventForm = lazy(() => import('./EventForm').then((m) => ({ default: m.EventFormScreen })));
const TournamentSchedule = lazy(() => import('./Schedule').then((m) => ({ default: m.TournamentSchedule })));
const TournamentOverview = lazy(() => import('./TournamentOverview').then((m) => ({ default: m.TournamentOverview })));
const DrawSheet = lazy(() => import('./DrawSheet').then((m) => ({ default: m.DrawSheet })));
const OrderOfPlay = lazy(() => import('./OrderOfPlay').then((m) => ({ default: m.OrderOfPlay })));
const Rankings = lazy(() => import('./Rankings').then((m) => ({ default: m.Rankings })));

function useCompView(): CompView {
  const [v, setV] = useState<CompView>(() => parseCompHash(typeof location === 'undefined' ? '' : location.hash));
  useEffect(() => {
    const on = () => {
      setV(parseCompHash(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    // the address may have changed between the first render and this listener (a quick tap, or a test navigating at once)
    setV(parseCompHash(location.hash));
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return v;
}

export function Competitions() {
  const v = useCompView();
  const caps = useCompetitionCaps();
  // a page this role cannot use shows a plain sentence instead (the server refuses it anyway)
  const ownerJob = (text: string) => (
    <div className="flex flex-col gap-4">
      <BackLink href={compHash({ view: 'home' })}>Back to competitions</BackLink>
      <OwnerJob>{text}</OwnerJob>
    </div>
  );
  return (
    <Suspense fallback={<p className="text-fg-muted">Loading...</p>}>
      {v.view === 'home' ? <Home /> : null}
      {v.view === 'event' ? <EventDetail key={v.eventId} eventId={v.eventId} tab={v.tab} /> : null}
      {v.view === 'newEvent' ? (caps.addEvent ? <EventForm key={`new-${v.tournamentId}`} tournamentId={v.tournamentId} eventId={null} /> : ownerJob(EVENT_SETUP_IS_ORGANIZERS)) : null}
      {v.view === 'editEvent' ? (caps.editEvent ? <EventForm key={`edit-${v.eventId}`} tournamentId={null} eventId={v.eventId} /> : ownerJob(EVENT_SETUP_IS_ORGANIZERS)) : null}
      {v.view === 'tournament' ? <TournamentSchedule key={v.tournamentId} tournamentId={v.tournamentId} /> : null}
      {v.view === 'overview' ? <TournamentOverview key={v.tournamentId} tournamentId={v.tournamentId} /> : null}
      {v.view === 'sheet' ? <DrawSheet key={v.eventId} eventId={v.eventId} /> : null}
      {v.view === 'order' ? <OrderOfPlay key={v.tournamentId} tournamentId={v.tournamentId} /> : null}
      {v.view === 'rankings' ? (caps.rankings ? <Rankings /> : ownerJob(RANKINGS_ARE_OWNERS)) : null}
    </Suspense>
  );
}

/** The sentences shown where a job is not this role's (plain English, D-117/D-122). */
export const RANKINGS_ARE_OWNERS = "Rankings and the points table are the owner's job. Results you confirm count towards them.";
export const EVENT_SETUP_IS_ORGANIZERS = 'Events are set up by the tournament organizer or the owner. Ask them if an event needs changing.';

function Home() {
  const { client, actor } = useAdmin();
  const q = useAsync(() => client.competitionTournaments(), []);
  return <HomeView list={q.data ?? []} loading={q.loading && !q.data} error={q.error} owner={actor.role === 'owner'} />;
}

/** The home list, split from its data so it renders without effects (tests render it per role). */
export function HomeView({ list, loading, error, owner }: { list: CompetitionTournamentDto[]; loading: boolean; error: AdminErrorCode | null; owner: boolean }) {
  const caps = useCompetitionCaps();
  const today = istDateOf(new Date()) ?? '';
  return (
    <div className="flex flex-col gap-5">
      {caps.entries ? (
        <p className="max-w-prose text-fg-muted">Events, entries, draws, the order of play and results for each tournament. Players who are not confirmed adults, and everyone in a junior event, are never named on the website: it shows &quot;Protected player&quot; instead.</p>
      ) : (
        <p className="max-w-prose text-fg-muted">The matches of the tournaments you score. Open an event to record a result; the organizer or the owner checks and confirms it.</p>
      )}
      <PublicSwitchNote />
      {caps.rankings ? (
        <a href={compHash({ view: 'rankings' })} className={`${cardCls} ps-admin-linkcard`}>
          <span className="ps-admin-icon-tile"><Icon name="trophy" size={22} /></span>
          <span className="min-w-0">
            <span className="block text-body font-bold text-heading">Rankings and points table</span>
            <span className="block text-small text-fg-muted">Approve the points table, work out a local ranking and publish it.</span>
          </span>
          <Icon name="chevronRight" size={20} />
        </a>
      ) : (
        <OwnerJob>{RANKINGS_ARE_OWNERS}</OwnerJob>
      )}
      <LoadState loading={loading} error={error}>
        {list.length === 0 ? (
          <Empty>{owner ? 'No tournaments yet. Approve a tournament under More, Tournaments first.' : 'No tournaments are given to you yet. The owner gives you tournaments to work on.'}</Empty>
        ) : <div className="grid items-start gap-5 xl:grid-cols-2">{byPhase(list, today).map((t) => <TournamentCard key={t.id} t={t} today={today} />)}</div>}
      </LoadState>
    </div>
  );
}

function TournamentCard({ t, today }: { t: CompetitionTournamentDto; today: string }) {
  const caps = useCompetitionCaps();
  const headingId = `ct-${t.id}`;
  const phase = tournamentPhase(t, today);
  const dates = t.startDate && isIsoDate(t.startDate) ? formatDateRange(t.startDate, t.endDate && isIsoDate(t.endDate) ? t.endDate : null) : 'Dates not set';
  return (
    <article className={cardCls} aria-labelledby={headingId}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 break-words"><H2 id={headingId}>{t.name}</H2></div>
        <Badge tone={phase === 'live' ? 'live' : 'neutral'}>{PHASE_LABEL[phase]}</Badge>
      </div>
      <p className="ps-num text-small font-medium text-fg-muted">
        {dates}
        {t.level ? ` · ${LEVEL_LABEL[t.level as keyof typeof LEVEL_LABEL] ?? t.level}` : ' · Level not set (needed for rankings)'}
      </p>
      {t.events.length === 0 ? <p className="ps-admin-empty mt-4">No events yet.</p> : (
        <ul className="mt-4 flex flex-col gap-2" aria-label={`Events of ${t.name}`}>
          {t.events.map((e) => <EventRow key={e.id} e={e} />)}
        </ul>
      )}
      <div className="mt-4 grid grid-cols-1 gap-2 border-t border-line pt-4 sm:flex sm:flex-wrap">
        {caps.addEvent ? <a href={compHash({ view: 'newEvent', tournamentId: t.id })} className={btnCls('primary', true)}>Add an event</a> : null}
        <a href={compHash({ view: 'overview', tournamentId: t.id })} className={btnCls('quiet', true)}>Tournament overview</a>
        {caps.courts || caps.schedule ? <a href={compHash({ view: 'tournament', tournamentId: t.id })} className={btnCls('quiet', true)}>Courts and schedule</a> : null}
        {t.events.length > 0 ? <a href={compHash({ view: 'order', tournamentId: t.id })} className={btnCls('quiet', true)}>Order of play</a> : null}
      </div>
    </article>
  );
}
