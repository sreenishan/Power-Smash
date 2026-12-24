import { useEffect, useRef, useState } from 'react';
import type { TournamentCandidate } from '../../lib/admin/types';
import { changedTournamentFields, TOURNAMENT_FIELD_LABELS, TOURNAMENT_LIMITS, validateTournamentEdit, type TournamentDetails, type TournamentEditInput } from '../../lib/admin/tournament-edit';
import { CATEGORY_LABELS } from '../../lib/archive/labels';
import { TOURNAMENT_LEVELS } from '../../lib/archive/types';
import { todayIst } from '../../lib/dates';
import { CATEGORIES } from '../../lib/parser/types';
import { Badge, Button, Confirm, Empty, Field, LoadState, TextInput, cardCls, inputCls, useAdmin, useAsync, useBusy } from '../ui';
import { coverageGap, STATUS_LABEL } from '../../lib/admin/filming-permission';
import { FilmingPermissionPanel } from './FilmingPermission';
import { TournamentPosterForm } from './TournamentPoster';
import { UpdateWebsiteButton } from './UpdateWebsite';
import { STALE_TOURNAMENT_DETAILS } from '../messages';
import { PageDetailsForm } from './competition/PageDetails';
import { parseTournamentHash, type TournamentPart } from './competition/tournament-links';
import { TournamentRulesForm } from './competition/TournamentRules';

const REGION = { tamil_nadu: 'Tamil Nadu', other_india: 'Elsewhere in India', international: 'International', unknown: 'Place not known' } as const;
const LEVEL_LABEL: Record<(typeof TOURNAMENT_LEVELS)[number], string> = {
  district: 'District', state: 'State', zonal: 'Zonal', national: 'National', open: 'Open', corporate: 'Corporate', veterans: 'Veterans', school_college: 'School or college', other: 'Other',
};

type Tab = 'submitted' | 'added' | 'found' | 'approved';
const VISIBILITY = { public: 'Shown on the site', listed_no_player_pages: 'Listed only', hidden: 'Hidden' } as const;

// What a details save changes on the website (D-140): the tournament's own page and the tournament lists are built from the database, so a
// change shows after a website update. Two things do not follow it: "Power Smash films this" is not shown anywhere, and the Featured
// group is read together with the video archive, which has its own switch.
export const TOURNAMENT_SWITCH_NOTE =
  'Changes here show on powersmash.in after you press "Update the website": the name, dates, venue and city, on the tournament\'s own page and in the lists. Two things are different: a featured tournament moves to the top of the Tournaments page only once the video archive is switched on for the website, and "Power Smash films this" is for your own records and is not shown.';

/** The tab a tournament opened by address is on. */
function tabOf(id: string, waiting: readonly TournamentCandidate[]): Tab {
  const t = waiting.find((x) => x.id === id);
  return !t ? 'approved' : t.source === 'submitted' ? 'submitted' : t.source === 'admin' ? 'added' : 'found';
}

