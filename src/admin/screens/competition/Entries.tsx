// An event's entries: add a player (or a pair) from the players list, confirm, seed, move to the waiting list, reject or withdraw.
// The owner sees every name here, protected players included; the badge says who is shown as "Protected player" on the site.
// An organizer (D-117/D-122, 0024) finds players with their own search (id and name only; a protected player only by the full name or
// once entered in this tournament) and may add a NEW provisional player of unknown age when no found name is exactly the typed one; they
// never edit an existing player. The "On the site" badge shows on the entry card once the player is entered.
import { useEffect, useState } from 'react';
import { features } from '../../../content/legal/status';
import type { AgeStatus } from '../../../lib/archive/types';
import type { CompetitionEntryDto, CompetitionEventDetail, EntryPaymentStatus } from '../../../lib/admin/competition/types';
import { normalizeName } from '../../../lib/parser/normalize';
import { newPlayerNameProblem, ORGANIZER_PLAYER_LIMITS } from '../../../lib/admin/competition/validate';
import { okResult } from '../../../lib/admin/types';
import { AgeBadge, Badge, Button, Confirm, Empty, Field, cardCls, inputCls, useAdmin, useAsync } from '../../ui';
import { COMP_LIMITS, ENTRY_STATUS_LABEL, feeSummary, ownerEntryName, parseInRange, PAYMENT_LABEL, paymentOf, playersNeeded, publicEntryName, reasonProblem, websiteFeeNote } from './logic';
import { ErrorText, H2, Input, Note, ReasonField, useAction, useCompetitionCaps, byRole } from './shared';
import type { FilePart } from './entry-file';
import { BULK_MAX_LINES, matchName, parseBulkEntries, planBulkEntries, type LinePlan, type NameMatch } from './bulk-entries';

const OPEN = new Set(['pending', 'confirmed', 'waitlisted']);
const SEED_ERROR = `A seed is a whole number from ${COMP_LIMITS.seed.min} to ${COMP_LIMITS.seed.max}, or empty for no seed.`;

export function EntriesTab({ detail }: { detail: CompetitionEventDetail }) {
  const { client, actor } = useAdmin();
  const eventId = detail.event.id;
  // the fee lives with the registrations, which only the owner can read; when it is not known the marks show as they are
  const feeQ = useAsync<{ paise: number | null } | null>(async () => {
    if (actor.role !== 'owner') return okResult(null);
    const r = await client.registrationEvents();
    const row = r.ok ? r.data.find((x) => x.id === eventId) : undefined;
    return okResult(row ? { paise: row.entryFeePaise } : null);
  }, [eventId, actor.role]);
  return <EntriesView detail={detail} fee={feeQ.data ? feeQ.data.paise : undefined} />;
}

