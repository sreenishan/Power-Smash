// One event of a tournament as a tappable row: what it is, how far it is, and the way in. Used by the Competitions home and by the
// overview of one tournament.
import type { CompetitionEventSummary } from '../../../lib/admin/competition/types';
import { Badge, Icon } from '../../ui';
import { compHash, DRAW_STATUS_LABEL, EVENT_STATUS_LABEL, eventTitle, FORMAT_LABEL } from './logic';
import { useCompetitionCaps } from './shared';

export function EventRow({ e }: { e: CompetitionEventSummary }) {
  const caps = useCompetitionCaps();
  const places = e.capacity === null ? 'no limit' : `${e.capacity} places`;
  return (
    <li>
      <a href={compHash({ view: 'event', eventId: e.id, tab: caps.entries ? 'entries' : 'matches' })} className="ps-admin-row ps-admin-linkcard min-h-tap p-3">
        <span className="min-w-0 flex-1">
        <span className="block font-bold text-heading">{eventTitle(e)}</span>
        <span className="mt-2 flex flex-wrap gap-1.5">
          <Badge>{FORMAT_LABEL[e.format]}</Badge>
          <Badge tone={e.status === 'open' ? 'good' : 'neutral'}>{EVENT_STATUS_LABEL[e.status]}</Badge>
          <Badge tone={e.drawStatus === 'published' ? 'good' : 'neutral'}>{e.drawStatus ? `Draw: ${DRAW_STATUS_LABEL[e.drawStatus]}` : 'No draw yet'}</Badge>
          {e.isJunior ? <Badge tone="warn">Junior: nobody named on the site</Badge> : null}
        </span>
        <span className="ps-num mt-2 block text-small text-fg-muted">
          {e.activeEntries} {e.activeEntries === 1 ? 'entry' : 'entries'} ({e.confirmedEntries} confirmed), {places}. {e.matchCount > 0 ? `${e.confirmedResults} of ${e.matchCount} results confirmed.` : 'No matches yet.'}
        </span>
        </span>
        <Icon name="chevronRight" size={20} />
      </a>
    </li>
  );
}
