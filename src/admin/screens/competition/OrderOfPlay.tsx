// Every match of a tournament in playing order (D-156), across its events: filters for event, round, court and status, a warning where a
// court or a player is booked twice, and a Print button. Read only: a match's time, court and result are changed on its event.
import { useState } from 'react';
import type { CompetitionEventDetail } from '../../../lib/admin/competition/types';
import type { StoreResult } from '../../../lib/admin/types';
import { formatDate, isIsoDate } from '../../../lib/dates';
import { Badge, Button, Empty, Field, Icon, inputCls, LoadState, useAdmin, useAsync } from '../../ui';
import { compHash, filterPlay, NO_PLAY_FILTER, orderOfPlay, playChoices, PLAY_STATE_LABEL, type PlayFilter, type PlayRow, type PlayState } from './logic';
import { BackLink } from './shared';

export function OrderOfPlay({ tournamentId }: { tournamentId: string }) {
  const { client, actor } = useAdmin();
  const q = useAsync(async (): Promise<StoreResult<{ name: string; events: CompetitionEventDetail[] }>> => {
    const list = await client.competitionTournaments();
    if (!list.ok) return list;
    const t = list.data.find((x) => x.id === tournamentId);
    if (!t) return { ok: false, code: 'NOT_FOUND' };
    const events: CompetitionEventDetail[] = [];
    // one after another: a big tournament must not send a dozen requests at once
    for (const e of t.events.filter((x) => x.matchCount > 0)) {
      const r = await client.competitionEvent({ eventId: e.id }, actor);
      if (!r.ok) return r;
      events.push(r.data);
    }
    return { ok: true, data: { name: t.name, events } };
  }, [tournamentId]);
  return (
    <div className="flex flex-col gap-4">
      <div className="ps-noprint"><BackLink href={compHash({ view: 'home' })}>Back to competitions</BackLink></div>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {q.data ? <OrderOfPlayView name={q.data.name} events={q.data.events} /> : null}
      </LoadState>
    </div>
  );
}

const dayText = (day: string | null): string => (day && isIsoDate(day) ? formatDate(day) : 'No time yet');

/** The table once loaded (split out so tests render it without effects). */
export function OrderOfPlayView({ name, events }: { name: string; events: readonly CompetitionEventDetail[] }) {
  const [f, setF] = useState<PlayFilter>(NO_PLAY_FILTER);
  const all = orderOfPlay(events);
  const rows = filterPlay(all, f);
  const { rounds, courts } = playChoices(all);
  const clashes = all.filter((r) => r.clash !== null).length;
  const titles = new Map(all.map((r) => [r.eventId, r.eventTitle]));
  const days = new Map<string, PlayRow[]>();
  for (const r of rows) days.set(dayText(r.day), [...(days.get(dayText(r.day)) ?? []), r]);
  const select = (id: string, label: string, value: string, options: readonly (readonly [string, string])[], allLabel: string, onPick: (v: string) => void) => (
    <Field label={label} htmlFor={id}>
      <select id={id} className={inputCls} value={value} onChange={(e) => onPick(e.target.value)}>
        <option value="">{allLabel}</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </Field>
  );
  const chosen = [titles.get(f.eventId), f.round, f.court, f.state ? PLAY_STATE_LABEL[f.state] : ''].filter(Boolean).join(', ');
  if (all.length === 0) return <Empty>No matches yet. They are made when a draw is published.</Empty>;
  return (
    <>
      <div className="ps-noprint flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {select('play-event', 'Event', f.eventId, [...titles], 'All events', (v) => setF({ ...f, eventId: v }))}
          {select('play-round', 'Round', f.round, rounds.map((r) => [r, r]), 'All rounds', (v) => setF({ ...f, round: v }))}
          {select('play-court', 'Court', f.court, courts.map((c) => [c, c]), 'All courts', (v) => setF({ ...f, court: v }))}
          {select('play-state', 'Status', f.state, Object.entries(PLAY_STATE_LABEL), 'Any status', (v) => setF({ ...f, state: v as '' | PlayState }))}
        </div>
        <p role="status" className="ps-num text-small text-fg-muted">{rows.length === all.length ? `${all.length} ${all.length === 1 ? 'match' : 'matches'}` : `Showing ${rows.length} of ${all.length} matches`}</p>
        {clashes > 0 ? <p className="ps-admin-callout ps-admin-callout-warn"><Icon name="alert" size={18} /><span>{clashes === 1 ? '1 match clashes' : `${clashes} matches clash`} with another: the same court or player within 30 minutes. They are marked below.</span></p> : null}
        <div><Button onClick={() => window.print()}>Print this list</Button></div>
      </div>
      <article className="ps-sheet ps-sheet-portrait" aria-label="Order of play">
        <header>
          <h2>Order of play</h2>
          <p>{[name, chosen].filter(Boolean).join(' · ')}</p>
        </header>
        {rows.length === 0 ? <p>No match fits these filters.</p> : null}
        {[...days].map(([day, items]) => (
          <section key={day} aria-label={day}>
            <h3>{day}</h3>
            <div className="ps-sheet-scroll" role="region" aria-label={`Matches: ${day}`} tabIndex={0}>
              <table className="ps-sheet-table ps-sheet-play">
                <thead><tr><th scope="col">Time</th><th scope="col">Court</th><th scope="col">Match</th><th scope="col">Players</th><th scope="col">Score</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.id} data-play={r.id}>
                      <td>{r.time}</td>
                      <td>{r.court}</td>
                      <td><a href={compHash({ view: 'event', eventId: r.eventId, tab: 'matches' })}>{r.eventTitle}</a><small>{r.round} · Match {r.matchNumber}</small></td>
                      <td>{r.a}<small>versus</small>{r.b}{r.clash ? <strong className="ps-sheet-clash">Clash: {r.clash}</strong> : null}</td>
                      <td>{r.score}</td>
                      <td><Badge tone={r.state === 'live' ? 'warn' : r.confirmed ? 'good' : 'neutral'}>{r.status}</Badge>{r.state === 'done' && !r.confirmed && r.status !== 'Cancelled' ? <small>Not confirmed yet</small> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </article>
    </>
  );
}
