// One tournament at a glance (D-159): its events and a way into every job that belongs to it. A role sees only the jobs it may do; the
// server refuses the rest anyway.
import type { CompetitionTournamentDto } from '../../../lib/admin/competition/types';
import type { DashboardData } from '../../../lib/admin/types';
import { features } from '../../../content/legal/status';
import { formatDateRange, isIsoDate } from '../../../lib/dates';
import { path } from '../../../lib/urls';
import { btnCls, cardCls, Icon, LoadState, useAdmin, useAsync, type IconName } from '../../ui';
import { EventRow } from './EventRow';
import { compHash, LEVEL_LABEL } from './logic';
import { tournamentSteps, type ProgressFacts, type TournamentStep } from './progress';
import { BackLink, H2, OwnerJob, PublicSwitchNote, useCompetitionCaps } from './shared';
import { NextStepButton, StepStrip } from './Steps';
import { scoringHash, tournamentHash } from './tournament-links';

export function TournamentOverview({ tournamentId }: { tournamentId: string }) {
  const { client, actor } = useAdmin();
  const q = useAsync(() => client.competitionTournaments(), []);
  const playable = useAsync(() => client.liveScoringMatches(actor), []);
  // only the owner may read whether changes still wait for the website
  const site = useAsync<DashboardData | null>(async () => (actor.role === 'owner' ? client.getDashboard() : { ok: true as const, data: null }), []);
  const t = (q.data ?? []).find((x) => x.id === tournamentId) ?? null;
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={compHash({ view: 'home' })}>Back to competitions</BackLink>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {t ? <TournamentOverviewView t={t} facts={{ playable: playable.data, siteDirty: site.data ? site.data.siteDirty : null }} /> : <p role="alert" className="ps-admin-callout ps-admin-callout-warn">That tournament was not found. Go back and open it again.</p>}
      </LoadState>
    </div>
  );
}

interface Job {
  href: string;
  icon: IconName;
  title: string;
  text: string;
  /** Opens the website in a new tab. */
  outside?: boolean;
}

/** The overview once loaded (split out so tests render it per role without effects). */
export function TournamentOverviewView({ t, facts = {} }: { t: CompetitionTournamentDto; facts?: ProgressFacts }) {
  const { actor } = useAdmin();
  const caps = useCompetitionCaps();
  const owner = actor.role === 'owner';
  const dates = t.startDate && isIsoDate(t.startDate) ? formatDateRange(t.startDate, t.endDate && isIsoDate(t.endDate) ? t.endDate : null) : 'Dates not set';
  const played = t.events.reduce((n, e) => n + e.confirmedResults, 0);
  const matches = t.events.reduce((n, e) => n + e.matchCount, 0);
  const steps = tournamentSteps(t, facts);
  const allowed = (s: TournamentStep) => (s.key === 'events' ? caps.addEvent : s.key === 'players' ? caps.entries : s.key === 'draws' ? caps.draw && (caps.editEvent || !s.href?.includes('/edit/')) : s.key === 'schedule' ? caps.courts || caps.schedule : s.key === 'scores' ? matches > 0 : false);
  const jobs: Job[] = [];
  if (caps.courts || caps.schedule) jobs.push({ href: compHash({ view: 'tournament', tournamentId: t.id }), icon: 'clipboard', title: 'Courts and schedule', text: 'Add the courts, plan the times and check for clashes.' });
  if (matches > 0) jobs.push({ href: compHash({ view: 'order', tournamentId: t.id }), icon: 'menu', title: 'Order of play', text: 'Every match in playing order, ready to print.' });
  if (matches > 0 && t.slug) jobs.push({ href: scoringHash(t.slug), icon: 'activity', title: 'Live scoring', text: 'Score a match of this tournament point by point.' });
  if (owner) {
    jobs.push(
      { href: '#/registrations', icon: 'users', title: 'Registrations', text: 'People who registered on the website.' },
      { href: tournamentHash(t.id, 'page'), icon: 'pencil', title: 'Page details', text: 'Organizer, entry fee, how to register and the registration link.' },
      { href: tournamentHash(t.id, 'rules'), icon: 'info', title: 'Rules and registration deadline', text: 'The tournament rules and the last day to register.' },
    );
  }
  if (t.slug && features.competitionPages) jobs.push({ href: path(`/competitions/${t.slug}/`), icon: 'globe', title: 'Page on the website', text: 'Opens in a new tab. It is there once the tournament is approved and the website was updated.', outside: true });
  return (
    <>
      <section aria-labelledby="ov-title" className={`${cardCls} flex flex-col gap-3`}>
        <div>
          <h2 id="ov-title" className="break-words text-h3 font-bold text-heading">{t.name}</h2>
          <p className="ps-num text-small font-medium text-fg-muted">
            {dates}
            {t.level ? ` · ${LEVEL_LABEL[t.level as keyof typeof LEVEL_LABEL] ?? t.level}` : ''}
            {matches > 0 ? ` · ${played} of ${matches} results confirmed` : ''}
          </p>
        </div>
        <StepStrip steps={steps} allowed={allowed} />
        <NextStepButton steps={steps} allowed={allowed} />
        <PublicSwitchNote />
      </section>
      <div className="ps-admin-board">
      <section aria-labelledby="ov-events" className={`${cardCls} flex flex-col gap-3`}>
        <H2 id="ov-events">Events</H2>
        {t.events.length === 0 ? <p className="ps-admin-empty">No events yet.</p> : (
          <ul className="flex flex-col gap-2" aria-label={`Events of ${t.name}`}>{t.events.map((e) => <EventRow key={e.id} e={e} />)}</ul>
        )}
        {caps.addEvent ? <p><a href={compHash({ view: 'newEvent', tournamentId: t.id })} className={btnCls('primary', true)}>Add an event</a></p> : null}
      </section>
      {jobs.length > 0 ? (
        <nav aria-label={`Jobs for ${t.name}`}>
          <ul className="flex flex-col gap-2">
            {jobs.map((j) => (
              <li key={j.title}>
                <a href={j.href} className={`${cardCls} ps-admin-linkcard`} {...(j.outside ? { target: '_blank', rel: 'noopener' } : {})}>
                  <span className="ps-admin-icon-tile"><Icon name={j.icon} size={22} /></span>
                  <span className="min-w-0">
                    <span className="block text-body font-bold text-heading">{j.title}</span>
                    <span className="block text-small text-fg-muted">{j.text}</span>
                  </span>
                  <Icon name={j.outside ? 'externalLink' : 'chevronRight'} size={20} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      </div>
      {owner ? null : <OwnerJob>{PAGE_IS_OWNERS}</OwnerJob>}
    </>
  );
}

export const PAGE_IS_OWNERS = "Registrations, the texts on the tournament's website page and its rules are the owner's job. Ask the owner if something needs changing.";