/** The tab itself (exported so tests render it with a fee). `fee`: paise, null = none set, undefined = not known. */
export function EntriesView({ detail, fee }: { detail: CompetitionEventDetail; fee?: number | null | undefined }) {
  const { actor } = useAdmin();
  const caps = useCompetitionCaps();
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const live = detail.entries.filter((e) => OPEN.has(e.status));
  const gone = detail.entries.filter((e) => !OPEN.has(e.status));
  const confirmed = live.filter((e) => e.status === 'confirmed').length;
  const { noFee, words: feeWords } = feeSummary(live, fee);
  const shown = caps.entryPayment && unpaidOnly && !noFee ? live.filter((e) => paymentOf(e) === 'pending') : live;
  const published = detail.draw !== null && detail.draw.status !== 'draft';
  return (
    <div className="flex flex-col gap-4">
      <p className="ps-num text-fg-muted">
        {confirmed} confirmed, {live.length - confirmed} waiting. Only confirmed entries go into the draw.
        {detail.draw?.status === 'draft' ? ' A draft draw is removed when you confirm, reject or withdraw an entry or change a seed: make it again afterwards.' : ''}
      </p>
      {published ? (
        <>
          <Note tone="warn">The draw is published. A new entry does not join it by itself: add a reserve below, then use &quot;Replace a player who dropped out&quot; in the Draw tab. A withdrawn player who is not replaced stays in the draw and their next match is recorded as a walkover.</Note>
          <AddEntry detail={detail} reserveOnly />
        </>
      ) : <><BulkEntries detail={detail} /><AddEntry detail={detail} /></>}
      <section aria-labelledby="entries-h" className="flex flex-col gap-3">
        <H2 id="entries-h">Entries ({live.length})</H2>
        {caps.entryPayment && live.length > 0 ? (
          <>
            <p className="ps-num text-small text-fg-muted" data-unpaid-count>{feeWords}{!noFee && features.registrations ? ` ${websiteFeeNote(actor.role === 'owner')}` : ''}</p>
            {noFee ? null : <label className="ps-admin-row flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2 font-medium">
              <input type="checkbox" className="h-5 w-5" checked={unpaidOnly} onChange={(e) => setUnpaidOnly(e.target.checked)} />
              Show only entries not paid
            </label>}
          </>
        ) : null}
        {live.length === 0 ? <Empty>No entries yet.</Empty> : shown.length === 0 ? <Empty>No entry is waiting for payment.</Empty> : shown.map((e) => <EntryCard key={e.id} e={e} detail={detail} noFee={noFee} />)}
      </section>
      {gone.length > 0 ? (
        <details className="ps-admin-row px-3 py-1">
          <summary className="min-h-tap cursor-pointer py-2 font-semibold">Withdrawn and rejected ({gone.length})</summary>
          <ul className="mb-2 mt-1 flex flex-col gap-1 text-small text-fg-muted">
            {gone.map((e) => <li key={e.id}>{ownerEntryName(e)} · {ENTRY_STATUS_LABEL[e.status]}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

function EntryCard({ e, detail, noFee }: { e: CompetitionEntryDto; detail: CompetitionEventDetail; /** Nobody has to pay: "Not paid" is not shown. */ noFee: boolean }) {
  const { client, actor, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const act = useAction();
  const payment = paymentOf(e);
  const [seed, setSeed] = useState(e.seed === null ? '' : String(e.seed));
  // Follow the saved seed after a reload (the card is keyed by entry id, so it is not made again when only the seed changes).
  useEffect(() => setSeed(e.seed === null ? '' : String(e.seed)), [e.seed]);
  const [asking, setAsking] = useState<'reject' | 'withdraw' | null>(null);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const name = ownerEntryName(e);
  const seedId = `seed-${e.id}`;
  const after = (draftDrawCleared: boolean, text: string) => {
    notify(draftDrawCleared ? `${text} The draft draw was removed because the entries changed: make the draw again.` : text);
    bump();
  };
  const setStatus = async (status: 'pending' | 'confirmed' | 'waitlisted' | 'rejected', seedValue: number | null, text: string) => {
    const r = await act.run(() => client.competitionSetEntry(actor, { entryId: e.id, status, seed: status === 'rejected' ? null : seedValue, reason: `Entry set to ${status} ${byRole(actor.role)}` }));
    setAsking(null);
    if (r) after(r.draftDrawCleared, text);
  };
  const setPayment = async (status: EntryPaymentStatus) => {
    const words = PAYMENT_LABEL[status].toLowerCase();
    const r = await act.run(() => client.competitionSetEntryPayment(actor, { entryId: e.id, status, reason: `Entry fee set to ${words} ${byRole(actor.role)}` }));
    if (!r) return;
    notify(`${name}: ${words}.`);
    bump();
  };
  const saveSeed = async () => {
    const n = parseInRange(seed, COMP_LIMITS.seed);
    if (n !== null && Number.isNaN(n)) return act.fail('Check the seed.', { seed: SEED_ERROR });
    await setStatus(e.status as 'pending' | 'confirmed' | 'waitlisted', n, n === null ? 'Seed removed.' : `Seed ${n} saved.`);
  };
  const withdraw = async () => {
    const p = reasonProblem(reason);
    setReasonError(p);
    if (p) return;
    const r = await act.run(() => client.competitionWithdrawEntry(actor, { entryId: e.id, reason: reason.trim() }));
    setAsking(null);
    if (!r) return;
    notify(r.inPublishedDraw ? 'Withdrawn. They stay in the published draw: record a walkover for their next match.' : 'Withdrawn.');
    bump();
  };
  return (
    <article aria-label={`Entry ${name}`} className={cardCls}>
      <ul className="flex flex-col gap-1.5">
        {e.players.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="break-words text-body font-bold text-heading">{p.displayName}</span>
            <AgeBadge status={p.ageStatus} />
          </li>
        ))}
      </ul>
      <p className="mt-3 flex flex-wrap gap-1.5">
        <Badge tone={e.status === 'confirmed' ? 'good' : 'neutral'}>{ENTRY_STATUS_LABEL[e.status]}</Badge>
        {e.seed !== null ? <Badge>{`Seed ${e.seed}`}</Badge> : null}
        {caps.entryPayment && !(noFee && payment === 'pending') ? <Badge tone={payment === 'paid' ? 'good' : 'neutral'}>{PAYMENT_LABEL[payment]}</Badge> : null}
        {e.isProtected ? <Badge tone="warn">On the site: Protected player</Badge> : null}
      </p>
      {e.isProtected ? <p className="mt-1 text-small text-fg-muted">The website will show &quot;{publicEntryName(e)}&quot; for this entry{detail.event.isJunior ? ' (junior event)' : ''}.</p> : null}
      <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
        <div className="w-28">
          <Field label="Seed" htmlFor={seedId}>
            <Input id={seedId} value={seed} inputMode="numeric" maxLength={3} onChange={setSeed} error={act.fields['seed']} />
          </Field>
        </div>
        <Button small onClick={() => void saveSeed()} busy={act.busy} className="min-h-[3rem]">Save seed</Button>
      </div>
      <p className="ps-num mt-1 text-small text-fg-muted">{`${COMP_LIMITS.seed.min} to ${COMP_LIMITS.seed.max}`}</p>
      <ErrorText id={`${seedId}-error`} text={act.fields['seed']} />
      <div className="mt-3 flex flex-wrap gap-2">
        {e.status !== 'confirmed' ? <Button small variant="primary" onClick={() => void setStatus('confirmed', e.seed, 'Entry confirmed.')} busy={act.busy}>Confirm entry</Button> : null}
        {e.status !== 'waitlisted' ? <Button small onClick={() => void setStatus('waitlisted', e.seed, 'Moved to the waiting list.')} busy={act.busy}>Move to waiting list</Button> : null}
        {e.status === 'pending' ? <Button small onClick={() => setAsking('reject')}>Reject</Button> : null}
        <Button small onClick={() => { setReason(''); setReasonError(null); setAsking('withdraw'); }}>Withdraw</Button>
      </div>
      {caps.entryPayment ? (
        <div role="group" aria-label={`Entry fee of ${name}`} className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="text-small font-semibold text-heading">Entry fee</span>
          {payment !== 'paid' ? <Button small onClick={() => void setPayment('paid')} busy={act.busy}>Mark as paid</Button> : null}
          {payment !== 'waived' ? <Button small onClick={() => void setPayment('waived')} busy={act.busy}>Waive the fee</Button> : null}
          {payment !== 'pending' ? <Button small onClick={() => void setPayment('pending')} busy={act.busy}>Mark as not paid</Button> : null}
        </div>
      ) : null}
      <ErrorText text={act.error} />
      {asking === 'reject' ? (
        <Confirm title={`Reject ${name}?`} body="The entry is taken off this event. It can be added again later." confirmLabel="Reject" danger busy={act.busy} onConfirm={() => void setStatus('rejected', null, 'Entry rejected.')} onCancel={() => setAsking(null)} />
      ) : null}
      {asking === 'withdraw' ? (
        <Confirm
          title={`Withdraw ${name}?`}
          body={detail.draw && detail.draw.status !== 'draft' ? 'The draw is published, so they stay in it: their next match becomes a walkover for the other side.' : 'They leave this event and free a place.'}
          confirmLabel="Withdraw"
          danger
          busy={act.busy}
          onConfirm={() => void withdraw()}
          onCancel={() => setAsking(null)}
        >
          <div className="mt-3">
            <ReasonField id={`withdraw-reason-${e.id}`} value={reason} onChange={setReason} error={reasonError} label="Why are they withdrawing?" />
          </div>
        </Confirm>
      ) : null}
    </article>
  );
}

/** A player the Add an entry form can choose: from the owner's Players search (with the age status) or the organizer's search (0024). */
export interface EntryChoice {
  id: string;
  displayName: string;
  /** The owner's search only. */
  ageStatus?: AgeStatus;
  /** Known only for a player the organizer just added (always false: a new player starts protected). The organizer search sends no
   * naming flag (D-012); the entry card shows it once the player is entered. */
  named?: boolean;
}

/** What the website will show for a chosen player: the owner sees the age status; for an organizer only a new player's is known. */
export function ChoiceBadge({ p }: { p: EntryChoice }) {
  if (p.ageStatus) return <AgeBadge status={p.ageStatus} />;
  if (p.named === undefined) return null;
  return <Badge tone={p.named ? 'good' : 'warn'}>{p.named ? 'On the site: named' : 'On the site: Protected player'}</Badge>;
}

/** The found players with a Choose button each (split out so it renders without effects). */
export function FoundPlayers({ items, taken, onChoose }: { items: readonly EntryChoice[]; taken: (id: string) => boolean; onChoose: (p: EntryChoice) => void }) {
  return (
    <ul aria-label="Players found" className="ps-admin-list">
      {items.map((p) => {
        const isTaken = taken(p.id);
        return (
          <li key={p.id}>
            <span className="flex min-w-0 flex-col items-start gap-1">
              <span className="break-words font-semibold text-heading">{p.displayName}</span>
              <ChoiceBadge p={p} />
            </span>
            {isTaken ? (
              <Badge>Already entered</Badge>
            ) : (
              <Button small onClick={() => onChoose(p)} className="shrink-0">
                Choose<span className="sr-only">{` ${p.displayName}`}</span>
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** How many players one search page shows. */
export const SEARCH_PAGE = 8;

/** One search answer, tied to the query and page it answered (a slower old answer is never read as the new one). */
export interface SearchAnswer {
  query: string;
  offset: number;
  items: EntryChoice[];
  hasMore: boolean;
}

/**
 * Offer "add as a new player" when no found player has exactly the typed name (matching copies compared), so "Ravi" can be added while
 * "Ravi Shankar" exists. The server still refuses an exact duplicate.
 */
export function offerNewPlayer(typed: string, items: readonly EntryChoice[]): boolean {
  const t = normalizeName(typed);
  if (t === null || t.length < ORGANIZER_PLAYER_LIMITS.queryMin) return false;
  return !items.some((p) => normalizeName(p.displayName) === t);
}

/** The text when more players match than one page shows. */
export const MORE_PLAYERS_NOTE = 'More players match. Type more of the name to narrow the list, or show the next ones.';

/**
 * What the search found for the typed text (split out so it renders without effects in tests). Shows nothing about "no match" while a
 * search is still running or when the answer is for an older query.
 */
export function SearchOutcome(props: {
  typed: string;
  answer: SearchAnswer | null;
  loading: boolean;
  canCreate: boolean;
  tournamentId: string;
  taken: (id: string) => boolean;
  onChoose: (p: EntryChoice) => void;
  onAdded: (p: EntryChoice) => void;
  onPage: (offset: number) => void;
}) {
  const { answer, typed } = props;
  const current = answer !== null && !props.loading && answer.query === typed;
  if (!current) return props.loading && typed !== '' ? <p className="text-small text-fg-muted" role="status">Searching...</p> : null;
  const items = answer.items;
  return (
    <>
      <FoundPlayers items={items} taken={props.taken} onChoose={props.onChoose} />
      {answer.hasMore || answer.offset > 0 ? (
        <div className="flex flex-col gap-2">
          {answer.hasMore ? <p className="text-small text-fg-muted">{MORE_PLAYERS_NOTE}</p> : null}
          <div className="flex flex-wrap gap-2">
            {answer.offset > 0 ? <Button small onClick={() => props.onPage(Math.max(0, answer.offset - SEARCH_PAGE))}>Previous players</Button> : null}
            {answer.hasMore ? <Button small onClick={() => props.onPage(answer.offset + SEARCH_PAGE)}>More players</Button> : null}
          </div>
        </div>
      ) : null}
      {props.canCreate ? (
        offerNewPlayer(typed, items) ? <NewPlayer tournamentId={props.tournamentId} typed={typed} onAdded={props.onAdded} /> : null
      ) : items.length === 0 && answer.offset === 0 ? (
        <p className="text-fg-muted">No player has that name. Players come from your videos and the Players screen.</p>
      ) : null}
    </>
  );
}

const NO_SEARCH = Promise.resolve(okResult(null));

// D-155: after the draw is published, an entry is added as a reserve (waiting list, no seed) for "Replace a player who dropped out"
function AddEntry({ detail, reserveOnly = false }: { detail: CompetitionEventDetail; reserveOnly?: boolean }) {
  const { client, actor, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const need = playersNeeded(detail.event.category);
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<EntryChoice[]>([]);
  const [seed, setSeed] = useState('');
  const [status, setStatus] = useState<'confirmed' | 'pending' | 'waitlisted'>(reserveOnly ? 'waitlisted' : 'confirmed');
  const act = useAction();
  const q = query.trim();
  // the owner keeps the full Players search; an organizer gets the scoped one of 0024 (id, name and named-or-protected only), and it
  // asks only once 3 letters are typed (the server refuses fewer)
  const scoped = caps.playerSearch === 'tournament';
  const tooShort = scoped && q.length < ORGANIZER_PLAYER_LIMITS.queryMin;
  // a new text starts again at the first page
  useEffect(() => setOffset(0), [q]);
  const search = useAsync<SearchAnswer | null>(async () => {
    if (caps.playerSearch === 'owner') {
      const r = await client.searchPlayers({ query: q, limit: SEARCH_PAGE, offset });
      return r.ok ? okResult({ query: q, offset, items: r.data.items, hasMore: r.data.total > offset + r.data.items.length }) : r;
    }
    if (scoped && !tooShort) {
      const r = await client.competitionSearchPlayers(actor, { tournamentId: detail.tournament.id, q, limit: SEARCH_PAGE, offset });
      return r.ok ? okResult({ query: q, offset, items: r.data.items, hasMore: r.data.hasMore }) : r;
    }
    return NO_SEARCH;
  }, [q, offset, caps.playerSearch]);
  const entered = new Set(detail.entries.filter((e) => OPEN.has(e.status)).flatMap((e) => e.players.map((p) => p.id)));
  const full = picked.length >= need;

  const add = async () => {
    if (picked.length !== need) return act.fail(need === 1 ? 'Choose one player.' : 'Choose two players for the pair.', { players: need === 1 ? 'Choose one player.' : 'Choose two players.' });
    const n = parseInRange(seed, COMP_LIMITS.seed);
    if (n !== null && Number.isNaN(n)) return act.fail('Check the seed.', { seed: SEED_ERROR });
    const r = await act.run(() => client.competitionAddEntry(actor, { eventId: detail.event.id, players: picked.map((p) => p.id), seed: reserveOnly ? null : n, status: reserveOnly ? 'waitlisted' : status, reason: reserveOnly ? `Reserve added ${byRole(actor.role)}` : `Entry added ${byRole(actor.role)}` }));
    if (!r) return;
    notify(reserveOnly ? 'Reserve added. Put them in from the Draw tab: "Replace a player who dropped out".' : 'Entry added.');
    setPicked([]);
    setSeed('');
    setQuery('');
    bump();
  };

  return (
    <form aria-label={reserveOnly ? 'Add a reserve' : 'Add an entry'} className={`${cardCls} flex flex-col gap-3`} onSubmit={(ev) => { ev.preventDefault(); void add(); }}>
      <H2>{reserveOnly ? 'Add a reserve' : 'Add an entry'}</H2>
      {reserveOnly ? <p className="text-small text-fg-muted">A reserve goes on the waiting list. For a new doubles partner, withdraw the old pair first, then add the new pair here.</p> : null}
      <p className="text-small text-fg-muted">
        {need === 1 ? 'Singles: choose one player.' : 'Doubles: choose two players.'}{' '}
        {caps.playerSearch === 'owner'
          ? "The club used to keep players apart in the draw is the academy on the player's profile (Players screen)."
          : "The club used to keep players apart in the draw is the academy the owner keeps on each player's profile."}
      </p>
      {picked.length > 0 ? (
        <ul aria-label="Chosen players" className="ps-admin-list">
          {picked.map((p) => (
            <li key={p.id}>
              <span className="flex min-w-0 flex-col items-start gap-1">
                <span className="break-words font-bold text-heading">{p.displayName}</span>
                <ChoiceBadge p={p} />
              </span>
              <Button small onClick={() => setPicked((x) => x.filter((y) => y.id !== p.id))} className="shrink-0">
                Remove<span className="sr-only">{` ${p.displayName}`}</span>
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {!full ? (
        <>
          <Field label="Find a player" htmlFor="entry-find" hint={scoped ? `Type at least ${ORGANIZER_PLAYER_LIMITS.queryMin} letters of the name.` : 'Type part of the name.'}>
            <Input id="entry-find" value={query} onChange={setQuery} maxLength={80} error={act.fields['players']} />
          </Field>
          {scoped && !tooShort ? <p className="text-small text-fg-muted">A player not yet in this tournament is found by part of the name only when the website already shows them; otherwise type the full name.</p> : null}
          <SearchOutcome
            typed={q}
            answer={search.data}
            loading={search.loading}
            canCreate={caps.createPlayer}
            tournamentId={detail.tournament.id}
            taken={(id) => entered.has(id) || picked.some((x) => x.id === id)}
            onChoose={(p) => setPicked((x) => [...x, p])}
            onAdded={(p) => { setPicked((x) => [...x, p]); setQuery(''); }}
            onPage={setOffset}
          />
        </>
      ) : null}
      <ErrorText id="entry-find-error" text={act.fields['players']} />
      {reserveOnly ? null : <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Seed (optional)" htmlFor="entry-seed" hint={`1 for the top seed, up to ${COMP_LIMITS.seed.max}. Leave empty for no seed.`}>
          <Input id="entry-seed" value={seed} inputMode="numeric" maxLength={3} onChange={setSeed} error={act.fields['seed']} />
        </Field>
        <Field label="Status" htmlFor="entry-status">
          <select id="entry-status" className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="confirmed">{ENTRY_STATUS_LABEL.confirmed}</option>
            <option value="pending">{ENTRY_STATUS_LABEL.pending}</option>
            <option value="waitlisted">{ENTRY_STATUS_LABEL.waitlisted}</option>
          </select>
        </Field>
      </div>}
      <ErrorText id="entry-seed-error" text={act.fields['seed']} />
      <ErrorText text={act.error} />
      <div><Button type="submit" variant="primary" busy={act.busy}>{reserveOnly ? 'Add the reserve' : 'Add the entry'}</Button></div>
    </form>
  );
}

/** The new-player sentence, shared by the form and the tests. */
export const NEW_PLAYER_NOTE = 'Not in the list? You can add them as a new player: they start with an unknown age and are shown on the website as "Protected player" until the owner confirms they are an adult. You cannot change an existing player.';

/**
 * An organizer adds a NEW player when the search finds nobody (0024): provisional, hidden, unknown age. Never an edit of an existing
 * player, never an age. Exported so it renders without effects in tests.
 */
export function NewPlayer({ tournamentId, typed, onAdded }: { tournamentId: string; typed: string; onAdded: (p: EntryChoice) => void }) {
  const { client, actor, notify } = useAdmin();
  const act = useAction();
  const [name, setName] = useState(typed);
  useEffect(() => setName(typed), [typed]);
  const [asking, setAsking] = useState(false);
  const ask = () => {
    const problem = newPlayerNameProblem(name);
    if (problem) return act.fail(problem, { name: problem });
    act.clear();
    setAsking(true);
  };
  const create = async () => {
    const r = await act.run(() => client.competitionCreatePlayer(actor, { tournamentId, name: name.trim(), reason: `New player added for an entry ${byRole(actor.role)}` }));
    setAsking(false);
    if (!r) return;
    notify(`${r.displayName} added as a new player.`);
    onAdded({ id: r.id, displayName: r.displayName, named: false });
  };
  return (
    <div className="ps-admin-row flex flex-col gap-2 p-3">
      <p className="text-small text-fg-muted">{NEW_PLAYER_NOTE}</p>
      <Field label="New player's full name" htmlFor="new-player-name">
        <Input id="new-player-name" value={name} maxLength={ORGANIZER_PLAYER_LIMITS.nameMax} onChange={setName} error={act.fields['name']} />
      </Field>
      <ErrorText id="new-player-name-error" text={act.fields['name']} />
      <ErrorText text={act.error && !act.fields['name'] ? act.error : null} />
      <div><Button small onClick={ask} busy={act.busy}>Add as a new player</Button></div>
      {asking ? (
        <Confirm
          title={`Add ${name.trim()} as a new player?`}
          body="Check the spelling first: a new player cannot be renamed or removed by you. They start with an unknown age and stay hidden from the website until the owner checks them."
          confirmLabel="Add the player"
          busy={act.busy}
          onConfirm={() => void create()}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------- D-144, D-168: many entries at once, from a file or pasted

type EntryFile = typeof import('./entry-file');

/** The words of the file box, shared with the tests. */
export const ENTRY_FILE_ACCEPT = '.xlsx,.docx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,text/plain';
const PICK_EVENT = 'This list has more than one event. Choose the one that belongs here.';

/** A file that was read: its sheets or tables, and the part and event chosen. */
interface PickedFile { reader: EntryFile; fileName: string; parts: FilePart[]; part: number; event: string | null }

type BulkOutcome = { line: number; label: string; ok: boolean; text: string };

/** Exported so tests render it. */
export function BulkEntries({ detail }: { detail: CompetitionEventDetail }) {
  const { client, actor, notify, bump } = useAdmin();
  const caps = useCompetitionCaps();
  const need = playersNeeded(detail.event.category) as 1 | 2;
  const [text, setText] = useState('');
  const [from, setFrom] = useState<(PickedFile & { events: string[]; unused: string[] }) | null>(null);
  /** The list box is open: after a file was read, or by hand. */
  const [typing, setTyping] = useState(false);
  const [status, setStatus] = useState<'confirmed' | 'pending'>('confirmed');
  const [plan, setPlan] = useState<LinePlan[] | null>(null);
  const [done, setDone] = useState<BulkOutcome[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (caps.playerSearch === null) return null;
  const entered = new Set(detail.entries.filter((e) => OPEN.has(e.status)).flatMap((e) => e.players.map((p) => p.id)));

  const lookUp = async (name: string): Promise<NameMatch | null> => {
    if (caps.playerSearch === 'owner') {
      const r = await client.searchPlayers({ query: name, limit: SEARCH_PAGE, offset: 0 });
      return r.ok ? matchName(name, r.data.items) : null;
    }
    const r = await client.competitionSearchPlayers(actor, { tournamentId: detail.tournament.id, q: name, limit: SEARCH_PAGE, offset: 0 });
    return r.ok ? matchName(name, r.data.items) : null;
  };

  const check = async () => {
    setDone(null);
    setError(null);
    const parsed = parseBulkEntries(text, need);
    if (parsed.lines.length === 0) return setError('Paste at least one line, or pick a file.');
    setBusy(true);
    const matches = new Map<string, NameMatch>();
    let failed = 0;
    for (const l of parsed.lines) {
      if (l.problem) continue;
      for (const n of l.names) {
        const key = normalizeName(n) ?? n;
        if (matches.has(key)) continue;
        const m = await lookUp(n);
        if (m) matches.set(key, m);
        else { failed += 1; matches.set(key, { kind: 'several', count: 0 }); }
      }
    }
    setBusy(false);
    setPlan(planBulkEntries(parsed.lines, matches, entered, new Set(detail.entries.filter((e) => OPEN.has(e.status) && e.seed !== null).map((e) => e.seed!))));
    if (failed > 0) setError('Some names could not be looked up. Those lines are left out; try again.');
    else if (parsed.tooMany) setError(`Only the first ${BULK_MAX_LINES} lines are used. Add the rest afterwards.`);
  };

  const addAll = async () => {
    if (!plan) return;
    setBusy(true);
    const made = new Map<string, string>();
    const out: BulkOutcome[] = [];
    for (const p of plan) {
      if (p.action === 'skip') { out.push({ line: p.line, label: p.label, ok: false, text: p.why }); continue; }
      const ids: string[] = [];
      let problem: string | null = null;
      for (const m of p.players) {
        if (m.kind === 'existing') { ids.push(m.id); continue; }
        if (m.kind !== 'new') { problem = 'Pick this player by hand.'; break; }
        const key = normalizeName(m.name) ?? m.name;
        const known = made.get(key);
        if (known) { ids.push(known); continue; }
        const r = await client.competitionCreatePlayer(actor, { tournamentId: detail.tournament.id, name: m.name, reason: `New player added from a list ${byRole(actor.role)}` });
        if (!r.ok) { problem = r.errors?.['name'] ?? r.errors?.['form'] ?? `Could not add ${m.name} as a new player.`; break; }
        made.set(key, r.data.id);
        ids.push(r.data.id);
      }
      if (problem) { out.push({ line: p.line, label: p.label, ok: false, text: problem }); continue; }
      const r = await client.competitionAddEntry(actor, { eventId: detail.event.id, players: ids, seed: p.seed, status, reason: `Entry added from a list ${byRole(actor.role)}` });
      out.push({ line: p.line, label: p.label, ok: r.ok, text: r.ok ? 'Added.' : r.errors?.['form'] ?? r.errors?.['players'] ?? r.errors?.['seed'] ?? 'Not added. Try this one by hand.' });
    }
    setBusy(false);
    setDone(out);
    setPlan(null);
    const added = out.filter((o) => o.ok).length;
    notify(`${added} ${added === 1 ? 'entry' : 'entries'} added.`);
    if (added === 0) return;
    // the lines that were not added stay in the box, ready to be corrected
    const raw = text.replace(/\r\n?/g, '\n').split('\n');
    setText(out.filter((o) => !o.ok).map((o) => raw[o.line - 1] ?? '').join('\n'));
    setFrom(null);
    bump();
  };

  // the reader is loaded only when a file is picked; the file is read here in the browser and never sent anywhere
  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setFrom(null);
    setText('');
    setPlan(null);
    setDone(null);
    setError(null);
    setBusy(true);
    let reader: EntryFile | null = null;
    try {
      reader = await import('./entry-file');
      if (file.size > reader.ENTRY_FILE_MAX_BYTES) return setError('That file is too big. Use a file with only the player list.');
      const parts = await reader.readEntryFile(new Uint8Array(await file.arrayBuffer()));
      showList({ reader, fileName: file.name, parts, part: 0, event: null });
    } catch (e) {
      // the reader's own messages are sentences for the owner; anything else (no network, a file moved away) gets a plain one
      setError(reader && e instanceof reader.EntryFileError ? e.message : 'This file could not be opened. Try again, or paste the list.');
    } finally {
      setBusy(false);
    }
  };

  /** The chosen sheet and event of the file, written into the list box where it can be corrected. */
  const showList = (f: PickedFile) => {
    const table = f.reader.readTable(f.parts[f.part]!.rows);
    const wait = table.events.length > 1 && f.event === null;
    setFrom({ ...f, events: table.events, unused: table.unused });
    setText(wait ? '' : f.reader.tableToList(table, need, table.events.length > 1 ? f.event : null));
    setPlan(null);
    setDone(null);
    setError(null);
    setTyping(true);
  };

  const adds = plan?.filter((p) => p.action === 'add').length ?? 0;
  const waiting = from !== null && from.events.length > 1 && from.event === null;
  return (
    <section aria-labelledby="bulk-h" className={`${cardCls} flex flex-col gap-3`} data-bulk-entries>
      <H2 id="bulk-h">Add a list of players</H2>
      <p className="text-small text-fg-muted">
        Pick the Excel or Word file the organizer sent. {need === 1 ? 'It needs a column "Name"; a column "Seed" is used too.' : 'It needs the columns "Player 1" and "Player 2" (or "Name" and "Partner"); a column "Seed" is used too.'} You see the list and check it before anything is added.
      </p>
      <Field label="Excel, Word or CSV file" htmlFor="bulk-file">
        <input id="bulk-file" type="file" accept={ENTRY_FILE_ACCEPT} disabled={busy} className="block w-full text-small text-fg-muted file:mr-3 file:min-h-tap file:cursor-pointer file:rounded-full file:border file:border-solid file:border-line-strong file:bg-transparent file:px-4 file:font-semibold file:text-heading" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickFile(f); }} />
      </Field>
      {from ? <p className="break-words text-small font-semibold" role="status">{`Read from ${from.fileName}.`}{from.unused.length > 0 ? <span className="block font-normal text-fg-muted">{`Not used: ${from.unused.join(', ')}.${actor.role === 'owner' ? ' A club and a district can be added on the Players screen once a player is confirmed as an adult.' : ''}`}</span> : null}</p> : null}
      {from && from.parts.length > 1 ? (
        <Field label="Which part of the file?" htmlFor="bulk-part">
          <select id="bulk-part" className={inputCls} value={from.part} disabled={busy} onChange={(e) => showList({ ...from, part: Number(e.target.value), event: null })}>
            {from.parts.map((p, i) => <option key={i} value={i}>{`${p.name} (${p.rows.length} ${p.rows.length === 1 ? 'row' : 'rows'})`}</option>)}
          </select>
        </Field>
      ) : null}
      {from && from.events.length > 1 ? (
        <Field label="Which event in the list?" htmlFor="bulk-event" hint={waiting ? PICK_EVENT : undefined}>
          <select id="bulk-event" className={inputCls} value={from.event === null ? '' : from.events.indexOf(from.event)} disabled={busy} onChange={(e) => showList({ ...from, event: e.target.value === '' ? null : from.events[Number(e.target.value)] ?? null })}>
            <option value="">Choose the event</option>
            {from.events.map((x, i) => <option key={i} value={i}>{x === '' ? 'Rows with no event written' : x}</option>)}
          </select>
        </Field>
      ) : null}
      {typing ? null : <div><Button small onClick={() => setTyping(true)}>Paste or type a list instead</Button></div>}
      <ErrorText text={error} />
      {typing && !waiting ? (
        <>
          <Field label="The list" htmlFor="bulk-list" hint={`One entry per line. ${need === 1 ? 'Singles: the player name, for example "Asha Kumar".' : 'Doubles: both names with a comma between, for example "Asha Kumar, Bala Murugan".'} A seed number may go at the end, after a comma. You can correct the list here.`}>
            <textarea id="bulk-list" className={`${inputCls} min-h-[8rem] font-mono`} value={text} disabled={busy} onChange={(e) => { setText(e.target.value); setPlan(null); }} />
          </Field>
          <Field label="Add them as" htmlFor="bulk-status">
            <select id="bulk-status" className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              <option value="confirmed">{ENTRY_STATUS_LABEL.confirmed}</option>
              <option value="pending">{ENTRY_STATUS_LABEL.pending}</option>
            </select>
          </Field>
          <p className="text-small text-fg-muted">A name that matches a player exactly uses that player; any other name is added as a new player, shown on the website as &quot;Protected player&quot; until confirmed as an adult.</p>
          <div><Button variant={plan ? 'quiet' : 'primary'} onClick={() => void check()} busy={busy && plan === null}>Check the list</Button></div>
        </>
      ) : null}
      {plan ? (
        <>
          <ul aria-label="What will happen" className="ps-admin-list">
            {plan.map((p) => (
              <li key={p.line} className="!items-start">
                <span className="min-w-0 break-words"><span className="ps-num text-small text-fg-muted">{p.line}. </span>{p.label}</span>
                {p.action === 'add' ? (
                  <Badge tone="good">{p.players.some((m) => m.kind === 'new') ? 'Add (new player)' : 'Add'}{p.seed ? ` · seed ${p.seed}` : ''}</Badge>
                ) : (
                  <Badge tone="warn">{`Left out: ${p.why}`}</Badge>
                )}
              </li>
            ))}
          </ul>
          <div><Button variant="primary" disabled={adds === 0} busy={busy} onClick={() => void addAll()}>{`Add ${adds} ${adds === 1 ? 'entry' : 'entries'}`}</Button></div>
        </>
      ) : null}
      {done ? (
        <ul aria-label="What happened" className="ps-admin-list" role="status">
          {done.map((o) => (
            <li key={o.line} className="!items-start">
              <span className="min-w-0 break-words"><span className="ps-num text-small text-fg-muted">{o.line}. </span>{o.label}</span>
              <Badge tone={o.ok ? 'good' : 'warn'}>{o.text}</Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
