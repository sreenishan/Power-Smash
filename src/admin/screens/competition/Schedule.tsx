// A tournament's courts and its order of play. The plan is worked out on the server: first a preview (nothing saved) with every clash in
// plain English, then "Save this plan", which is refused if a match changed since the preview. Matches that already have a time stay
// where they are unless the organizer ticks the box to move them; a clash with them is reported, not prevented. Below the plan, "Check
// for clashes" looks at the whole saved schedule.
import { useState } from 'react';
import type { CompCourtRow, CompetitionTournamentDto, ScheduleResultDto } from '../../../lib/admin/competition/types';
import { formatDate, isIsoDate } from '../../../lib/dates';
import { formatTimeIst, istDateOf } from '../../../components/competition/helpers';
import { Badge, btnCls, Button, Confirm, Empty, Field, LoadState, cardCls, inputCls, useAdmin, useAsync } from '../../ui';
import { ConflictPanel, useConflictCheck, type CheckNumbers } from './ConflictPanel';
import { COMP_LIMITS, compHash, eventTitle, includedIds, toggleLeftOut, windowsProblems, type WindowDraft } from './logic';
import { COURT_COUNT, courtsPreview, courtsToAdd, DEFAULT_DURATION, DEFAULT_REST, minutesForm, nextWindow, tournamentWindows } from './schedule-logic';
import { BackLink, ErrorText, H2, Input, Note, OwnerJob, PublicSwitchNote, useAction, useCompetitionCaps, byRole } from './shared';

export function TournamentSchedule({ tournamentId }: { tournamentId: string }) {
  const { client } = useAdmin();
  const caps = useCompetitionCaps();
  const listQ = useAsync(() => client.competitionTournaments(), []);
  const t = (listQ.data ?? []).find((x) => x.id === tournamentId) ?? null;
  // the clash check starts with the numbers of the plan just saved, so it judges the plan by its own match length
  const [numbers, setNumbers] = useState<CheckNumbers>({ durationMinutes: DEFAULT_DURATION, restMinutes: DEFAULT_REST });
  if (!caps.courts && !caps.schedule) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink href={compHash({ view: 'home' })}>Back to competitions</BackLink>
        <OwnerJob>Courts and the order of play are set by the tournament organizer or the owner. Your matches and their times are under each event.</OwnerJob>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={compHash({ view: 'overview', tournamentId })}>Back to the tournament</BackLink>
      <LoadState loading={listQ.loading && !listQ.data} error={listQ.error}>
        {t ? (
          <>
            <h2 className="text-h3 font-bold text-heading">{t.name}: courts and schedule</h2>
            <PublicSwitchNote />
            <p><a href={compHash({ view: 'order', tournamentId: t.id })} className={btnCls('quiet', true)}>See the order of play</a></p>
            <Courts tournamentId={t.id} />
            {caps.schedule ? <Planner t={t} onSaved={setNumbers} /> : null}
            {caps.conflicts ? <ScheduleClashes key={`${numbers.durationMinutes}-${numbers.restMinutes}`} tournamentId={t.id} start={numbers} /> : null}
          </>
        ) : (
          <p role="alert" className="ps-admin-callout ps-admin-callout-warn">That tournament was not found. Go back and open it again.</p>
        )}
      </LoadState>
    </div>
  );
}

function ScheduleClashes({ tournamentId, start }: { tournamentId: string; start: CheckNumbers }) {
  const check = useConflictCheck(tournamentId, start);
  return <ConflictPanel tournamentId={tournamentId} check={check} />;
}

// ----------------------------------------------------------------------------- courts and venues

