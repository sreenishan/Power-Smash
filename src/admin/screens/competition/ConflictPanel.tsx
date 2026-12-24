// "Check for clashes": every clash in the SAVED schedule of a tournament, across all its events, worked out on the server with a match
// length and a rest the organizer can change. It loads by itself. It carries real names, so it is never printed (ps-noprint).
import { useState } from 'react';
import type { CompetitionEventDetail, ConflictReport } from '../../../lib/admin/competition/types';
import type { AdminClient } from '../../../lib/admin/http-store';
import type { Actor, StoreResult } from '../../../lib/admin/types';
import { Badge, Button, cardCls, Field, LoadState, useAdmin, useAsync } from '../../ui';
import { COMP_LIMITS, failureText } from './logic';
import { clashSummary, DEFAULT_DURATION, DEFAULT_REST, matchLinks, minutesForm, type MatchLink } from './schedule-logic';
import { ErrorText, H2, Input, useCompetitionCaps } from './shared';

/** A tournament with every event that has matches. One request after another: a big tournament must not send a dozen at once. */
export async function loadTournamentEvents(client: AdminClient, actor: Actor, tournamentId: string): Promise<StoreResult<{ name: string; events: CompetitionEventDetail[] }>> {
  const list = await client.competitionTournaments();
  if (!list.ok) return list;
  const t = list.data.find((x) => x.id === tournamentId);
  if (!t) return { ok: false, code: 'NOT_FOUND' };
  const events: CompetitionEventDetail[] = [];
  for (const e of t.events.filter((x) => x.matchCount > 0)) {
    const r = await client.competitionEvent({ eventId: e.id }, actor);
    if (!r.ok) return r;
    events.push(r.data);
  }
  return { ok: true, data: { name: t.name, events } };
}

export interface CheckNumbers {
  durationMinutes: number;
  restMinutes: number;
}

export interface ConflictCheck {
  /** false for a scorer: the server refuses the check, so it is never asked for. */
  allowed: boolean;
  numbers: CheckNumbers;
  setNumbers: (n: CheckNumbers) => void;
  loading: boolean;
  report: ConflictReport | null;
  /** The plain sentence when the check could not run. */
  problem: string | null;
}

/** Asks for the report when the screen opens, when the numbers change and after every saved change. */
export function useConflictCheck(tournamentId: string, start: CheckNumbers = { durationMinutes: DEFAULT_DURATION, restMinutes: DEFAULT_REST }): ConflictCheck {
  const { client, actor } = useAdmin();
  const allowed = useCompetitionCaps().conflicts;
  const [numbers, setNumbers] = useState(start);
  const q = useAsync(async (): Promise<StoreResult<{ report: ConflictReport | null; problem: string | null }>> => {
    if (!allowed) return { ok: true, data: { report: null, problem: null } };
    const r = await client.competitionGetConflicts(actor, { tournamentId, ...numbers });
    // a signed-out session is handled by useAsync; any other refusal keeps the server's own sentence
    if (!r.ok && r.code === 'UNAUTHORIZED') return r;
    return { ok: true, data: r.ok ? { report: r.data, problem: null } : { report: null, problem: failureText(r) } };
  }, [tournamentId, allowed, numbers.durationMinutes, numbers.restMinutes]);
  return { allowed, numbers, setNumbers, loading: q.loading, report: q.data?.report ?? null, problem: q.data?.problem ?? null };
}

/** `links` is left out where the matches are not loaded: they are then fetched, but only when there is a clash to link to. */
export function ConflictPanel({ tournamentId, check, links }: { tournamentId: string; check: ConflictCheck; links?: ReadonlyMap<string, MatchLink> }) {
  const [duration, setDuration] = useState(String(check.numbers.durationMinutes));
  const [rest, setRest] = useState(String(check.numbers.restMinutes));
  const [errors, setErrors] = useState<{ duration?: string; rest?: string }>({});
  if (!check.allowed) return null;
  const again = () => {
    const f = minutesForm(duration, rest);
    setErrors(f.errors);
    if (f.value) check.setNumbers(f.value);
  };
  const r = check.report;
  return (
    <section aria-labelledby="clash-h" className={`${cardCls} ps-noprint flex flex-col gap-3`}>
      <H2 id="clash-h">Check for clashes</H2>
      <p className="text-small text-fg-muted">Looks at every match that has a time, in all events: a player in two matches at once or without enough rest, a court used twice, and a round before the matches that feed it.</p>
      <form aria-label="Check for clashes" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); again(); }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Match length (minutes)" htmlFor="clash-duration">
            <Input id="clash-duration" value={duration} inputMode="numeric" maxLength={String(COMP_LIMITS.durationMinutes.max).length} onChange={setDuration} error={errors.duration} />
          </Field>
          <Field label="Rest needed (minutes)" htmlFor="clash-rest">
            <Input id="clash-rest" value={rest} inputMode="numeric" maxLength={String(COMP_LIMITS.restMinutes.max).length} onChange={setRest} error={errors.rest} />
          </Field>
        </div>
        <ErrorText id="clash-duration-error" text={errors.duration} />
        <ErrorText id="clash-rest-error" text={errors.rest} />
        <div><Button type="submit" small>Check again</Button></div>
      </form>
      <div role="status" className="flex flex-col gap-2">
        {check.loading && !r ? <p className="ps-admin-loading">Checking...</p> : null}
        {r ? (
          <p className="flex flex-wrap items-center gap-2">
            <Badge tone={r.conflicts.length > 0 ? 'warn' : r.matches > 0 ? 'good' : 'neutral'}>{r.conflicts.length > 0 ? 'Clashes' : r.matches > 0 ? 'No clashes' : 'Nothing to check'}</Badge>
            <span>{clashSummary(r)}</span>
          </p>
        ) : null}
      </div>
      <ErrorText text={check.problem} />
      {r && r.conflicts.length > 0 ? links ? <ClashList report={r} links={links} /> : <ClashListLoader tournamentId={tournamentId} report={r} /> : null}
    </section>
  );
}

function ClashListLoader({ tournamentId, report }: { tournamentId: string; report: ConflictReport }) {
  const { client, actor } = useAdmin();
  const q = useAsync(() => loadTournamentEvents(client, actor, tournamentId), [tournamentId]);
  // the clashes show at once; the links to the matches follow when the events are here
  return (
    <>
      <ClashList report={report} links={q.data ? matchLinks(q.data.events) : new Map()} />
      {q.error ? <LoadState loading={false} error={q.error}>{null}</LoadState> : null}
    </>
  );
}

/** Each clash in the server's words, with a link to every match in it (exported for the render tests). */
export function ClashList({ report, links }: { report: ConflictReport; links: ReadonlyMap<string, MatchLink> }) {
  return (
    <ul aria-label="Clashes" className="flex flex-col gap-2">
      {report.conflicts.map((c, i) => (
        <li key={`${c.kind}-${i}`} className="ps-admin-row p-3">
          <p className="break-words">{c.message}</p>
          <p className="flex flex-wrap gap-x-4">
            {[...new Set(c.matchIds)].map((id) => {
              const l = links.get(id);
              return l ? <a key={id} href={l.href} className="inline-flex min-h-tap items-center font-semibold">{`Open ${l.text}`}</a> : null;
            })}
          </p>
        </li>
      ))}
    </ul>
  );
}