export function Tournaments() {
  const { client } = useAdmin();
  const q = useAsync(() => client.listTournamentCandidates(), []);
  const approvedQ = useAsync(() => client.listApprovedTournaments(), []);
  // #/tournaments/<id>/rules opens that tournament's card (the overview of a competition links here); a tab tapped later wins
  const [target, setTarget] = useState(() => parseTournamentHash(typeof location === 'undefined' ? '' : location.hash));
  const [picked, setTab] = useState<Tab | null>(null);
  useEffect(() => {
    const on = () => {
      setTarget(parseTournamentHash(location.hash));
      setTab(null);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [adding, setAdding] = useState(false);
  // the memory store lists every tournament as a candidate; the database store lists pending ones only. Waiting = not approved yet.
  const waiting = (q.data ?? []).filter((t) => t.status === 'pending');
  const submitted = waiting.filter((t) => t.source === 'submitted');
  const added = waiting.filter((t) => t.source === 'admin');
  const found = waiting.filter((t) => t.source === 'parsed');
  const approved = approvedQ.data ?? [];
  const tab: Tab = picked ?? (target ? tabOf(target.id, waiting) : 'submitted');
  const list = tab === 'submitted' ? submitted : tab === 'added' ? added : tab === 'found' ? found : approved;
  const TABS: readonly (readonly [Tab, string])[] = [
    ['submitted', `Submitted by organizers (${submitted.length})`],
    ['added', `Added by you (${added.length})`],
    ['found', `Found in video titles (${found.length})`],
    ['approved', `Approved (${approved.length})`],
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setAdding(!adding)}>{adding ? 'Close new tournament' : 'New tournament'}</Button>
        <UpdateWebsiteButton primary={false} />
      </div>
      <p className="text-small text-fg-muted">After you approve or change a tournament, press &quot;Update the website&quot; so it shows on powersmash.in.</p>
      {adding ? <NewTournamentForm onDone={() => { setAdding(false); setTab('added'); }} /> : null}
      <div role="tablist" aria-label="Tournament lists" className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-tap rounded-md border px-3 text-small font-bold ${tab === k ? 'border-ps-volt bg-ps-volt text-ps-ink' : 'border-line-strong bg-surface text-fg'}`}>{label}</button>
        ))}
      </div>
      <p className="text-fg-muted">
        {tab === 'submitted'
          ? 'Organizers send these through the website. Check the organizer is real before you approve.'
          : tab === 'added'
            ? 'Tournaments you added with "New tournament". Approve one to show it on the site; then add its events under Competitions.'
          : tab === 'found'
            ? 'Found in video titles. A tournament page needs 3 or more matches, or your approval.'
            : 'Tournaments you approved. Press "Details" to correct the name, place or dates, "Page on the website" for the texts on its page, or "Rules and registration deadline".'}{' '}
        Events outside Tamil Nadu are only listed with their videos: they never get a tournament page.
      </p>
      {/* while a list reloads after a save, keep showing it, so other open Details forms keep what was typed */}
      <LoadState loading={tab === 'approved' ? approvedQ.loading && !approvedQ.data : q.loading && !q.data} error={tab === 'approved' ? approvedQ.error : q.error}>
        {list.length > 0 ? list.map((t) => {
          const part = target?.id === t.id ? target.part : null;
          return <Candidate key={`${t.id}-${part ?? ''}`} t={t} approved={tab === 'approved'} open={part} />;
        }) : <Empty>{tab === 'submitted' ? 'No organizer submissions waiting.' : tab === 'added' ? 'Nothing you added is waiting. Press "New tournament" to add one.' : tab === 'found' ? 'No tournaments waiting for a decision.' : 'No approved tournaments yet.'}</Empty>}
      </LoadState>
    </div>
  );
}

// The owner adds a tournament (0028). The address, year and region are worked out on the server by the same rule as an organizer
// submission; it waits under "Added by you" until Approve, like every other tournament.
type NewForm = { name: string; startDate: string; endDate: string; venue: string; city: string; district: string };
const EMPTY_NEW: NewForm = { name: '', startDate: '', endDate: '', venue: '', city: '', district: '' };

function NewTournamentForm({ onDone }: { onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [f, setF] = useState<NewForm>(EMPTY_NEW);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, run] = useBusy();
  const set = (k: keyof NewForm, v: string) => setF((x) => ({ ...x, [k]: v }));
  const err = (k: string) => (errors[k] ? <p role="alert" className="font-semibold text-ps-live">{errors[k]}</p> : null);
  const opt = (v: string) => (v.trim() === '' ? null : v.trim());
  const save = async () => {
    const local: Record<string, string> = {};
    if (f.name.trim().length < 2) local['name'] = 'Type the tournament name.';
    if (f.startDate === '') local['startDate'] = 'Choose the first day.';
    if (f.endDate !== '' && f.startDate !== '' && f.endDate < f.startDate) local['endDate'] = 'The last day must be on or after the first day.';
    setErrors(local);
    if (Object.keys(local).length > 0) return;
    const r = await run(() =>
      client.createTournament(actor, { name: f.name.trim(), startDate: f.startDate, endDate: opt(f.endDate), venue: opt(f.venue), city: opt(f.city), district: opt(f.district), reason: 'Tournament added by owner' }),
    );
    if (!r) return;
    if (check(r)) {
      notify('Added. It is waiting under "Added by you": approve it to show it on the site.');
      setF(EMPTY_NEW);
      bump();
      onDone();
    } else setErrors(r.errors ?? {});
  };
  return (
    <form className={`${cardCls} flex flex-col gap-3`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p className="text-body font-bold">New tournament</p>
      <p className="text-small text-fg-muted">It stays hidden until you approve it. After that, add its events (Men's singles and so on) under Competitions.</p>
      <Field label="Name" htmlFor="nt-name" hint="For example Coimbatore District Open. The year is added from the first day.">
        <TextInput id="nt-name" value={f.name} onChange={(v) => set('name', v)} maxLength={TOURNAMENT_LIMITS.name + 20} />
      </Field>
      {err('name')}
      <Field label="First day" htmlFor="nt-start">
        <TextInput id="nt-start" type="date" value={f.startDate} onChange={(v) => set('startDate', v)} />
      </Field>
      {err('startDate')}
      <Field label="Last day" htmlFor="nt-end" hint="Leave empty for a one-day tournament.">
        <TextInput id="nt-end" type="date" value={f.endDate} onChange={(v) => set('endDate', v)} />
      </Field>
      {err('endDate')}
      <Field label="Venue" htmlFor="nt-venue" hint="Optional.">
        <TextInput id="nt-venue" value={f.venue} onChange={(v) => set('venue', v)} maxLength={TOURNAMENT_LIMITS.venue + 20} />
      </Field>
      {err('venue')}
      <Field label="City" htmlFor="nt-city" hint="Optional.">
        <TextInput id="nt-city" value={f.city} onChange={(v) => set('city', v)} maxLength={TOURNAMENT_LIMITS.city + 20} />
      </Field>
      {err('city')}
      <Field label="District" htmlFor="nt-district" hint="Optional. A Tamil Nadu district marks it as Tamil Nadu.">
        <TextInput id="nt-district" value={f.district} onChange={(v) => set('district', v)} maxLength={TOURNAMENT_LIMITS.district + 20} />
      </Field>
      {err('district')}
      {err('form')}
      <div><Button type="submit" variant="primary" busy={busy}>Add tournament</Button></div>
    </form>
  );
}

// D-146 (0032): an approved tournament is running, completed or cancelled; every change can be set back
const STATUS_WORDS = { published: 'On or coming up', completed: 'Completed', cancelled: 'Cancelled' } as const;
type RunStatus = keyof typeof STATUS_WORDS;
const STATUS_NOTE: Record<RunStatus, string> = {
  published: 'It shows as on now or coming up again.',
  completed: 'It shows as completed. You can set it back.',
  cancelled: 'It shows as cancelled. A tournament an organizer submitted is taken off the site while it is cancelled. You can set it back.',
};

function StatusControl({ t }: { t: TournamentCandidate }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [asking, setAsking] = useState<RunStatus | null>(null);
  const [busy, run] = useBusy();
  if (t.status !== 'published' && t.status !== 'completed' && t.status !== 'cancelled') return null;
  const now = t.status as RunStatus;
  const go = async (status: RunStatus) => {
    const r = await run(() => client.setTournamentStatus(actor, { id: t.id, status, reason: `Marked ${STATUS_WORDS[status].toLowerCase()} by owner` }));
    setAsking(null);
    if (r && check(r)) {
      notify(`${t.name}: ${STATUS_WORDS[status]}.`);
      bump();
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" data-tournament-status>
      <Badge tone={now === 'cancelled' ? 'warn' : now === 'completed' ? 'good' : 'neutral'}>{`Status: ${STATUS_WORDS[now]}`}</Badge>
      {(Object.keys(STATUS_WORDS) as RunStatus[]).filter((x) => x !== now).map((x) => (
        <Button key={x} small onClick={() => setAsking(x)}>{x === 'published' ? 'Set back to on or coming up' : `Mark ${STATUS_WORDS[x].toLowerCase()}`}</Button>
      ))}
      {asking ? <Confirm title={`Mark "${t.name}" ${STATUS_WORDS[asking].toLowerCase()}?`} body={`${STATUS_NOTE[asking]} The website changes after the next update.`} confirmLabel="Yes" busy={busy} onConfirm={() => void go(asking)} onCancel={() => setAsking(null)} /> : null}
    </div>
  );
}

const CHECKLIST = ['I have checked the organizer is real (call or WhatsApp the number they gave).', 'The dates and place look right.', 'I am allowed to film and show the matches, or the organizer agreed.'];

/** `open` is the part an address asked for: the card opens it and comes into view. */
export function Candidate({ t, approved, open = null }: { t: TournamentCandidate; approved: boolean; open?: TournamentPart | null }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [asking, setAsking] = useState<'promote' | 'reject' | 'hide' | null>(null);
  const [editing, setEditing] = useState(open === 'details');
  const [page, setPage] = useState(approved && open === 'page');
  const [rules, setRules] = useState(approved && open === 'rules');
  const [permission, setPermission] = useState(false);
  const [poster, setPoster] = useState(false);
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    card.current?.scrollIntoView({ block: 'start' });
    card.current?.focus({ preventScroll: true });
  }, [open]);
  // D-019: a tournament marked "Power Smash films this" without granted permission shows the gap
  const gap = approved ? coverageGap(t.coveredByPowerSmash === true, t.filmingPermission) : null;
  const [checks, setChecks] = useState<number[]>([]);
  const [busy, run] = useBusy();
  const go = async (decision: 'promote' | 'reject' | 'hide') => {
    const r = await run(() => client.decideTournament(actor, { id: t.id, decision, reason: `${decision} by owner` }));
    setAsking(null);
    if (r && check(r)) {
      notify(decision === 'promote' ? (approved ? 'Shown again.' : 'Approved.') : decision === 'reject' ? 'Rejected.' : 'Hidden.');
      bump();
    }
  };
  const TEXT = {
    // a tournament page needs match videos (D-013, D-098): a fresh organizer submission has none yet
    promote: t.region !== 'tamil_nadu'
      ? 'It is not marked as Tamil Nadu: it gets no tournament page, and it is shown only if places outside Tamil Nadu are switched on.'
      : t.matchCount === 0
        ? 'It is approved. It gets a tournament page once it has match videos.'
        : 'It gets a tournament page after the next publish.',
    reject: 'It is removed from this list and not shown on the site.',
    hide: 'It is hidden from the site. You can approve it later.',
  } as const;
  return (
    <article ref={card} tabIndex={open ? -1 : undefined} className={cardCls}>
      <p className="break-words text-body font-bold">{t.name}{t.editionYear ? ` ${t.editionYear}` : ''}</p>
      <p className="mt-1 flex flex-wrap gap-2">
        <Badge>{REGION[t.region]}</Badge>
        <Badge>{t.matchCount} {t.matchCount === 1 ? 'match' : 'matches'}</Badge>
        {t.source === 'submitted' ? <Badge tone="warn">Submitted by organizer</Badge> : null}
        {t.source === 'admin' ? <Badge>Added by you</Badge> : null}
        {t.isPromoted ? <Badge tone="good">Approved</Badge> : null}
        {approved ? <Badge tone={t.filmingPermission === 'granted' ? 'good' : 'warn'}>{`Filming permission: ${STATUS_LABEL[t.filmingPermission ?? 'unknown']}`}</Badge> : null}
        {approved ? <Badge tone={t.visibility === 'hidden' ? 'warn' : 'neutral'}>{VISIBILITY[t.visibility]}</Badge> : null}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {approved ? null : <Button small variant="primary" onClick={() => { setChecks([]); setAsking('promote'); }}>Approve</Button>}
        {/* an approved tournament that was hidden can be shown again (the same audited decision as Approve) */}
        {approved && t.visibility === 'hidden' ? <Button small variant="primary" onClick={() => setAsking('promote')}>Show again</Button> : null}
        {approved && t.visibility === 'hidden' ? null : <Button small onClick={() => setAsking('hide')}>Hide</Button>}
        {approved ? null : <Button small onClick={() => setAsking('reject')}>Reject</Button>}
        <Button small onClick={() => setEditing(!editing)}>{editing ? 'Close details' : 'Details'}</Button>
        {approved ? <Button small onClick={() => setPage(!page)}>{page ? 'Close page on the website' : 'Page on the website'}</Button> : null}
        {approved ? <Button small onClick={() => setRules(!rules)}>{rules ? 'Close rules' : 'Rules and registration deadline'}</Button> : null}
        {approved ? <Button small onClick={() => setPoster(!poster)}>{poster ? 'Close poster' : 'Poster'}</Button> : null}
        {approved ? <Button small onClick={() => setPermission(!permission)}>{permission ? 'Close filming permission' : 'Filming permission'}</Button> : null}
      </div>
      {approved ? <StatusControl t={t} /> : null}
      {asking ? <Confirm title={`${asking === 'promote' ? (approved ? 'Show again' : 'Approve') : asking === 'hide' ? 'Hide' : 'Reject'} "${t.name}"?`} body={TEXT[asking]} confirmLabel="Yes" busy={busy} onConfirm={() => { if (asking === 'promote' && !approved && t.source === 'submitted' && checks.length < CHECKLIST.length) return; void go(asking); }} onCancel={() => setAsking(null)}>
        {asking === 'promote' && !approved && t.source === 'submitted' ? (
          <fieldset className="mt-3"><legend className="font-semibold">Tick each one before approving</legend>
            {CHECKLIST.map((c, i) => <label key={c} className="flex min-h-tap items-start gap-2"><input type="checkbox" className="mt-1 h-5 w-5" checked={checks.includes(i)} onChange={(e) => setChecks((x) => (e.target.checked ? [...x, i] : x.filter((n) => n !== i)))} /><span>{c}</span></label>)}
          </fieldset>
        ) : null}
      </Confirm> : null}
      {gap ? <p role="note" className="mt-2 rounded-lg border border-ps-live border-l-4 bg-ps-live-tint p-3 text-small text-ps-ink">{gap}</p> : null}
      {editing ? <DetailsLoader t={t} onDone={() => setEditing(false)} /> : null}
      {!approved && (open === 'page' || open === 'rules') ? <p className="mt-3 text-small">Approve this tournament first. Its page and its rules can be written after that.</p> : null}
      {page ? <PageDetailsForm tournamentId={t.id} reason="Page details edited by owner" onDone={() => setPage(false)} /> : null}
      {rules ? <TournamentRulesForm tournamentId={t.id} onDone={() => setRules(false)} /> : null}
      {poster ? <TournamentPosterForm tournamentId={t.id} tournamentName={t.name} onDone={() => setPoster(false)} /> : null}
      {permission ? <FilmingPermissionPanel tournamentId={t.id} tournamentName={t.name} onDone={() => setPermission(false)} /> : null}
    </article>
  );
}

// A tournament's details (D-102). Region and visibility stay with Approve / Hide / Reject; the year, the address and the organizer's
// contact are not edited here.
function DetailsLoader({ t, onDone }: { t: TournamentCandidate; onDone: () => void }) {
  const { client } = useAdmin();
  const q = useAsync(() => client.getTournamentDetails({ id: t.id }), [t.id]);
  return (
    <div className="mt-3 border-t border-line pt-3">
      <LoadState loading={q.loading} error={q.error}>
        {q.data ? <DetailsForm t={t} initial={q.data} onDone={onDone} /> : null}
      </LoadState>
    </div>
  );
}

function DetailsForm({ t, initial, onDone }: { t: TournamentCandidate; initial: TournamentDetails; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [f, setF] = useState<TournamentEditInput>(() => ({ ...initial, categories: [...initial.categories] }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<string[] | null>(null);
  const [busy, run] = useBusy();
  const set = <K extends keyof TournamentEditInput>(k: K, v: TournamentEditInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const text = (k: 'name' | 'city' | 'district' | 'venue' | 'startDate' | 'endDate' | 'featuredUntil') => (f[k] ?? '') as string;
  const id = (k: string) => `t-${k}-${t.id}`;
  const err = (k: string) => (errors[k] ? <p role="alert" className="font-semibold text-ps-live">{errors[k]}</p> : null);

  // the confirm step names what will change, so a cleared date or an unticked box is never a surprise
  const review = () => {
    const v = validateTournamentEdit(f, todayIst(), initial);
    setErrors(v.ok ? {} : (v.errors as Record<string, string>));
    if (v.ok) setAsking(changedTournamentFields(initial, v.value).map((k) => TOURNAMENT_FIELD_LABELS[k]));
  };
  const save = async () => {
    const r = await run(() => client.updateTournamentDetails(actor, { ...f, id: t.id, reason: 'Tournament details edited by owner', expected: initial }));
    setAsking(null);
    if (!r) return;
    if (check(r)) {
      notify(r.data.fields.length > 0 ? 'Saved in the admin.' : 'Nothing to change.');
      bump();
      onDone();
    } else setErrors(r.code === 'STALE' && !r.errors?.['form'] ? { ...(r.errors ?? {}), form: STALE_TOURNAMENT_DETAILS } : (r.errors ?? {}));
  };

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); review(); }}>
      <p className="rounded-lg border border-ps-live border-l-4 bg-ps-live-tint p-3 text-small text-ps-ink">{TOURNAMENT_SWITCH_NOTE}</p>
      <Field label="Name" htmlFor={id('name')}>
        <TextInput id={id('name')} value={text('name')} onChange={(v) => set('name', v)} maxLength={TOURNAMENT_LIMITS.name + 20} />
      </Field>
      {err('name')}
      <Field label="Level" htmlFor={id('level')}>
        <select id={id('level')} className={inputCls} value={f.level ?? ''} onChange={(e) => set('level', e.target.value === '' ? null : e.target.value)}>
          <option value="">Not stated</option>
          {TOURNAMENT_LEVELS.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l]}</option>)}
        </select>
      </Field>
      {err('level')}
      <Field label="City" htmlFor={id('city')}>
        <TextInput id={id('city')} value={text('city')} onChange={(v) => set('city', v)} maxLength={TOURNAMENT_LIMITS.city + 20} />
      </Field>
      {err('city')}
      <Field label="District" htmlFor={id('district')}>
        <TextInput id={id('district')} value={text('district')} onChange={(v) => set('district', v)} maxLength={TOURNAMENT_LIMITS.district + 20} />
      </Field>
      {err('district')}
      <Field label="Venue" htmlFor={id('venue')}>
        <TextInput id={id('venue')} value={text('venue')} onChange={(v) => set('venue', v)} maxLength={TOURNAMENT_LIMITS.venue + 20} />
      </Field>
      {err('venue')}
      <Field label="First day" htmlFor={id('start')} hint="For example 2026-11-14.">
        <TextInput id={id('start')} value={text('startDate')} placeholder="YYYY-MM-DD" maxLength={20} onChange={(v) => set('startDate', v)} />
      </Field>
      {err('startDate')}
      <Field label="Last day" htmlFor={id('end')} hint="Leave empty for a one-day tournament.">
        <TextInput id={id('end')} value={text('endDate')} placeholder="YYYY-MM-DD" maxLength={20} onChange={(v) => set('endDate', v)} />
      </Field>
      {err('endDate')}
      <fieldset>
        <legend className="text-small font-semibold text-heading">Categories</legend>
        <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-2">
          {CATEGORIES.map((c) => (
            <label key={c} className="flex min-h-tap items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={f.categories.includes(c)} onChange={(e) => set('categories', e.target.checked ? [...f.categories, c] : f.categories.filter((x) => x !== c))} />
              {CATEGORY_LABELS[c] ?? c}
            </label>
          ))}
        </div>
      </fieldset>
      {err('categories')}
      <label className="flex min-h-tap items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.isFeatured} onChange={(e) => set('isFeatured', e.target.checked)} />Feature this tournament at the top of the list (free)</label>
      {f.isFeatured ? (
        <Field label="Featured until" htmlFor={id('until')} hint="The last day it is featured, for example 2026-11-30. Today or later.">
          <TextInput id={id('until')} value={text('featuredUntil')} placeholder="YYYY-MM-DD" maxLength={20} onChange={(v) => set('featuredUntil', v)} />
        </Field>
      ) : null}
      {err('featuredUntil')}
      <label className="flex min-h-tap items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={f.coveredByPowerSmash} onChange={(e) => set('coveredByPowerSmash', e.target.checked)} />Power Smash films this tournament</label>
      {coverageGap(f.coveredByPowerSmash, t.filmingPermission) ? <p className="text-small font-semibold text-ps-live">{coverageGap(f.coveredByPowerSmash, t.filmingPermission)}</p> : null}
      {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
      <div><Button type="submit" variant="primary">Review and save</Button></div>
      {asking ? (
        <Confirm
          title={`Save the details of "${t.name}"?`}
          body={asking.length > 0 ? `You are changing: ${asking.join(', ')}. The change is recorded with your name.` : 'Nothing has changed.'}
          confirmLabel="Save"
          busy={busy}
          onConfirm={() => void save()}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </form>
  );
}