export function Courts({ tournamentId }: { tournamentId: string }) {
  const { client, actor, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const q = useAsync(() => client.competitionCourts({ tournamentId }), [tournamentId]);
  const [label, setLabel] = useState('');
  const [venueId, setVenueId] = useState('');
  const [venueName, setVenueName] = useState('');
  const [venueCity, setVenueCity] = useState('');
  const courtAct = useAction();
  const venueAct = useAction();
  const courts = [...(q.data?.courts ?? [])].sort((a, b) => a.sort - b.sort);
  const venues = q.data?.venues ?? [];
  const venueOf = new Map(venues.map((v) => [v.id, v]));

  const addCourt = async () => {
    const sort = courts.reduce((m, c) => Math.max(m, c.sort), 0) + 1;
    const r = await courtAct.run(() => client.competitionSaveCourt(actor, { id: null, tournamentId, venueId: venueId === '' ? null : venueId, label, sort, reason: `Court added ${byRole(actor.role)}` }));
    if (!r) return;
    notify('Court added.');
    setLabel('');
    bump();
  };
  const addVenue = async () => {
    const r = await venueAct.run(() => client.competitionSaveVenue(actor, { id: null, name: venueName, city: venueCity.trim() === '' ? null : venueCity, reason: 'Venue added by owner' }));
    if (!r) return;
    notify('Venue added.');
    setVenueName('');
    setVenueCity('');
    setVenueId(r.id);
    bump();
  };

  return (
    <section aria-labelledby="courts-h" className={`${cardCls} flex flex-col gap-3`}>
      <H2 id="courts-h">Courts</H2>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {courts.length === 0 ? <Empty>No courts yet. Add the courts the matches are played on.</Empty> : (
          <ul aria-label="Courts of this tournament" className="flex flex-col gap-1">
            {courts.map((c) => {
              const v = c.venueId ? venueOf.get(c.venueId) : undefined;
              return <CourtRow key={c.id} court={c} place={v ? `${v.name}${v.city ? `, ${v.city}` : ''}` : ''} canRename={caps.courts} />;
            })}
          </ul>
        )}
      </LoadState>
      {caps.courts && q.data ? <SeveralCourts tournamentId={tournamentId} courts={courts} /> : null}
      {caps.courts ? <form aria-label="Add a court" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void addCourt(); }}>
        <Field label="Court name" htmlFor="court-label" hint='For example "Court 3" or "Centre court".'>
          <Input id="court-label" value={label} maxLength={40} onChange={setLabel} error={courtAct.fields['label']} />
        </Field>
        <ErrorText id="court-label-error" text={courtAct.fields['label']} />
        <Field label="Venue" htmlFor="court-venue">
          <select id="court-venue" className={inputCls} value={venueId} onChange={(e) => setVenueId(e.target.value)}>
            <option value="">Not stated</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? `, ${v.city}` : ''}</option>)}
          </select>
        </Field>
        <ErrorText text={courtAct.error && !courtAct.fields['label'] ? courtAct.error : null} />
        <div><Button type="submit" variant="primary" busy={courtAct.busy}>Add the court</Button></div>
      </form> : null}
      {caps.venues ? <details className="ps-admin-row px-3 py-1">
        <summary className="min-h-tap cursor-pointer py-2 font-semibold">Add a venue</summary>
        <form aria-label="Add a venue" className="mt-2 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void addVenue(); }}>
          <Field label="Venue name" htmlFor="venue-name">
            <Input id="venue-name" value={venueName} maxLength={160} onChange={setVenueName} error={venueAct.fields['name']} />
          </Field>
          <ErrorText id="venue-name-error" text={venueAct.fields['name']} />
          <Field label="City (optional)" htmlFor="venue-city">
            <Input id="venue-city" value={venueCity} maxLength={60} onChange={setVenueCity} error={venueAct.fields['city']} />
          </Field>
          <ErrorText id="venue-city-error" text={venueAct.fields['city']} />
          <ErrorText text={venueAct.error && !venueAct.fields['name'] && !venueAct.fields['city'] ? venueAct.error : null} />
          <div><Button type="submit" busy={venueAct.busy}>Add the venue</Button></div>
        </form>
      </details> : <OwnerJob>Venues are shared by every tournament, so only the owner adds them. If your venue is missing from the list, ask the owner to add it.</OwnerJob>}
    </section>
  );
}

