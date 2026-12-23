// The draw sheet of one event (D-156): the whole bracket side by side (or the groups as cross tables), with seeds, clubs, times, courts
// and scores, and a Print button. It starts with the names the website shows, because a printed sheet usually goes on a wall; the
// other choice prints every name for the officials' table.
import { useState } from 'react';
import type { CompetitionEventDetail } from '../../../lib/admin/competition/types';
import { formatDateRange, isIsoDate } from '../../../lib/dates';
import { bracketWhenWhere, gamesText, isByeMatch, isWinner, outcomeNote, seedText, sideClub, slotText, type BracketColumn, type BracketMatchView, type SlotView } from '../../../components/competition/helpers';
import { Badge, Button, cx, Empty, LoadState, useAdmin, useAsync } from '../../ui';
import { bracketMatchSummary, compHash, DRAW_STATUS_LABEL, eventTitle, FORMAT_LABEL, sheetBracket, sheetGroups, sheetParts, type PreviewMode } from './logic';
import { BackLink, Note } from './shared';

export function DrawSheet({ eventId }: { eventId: string }) {
  const { client, actor } = useAdmin();
  const q = useAsync(() => client.competitionEvent({ eventId }, actor), [eventId]);
  return (
    <div className="flex flex-col gap-4">
      <div className="ps-noprint"><BackLink href={compHash({ view: 'event', eventId, tab: 'draw' })}>Back to the event</BackLink></div>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {q.data ? <DrawSheetView detail={q.data} /> : null}
      </LoadState>
    </div>
  );
}

/** The sheet once loaded (split out so tests render it without effects). */
export function DrawSheetView({ detail: d, initialMode = 'public' }: { detail: CompetitionEventDetail; initialMode?: PreviewMode }) {
  const [mode, setMode] = useState<PreviewMode>(initialMode);
  if (!d.draw) return <Empty>No draw yet. Make the draw first, then open this page.</Empty>;
  const groups = sheetGroups(d, mode);
  const parts = sheetParts(sheetBracket(d, mode));
  const start = d.tournament.startDate;
  const end = d.tournament.endDate;
  const dates = start && isIsoDate(start) ? formatDateRange(start, end && isIsoDate(end) ? end : null) : '';
  return (
    <>
      <div className="ps-noprint flex flex-col gap-3">
        <fieldset>
          <legend className="text-small font-semibold text-heading">Names on the sheet</legend>
          {([['public', 'As on the website (for the notice board)'], ['owner', 'All names (for officials only)']] as const).map(([value, text]) => (
            <label key={value} className="flex min-h-tap items-center gap-2">
              <input type="radio" name="sheet-mode" className="h-5 w-5" checked={mode === value} onChange={() => setMode(value)} />
              {text}
            </label>
          ))}
        </fieldset>
        {mode === 'owner' && d.entries.some((e) => e.isProtected) ? <Note tone="warn">This sheet can name juniors and players whose age is not confirmed. Do not put it on a wall or online.</Note> : null}
        <div><Button variant="primary" onClick={() => window.print()}>Print the draw sheet</Button></div>
      </div>
      <article className="ps-sheet" aria-label={`Draw sheet: ${eventTitle(d.event)}`}>
        <header>
          <h2>{eventTitle(d.event)}</h2>
          <p>{[d.tournament.name, dates, FORMAT_LABEL[d.event.format]].filter(Boolean).join(' · ')}</p>
          {d.draw.status === 'draft' ? <p><Badge tone="warn">{DRAW_STATUS_LABEL.draft}</Badge></p> : null}
          {mode === 'owner' && d.entries.some((e) => e.isProtected) ? <p><strong>For officials only. Do not display.</strong></p> : null}
        </header>
        {groups.map((g) => (
          <section key={g.label} aria-label={g.label} className="ps-sheet-part">
            <h3>{g.label}</h3>
            <div className="ps-sheet-scroll" role="region" aria-label={`${g.label} table`} tabIndex={0}>
              <table className="ps-sheet-table">
                <thead>
                  <tr><th scope="col">No.</th><th scope="col">Name</th>{g.rows.map((r, i) => <th key={r.entryId} scope="col">{i + 1}</th>)}<th scope="col">Won</th><th scope="col">Games +/-</th><th scope="col">Points +/-</th><th scope="col">Place</th></tr>
                </thead>
                <tbody>
                  {g.rows.map((r, i) => (
                    <tr key={r.entryId}>
                      <td>{i + 1}</td>
                      <th scope="row">{[seedText(r.seed), r.name].filter(Boolean).join(' ')}{r.club ? <small>{r.club}</small> : null}</th>
                      {r.cells.map((c, j) => <td key={j} className={cx(c === null && 'is-self')}>{c}</td>)}
                      <td>{r.won}</td><td>{r.games}</td><td>{r.points}</td><td>{r.position}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        {parts.map((p, i) => (
          <section key={p.title || i} aria-label={p.title || 'Knockout'} className="ps-sheet-part">
            {p.title || groups.length > 0 ? <h3>{p.title || 'Knockout'}</h3> : null}
            <div className="ps-sheet-scroll" role="region" aria-label={`${p.title || 'Bracket'}: scroll sideways to see every round`} tabIndex={0}>
              <ol className="ps-sheet-rounds">
                {p.columns.map((c, ci) => <Round key={c.code} column={c} feeds={(p.columns[ci + 1]?.matches.length ?? 0) * 2 === c.matches.length} />)}
              </ol>
            </div>
          </section>
        ))}
        {d.event.format === 'groups_knockout' && parts.length === 0 ? <p>The knockout is made when every group result is confirmed.</p> : null}
      </article>
    </>
  );
}

function Round({ column, feeds }: { column: BracketColumn; feeds: boolean }) {
  return (
    <li className={cx('ps-sheet-round', feeds && 'is-feeding')}>
      <h4>{column.label}</h4>
      <ol>{column.matches.map((m) => <li key={m.id}><Match m={m} /></li>)}</ol>
    </li>
  );
}

function Match({ m }: { m: BracketMatchView }) {
  const bye = isByeMatch(m);
  const line = (side: 'A' | 'B', s: SlotView) => {
    const club = s.kind === 'entry' ? sideClub(s.players) : '';
    return (
      <p className={cx('ps-sheet-side', isWinner(side, m.winner, m.status) && 'is-winner')}>
        <span className="ps-sheet-seed">{s.kind === 'entry' ? seedText(s.seed) : ''}</span>
        <span className="ps-sheet-name">{slotText(s)}{club ? <small>{club}</small> : null}</span>
      </p>
    );
  };
  const foot = bye ? '' : [m.matchNumber ? `Match ${m.matchNumber}` : '', bracketWhenWhere(m), outcomeNote(m.status), gamesText(m.games)].filter(Boolean).join(' · ');
  return (
    <div className="ps-sheet-match">
      <p className="sr-only">{bracketMatchSummary(m)}</p>
      <div aria-hidden="true">
        {line('A', m.a)}
        {line('B', m.b)}
        {foot ? <p className="ps-sheet-foot">{foot}</p> : null}
      </div>
    </div>
  );
}