/** One court with its rename form. There is no delete: matches and scores point at the court. */
export function CourtRow({ court, place, canRename }: { court: CompCourtRow; place: string; canRename: boolean }) {
  const { client, actor, notify, bump } = useAdmin();
  const [name, setName] = useState<string | null>(null);
  const act = useAction();
  const id = `court-name-${court.id}`;
  const close = () => {
    setName(null);
    act.clear();
  };
  const save = async () => {
    const label = (name ?? '').trim();
    if (label === '') return act.fail('Type a name for the court.', { label: 'Type a name for the court.' });
    if (label === court.label) return close();
    const r = await act.run(() => client.competitionSaveCourt(actor, { id: court.id, tournamentId: court.tournamentId, venueId: court.venueId, label, sort: court.sort, reason: `Court renamed ${byRole(actor.role)}` }));
    if (!r) return;
    notify(`${court.label} is now called ${label}.`);
    close();
    bump();
  };
  return (
    <li className="flex flex-col gap-2 border-b border-line py-1 last:border-b-0">
      <div className="flex min-h-tap items-center justify-between gap-3">
        <span className="min-w-0 break-words"><span className="font-semibold">{court.label}</span>{place ? ` · ${place}` : ''}</span>
        {canRename && name === null ? <Button small onClick={() => setName(court.label)}>Rename<span className="sr-only"> {court.label}</span></Button> : null}
      </div>
      {name !== null ? (
        <form aria-label={`Rename ${court.label}`} className="flex flex-col gap-2 pb-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label={`New name for ${court.label}`} htmlFor={id}>
            <Input id={id} value={name} maxLength={40} onChange={setName} error={act.error} />
          </Field>
          <ErrorText id={`${id}-error`} text={act.fields['label'] ?? act.error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" small variant="primary" busy={act.busy}>Save the name</Button>
            <Button small onClick={close}>Cancel</Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}

/** "How many courts?": Court 1 to Court N in one press; names already there are left alone. */
function SeveralCourts({ tournamentId, courts }: { tournamentId: string; courts: readonly CompCourtRow[] }) {
  const { client, actor, notify, bump } = useAdmin();
  const [count, setCount] = useState('');
  const act = useAction();
  const labels = courts.map((c) => c.label);
  const add = courtsToAdd(count, labels);
  const go = async () => {
    if (add === null) return act.fail(`Type a number from ${COURT_COUNT.min} to ${COURT_COUNT.max}.`);
    let sort = courts.reduce((m, c) => Math.max(m, c.sort), 0);
    let done = 0;
    for (const label of add) {
      sort += 1;
      const at = sort;
      const r = await act.run(() => client.competitionSaveCourt(actor, { id: null, tournamentId, venueId: null, label, sort: at, reason: `Court added ${byRole(actor.role)}` }));
      // stop at the first refusal: its sentence shows below, and the courts added so far stay
      if (!r) break;
      done += 1;
    }
    if (add.length === 0) notify('All of these courts are there already.');
    if (done === 0) return;
    notify(done === add.length ? `${done} ${done === 1 ? 'court' : 'courts'} added.` : `${done} of ${add.length} courts added. Press the button again to add the rest.`);
    if (done === add.length) setCount('');
    bump();
  };
  return (
    <form aria-label="Add several courts" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <Field label="How many courts?" htmlFor="court-count" hint={courtsPreview(count, labels)}>
        <Input id="court-count" value={count} inputMode="numeric" maxLength={2} onChange={setCount} error={act.error} />
      </Field>
      <ErrorText id="court-count-error" text={act.error} />
      <div><Button type="submit" variant="primary" busy={act.busy}>Add these courts</Button></div>
    </form>
  );
}

// ----------------------------------------------------------------------------- the plan

function Planner({ t, onSaved }: { t: CompetitionTournamentDto; onSaved: (n: CheckNumbers) => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const courtsQ = useAsync(() => client.competitionCourts({ tournamentId: t.id }), [t.id]);
  const courts = [...(courtsQ.data?.courts ?? [])].sort((a, b) => a.sort - b.sort);
  const [windows, setWindows] = useState<WindowDraft[]>(() => tournamentWindows(t.startDate, t.endDate));
  const [duration, setDuration] = useState(String(DEFAULT_DURATION));
  const [rest, setRest] = useState(String(DEFAULT_REST));
  const [moveScheduled, setMoveScheduled] = useState(false);
  // The boxes the owner UNticked: a court or event added later is ticked by default.
  const [eventsLeftOut, setEventsLeftOut] = useState<string[]>([]);
  const [courtsLeftOut, setCourtsLeftOut] = useState<string[]>([]);
  const [plan, setPlan] = useState<ScheduleResultDto | null>(null);
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const chosenEvents = includedIds(t.events.map((e) => e.id), eventsLeftOut);
  const chosenCourts = includedIds(courts.map((c) => c.id), courtsLeftOut);
  const setWindow = (i: number, k: keyof WindowDraft, v: string) => {
    setWindows((ws) => ws.map((w, j) => (j === i ? { ...w, [k]: v } : w)));
    setPlan(null);
  };

  const input = () => {
    const errors: Record<string, string> = {};
    const wp = windowsProblems(windows.map((w) => ({ date: w.date.trim(), start: w.start.trim(), end: w.end.trim() })));
    if (wp.length > 0) errors['windows'] = wp.join(' ');
    const minutes = minutesForm(duration, rest);
    Object.assign(errors, minutes.errors);
    if (chosenEvents.length === 0) errors['events'] = 'Choose at least one event.';
    if (chosenCourts.length === 0) errors['courts'] = 'Choose at least one court.';
    if (Object.keys(errors).length > 0 || !minutes.value) {
      act.fail('Check the form.', errors);
      return null;
    }
    return { tournamentId: t.id, eventIds: chosenEvents, courtIds: chosenCourts, windows: windows.map((w) => ({ date: w.date.trim(), start: w.start.trim(), end: w.end.trim() })), ...minutes.value, moveScheduled };
  };
  const preview = async () => {
    const i = input();
    if (!i) return;
    const r = await act.run(() => client.competitionSchedule(actor, { ...i, save: false, reason: `Schedule previewed ${byRole(actor.role)}` }));
    setPlan(r);
  };
  const save = async () => {
    const i = input();
    if (!i || !plan) return;
    const r = await act.run(() => client.competitionSchedule(actor, { ...i, save: true, expected: plan.revisions, reason: `Schedule saved ${byRole(actor.role)}` }));
    setAsking(false);
    if (!r) {
      setPlan(null);
      return;
    }
    setPlan(r);
    onSaved({ durationMinutes: i.durationMinutes, restMinutes: i.restMinutes });
    notify(`${r.saved} ${r.saved === 1 ? 'match' : 'matches'} given a time and court.${r.problems.length > 0 ? ' Some could not be saved: see the list.' : ''}`);
    bump();
  };

  return (
    <section aria-labelledby="plan-h" className={`${cardCls} flex flex-col gap-3`}>
      <H2 id="plan-h">Plan the order of play</H2>
      <p className="text-small text-fg-muted">Gives a time and a court to every match that has no result yet. Matches already given a time stay where they are, unless you tick the box below. A later round waits for the matches that feed it.</p>
      <form aria-label="Plan the order of play" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void preview(); }}>
        <fieldset className="flex flex-col gap-3" aria-describedby={act.fields['windows'] ? 'plan-windows-error' : undefined}>
          <legend className="text-small font-semibold text-heading">Playing days (India time)</legend>
          <p className="text-small text-fg-muted">The hours are only a start: change them to the hours of your hall.</p>
          {windows.map((w, i) => (
            <div key={i} role="group" aria-label={`Day ${i + 1}`} className="grid grid-cols-2 gap-3 rounded-md bg-(--ps-admin-chip-bg) p-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1"><Field label={`Day ${i + 1}: date`} htmlFor={`plan-d${i}`}><Input id={`plan-d${i}`} type="date" value={w.date} onChange={(v) => setWindow(i, 'date', v)} /></Field></div>
              <Field label="From" htmlFor={`plan-s${i}`}><Input id={`plan-s${i}`} type="time" value={w.start} onChange={(v) => setWindow(i, 'start', v)} /></Field>
              <Field label="Until" htmlFor={`plan-e${i}`}><Input id={`plan-e${i}`} type="time" value={w.end} onChange={(v) => setWindow(i, 'end', v)} /></Field>
              {windows.length > 1 ? <div className="col-span-2 sm:col-span-3"><Button small onClick={() => { setWindows((ws) => ws.filter((_, j) => j !== i)); setPlan(null); }}>{`Remove day ${i + 1}`}</Button></div> : null}
            </div>
          ))}
          {windows.length < COMP_LIMITS.playingDays.max ? <div><Button small onClick={() => { setWindows((ws) => [...ws, nextWindow(ws)]); setPlan(null); }}>Add a day</Button></div> : <p className="text-small text-fg-muted">{`At most ${COMP_LIMITS.playingDays.max} playing days in one plan.`}</p>}
        </fieldset>
        <ErrorText id="plan-windows-error" text={act.fields['windows']} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="One match takes (minutes)" htmlFor="plan-duration" hint={`Usually 30. ${COMP_LIMITS.durationMinutes.min} to ${COMP_LIMITS.durationMinutes.max}.`}>
            <Input id="plan-duration" value={duration} inputMode="numeric" maxLength={3} onChange={(v) => { setDuration(v); setPlan(null); }} error={act.fields['duration']} />
          </Field>
          <Field label="Rest between a player's matches (minutes)" htmlFor="plan-rest" hint={`Usually 20. ${COMP_LIMITS.restMinutes.min} to ${COMP_LIMITS.restMinutes.max}.`}>
            <Input id="plan-rest" value={rest} inputMode="numeric" maxLength={3} onChange={(v) => { setRest(v); setPlan(null); }} error={act.fields['rest']} />
          </Field>
        </div>
        <ErrorText id="plan-duration-error" text={act.fields['duration']} />
        <ErrorText id="plan-rest-error" text={act.fields['rest']} />
        <label className="flex min-h-tap items-center gap-2">
          <input type="checkbox" className="h-5 w-5" checked={moveScheduled} onChange={(e) => { setMoveScheduled(e.target.checked); setPlan(null); }} />
          Also move matches that already have a time
        </label>
        <fieldset>
          <legend className="text-small font-semibold text-heading">Events</legend>
          {t.events.length === 0 ? <p className="text-fg-muted">No events yet.</p> : t.events.map((e) => (
            <label key={e.id} className="flex min-h-tap items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={chosenEvents.includes(e.id)} onChange={(ev) => { setEventsLeftOut((l) => toggleLeftOut(l, e.id, ev.target.checked)); setPlan(null); }} />
              {eventTitle(e)} ({e.matchCount} {e.matchCount === 1 ? 'match' : 'matches'})
            </label>
          ))}
        </fieldset>
        <ErrorText text={act.fields['events']} />
        <fieldset>
          <legend className="text-small font-semibold text-heading">Courts</legend>
          {courts.length > 0 ? <p className="text-small text-fg-muted">All courts are ticked, including any you add later. Untick a court to leave it out of this plan.</p> : null}
          {courts.length === 0 ? <p className="text-fg-muted">Add courts above first.</p> : courts.map((c) => (
            <label key={c.id} className="flex min-h-tap items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={chosenCourts.includes(c.id)} onChange={(ev) => { setCourtsLeftOut((l) => toggleLeftOut(l, c.id, ev.target.checked)); setPlan(null); }} />
              {c.label}
            </label>
          ))}
        </fieldset>
        <ErrorText text={act.fields['courts']} />
        <ErrorText text={act.error} />
        <div><Button type="submit" variant="primary" busy={act.busy}>See the plan</Button></div>
      </form>
      {plan ? <PlanView plan={plan} /> : null}
      {plan && plan.saved === 0 && plan.placed.length > 0 ? (
        <div>
          <Button variant="primary" onClick={() => setAsking(true)}>Save this plan</Button>
          {asking ? (
            <Confirm
              title="Save this plan?"
              body={`${plan.placed.length} ${plan.placed.length === 1 ? 'match gets' : 'matches get'} the time and court shown.${plan.conflicts.length > 0 ? ` There ${plan.conflicts.length === 1 ? 'is 1 clash' : `are ${plan.conflicts.length} clashes`}: you can still change single matches afterwards.` : ''}${moveScheduled ? ' Matches that already had a time can move.' : ''} You can change any match later until it has a result.`}
              confirmLabel="Save this plan"
              busy={act.busy}
              onConfirm={() => void save()}
              onCancel={() => setAsking(false)}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

function PlanView({ plan }: { plan: ScheduleResultDto }) {
  const sorted = [...plan.placed].sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.courtLabel.localeCompare(b.courtLabel, 'en-IN', { numeric: true }));
  const days = new Map<string, typeof sorted>();
  for (const p of sorted) {
    const day = istDateOf(p.start) ?? 'unknown';
    days.set(day, [...(days.get(day) ?? []), p]);
  }
  return (
    <div role="region" aria-label={plan.saved > 0 ? 'Saved plan' : 'Plan preview'} className="flex flex-col gap-3">
      <p className="flex flex-wrap gap-2">
        <Badge tone={plan.saved > 0 ? 'good' : 'neutral'}>{plan.saved > 0 ? `Saved: ${plan.saved}` : 'Preview: nothing saved yet'}</Badge>
        <Badge>{`${plan.placed.length} placed`}</Badge>
        {plan.unplaced.length > 0 ? <Badge tone="warn">{`${plan.unplaced.length} not placed`}</Badge> : null}
        <Badge tone={plan.conflicts.length > 0 ? 'warn' : 'good'}>{plan.conflicts.length === 0 ? 'No clashes' : `${plan.conflicts.length} ${plan.conflicts.length === 1 ? 'clash' : 'clashes'}`}</Badge>
      </p>
      {plan.conflicts.length > 0 ? (
        <section aria-labelledby="plan-clashes" className="rounded-lg border border-ps-live border-l-4 bg-ps-live-tint p-3 text-ps-ink">
          <h3 id="plan-clashes" className="font-bold">Clashes</h3>
          <ul className="list-disc pl-5">{plan.conflicts.map((c, i) => <li key={`${c.kind}-${i}`}>{c.message}</li>)}</ul>
        </section>
      ) : null}
      {plan.unplaced.length > 0 ? (
        <section aria-labelledby="plan-unplaced">
          <h3 id="plan-unplaced" className="font-bold">Not placed</h3>
          <ul className="list-disc pl-5">{plan.unplaced.map((u) => <li key={u.matchId}>{u.label}: {u.reason}</li>)}</ul>
        </section>
      ) : null}
      {plan.problems.length > 0 ? <Note tone="warn">{plan.problems.join(' ')}</Note> : null}
      {sorted.length === 0 ? <Empty>No match needs a time.</Empty> : [...days.entries()].map(([day, items]) => (
        <section key={day} aria-label={isIsoDate(day) ? formatDate(day) : 'Day not known'}>
          <h3 className="font-bold">{isIsoDate(day) ? formatDate(day) : 'Day not known'}</h3>
          <ol className="mt-1 flex flex-col gap-1">
            {items.map((p) => <li key={p.matchId} className="rounded-md border border-line p-2"><span className="font-semibold">{formatTimeIst(p.start) ?? 'Time not known'}</span> · {p.courtLabel} · {p.label}</li>)}
          </ol>
        </section>
      ))}
    </div>
  );
}
