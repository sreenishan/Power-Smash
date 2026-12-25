import { useState } from 'react';
import type { DuplicatePairDto, PlayerSummary } from '../../lib/admin/types';
import { PROFILE_ADULT_ONLY, PROFILE_LIMITS, validatePlayerProfile, type PlayerProfileFields } from '../../lib/admin/player-profile';
import { formatShortInstantIst } from '../../lib/dates';
import { ADULT_NOT_SHOWN, AGE_EXPLAIN, AGE_LABEL } from '../messages';
import { AgeBadge, Badge, Button, Confirm, Empty, Field, LoadState, TextInput, cardCls, inputCls, useAdmin, useAsync, useBusy } from '../ui';

type Tab = 'search' | 'duplicates' | 'requests';
const TAB_LABEL: Record<Tab, string> = { search: 'Find players', duplicates: 'Possible duplicates', requests: 'Player requests' };

export function Players() {
  const [tab, setTab] = useState<Tab>('search');
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Player tools" className="ps-admin-seg">
        {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
          >
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>
      {tab === 'search' ? <Search /> : tab === 'duplicates' ? <Duplicates /> : <Requests />}
    </div>
  );
}

// ----------------------------------------------------------------------------- search, rename, split, bulk confirm

function Search() {
  const { client, actor, notify, check, bump } = useAdmin();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [evidence, setEvidence] = useState('');
  const [busy, run] = useBusy();
  const list = useAsync(() => client.searchPlayers({ query, limit: 50, offset: 0 }), [query]);

  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const confirmAdults = async () => {
    const r = await run(() => client.confirmAdultBulk(actor, { playerIds: [...picked], evidence: evidence.trim(), reason: 'Confirmed adult by owner review' }));
    setAsking(false);
    if (r && check(r)) {
      const { confirmed, rejected } = r.data.result;
      notify(`${confirmed.length} confirmed as adult.${confirmed.length ? ' Their names show after the next website update.' : ''}${rejected.length ? ` ${rejected.length} skipped (already on the site, under 18 confirmed, merged, or taken down).` : ''}`, r.data.undo);
      setPicked(new Set());
      setEvidence('');
      bump();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <AddPlayer onAdded={setQuery} />
      <Field label="Search by name" htmlFor="player-search">
        <TextInput id="player-search" value={query} onChange={setQuery} placeholder="Type part of a name" />
      </Field>
      {picked.size > 0 ? (
        <div className={cardCls}>
          <p className="font-semibold">{picked.size} selected</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setAsking(true)}>Confirm as adult</Button>
            <Button onClick={() => setPicked(new Set())}>Clear</Button>
          </div>
          {asking ? (
            <Confirm title={`Confirm ${picked.size} players as adults?`} body="Their names then show on the website in published draws and results, after the next website update. With player pages switched on they also get a page of their own. Only do this when you know they are 18 or over. Players confirmed under 18 are never changed here." confirmLabel="Confirm as adult" busy={busy} onConfirm={() => { if (evidence.trim().length >= 3) void confirmAdults(); }} onCancel={() => setAsking(false)}>
              <div className="mt-3">
                <Field label="How do you know? (kept in the audit trail)" htmlFor="adult-evidence">
                  <TextInput id="adult-evidence" value={evidence} onChange={setEvidence} placeholder="For example: owner knows the player, age on entry list" />
                </Field>
              </div>
            </Confirm>
          ) : null}
        </div>
      ) : null}
      <LoadState loading={list.loading} error={list.error}>
        {list.data && list.data.items.length > 0 ? (
          <ul className="grid items-start gap-3 xl:grid-cols-2">
            {list.data.items.map((p) => (
              <PlayerRowCard key={p.id} p={p} picked={picked.has(p.id)} onToggle={() => toggle(p.id)} />
            ))}
          </ul>
        ) : (
          <Empty>No players found.</Empty>
        )}
      </LoadState>
      {asking && evidence.trim().length < 3 ? <p className="text-small text-fg-muted">Write how you know (at least 3 letters) before confirming.</p> : null}
    </div>
  );
}

// The owner adds a player by name (0028). A new player starts protected: unknown age, not on the site, "Protected player" in draws,
// until confirmed as an adult here. The database refuses a name that is already in the list.
function AddPlayer({ onAdded }: { onAdded: (name: string) => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const go = async () => {
    if (name.trim().length < 2) return setError("Type the player's full name.");
    const r = await run(() => client.createPlayer(actor, { name: name.trim(), reason: 'Player added by owner' }));
    if (!r) return;
    if (r.ok) {
      notify(`Added ${r.data.displayName}. They show as "Protected player" until you confirm they are an adult.`);
      setName('');
      setError(null);
      setOpen(false);
      onAdded(r.data.displayName);
      bump();
    } else if (r.errors?.['name'] || r.errors?.['form']) setError(r.errors['name'] ?? r.errors['form'] ?? null);
    else check(r);
  };
  if (!open) return <div><Button variant="primary" onClick={() => setOpen(true)}>Add player</Button></div>;
  return (
    <form className={`${cardCls} flex flex-col gap-3`} onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <Field label="New player's full name" htmlFor="add-player-name" hint="Name only: no phone number or email. Search first, so the same person is not added twice.">
        <TextInput id="add-player-name" value={name} onChange={(v) => { setName(v); setError(null); }} maxLength={100} />
      </Field>
      {error ? <p role="alert" className="font-semibold text-ps-live">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" busy={busy}>Add player</Button>
        <Button onClick={() => { setOpen(false); setError(null); }}>Cancel</Button>
      </div>
    </form>
  );
}

// Delete only works for a player who is in nothing yet (a mistake or a test). A player in any entry, match, ranking or request is
// refused by the database: rename or merge them instead.
function DeletePlayer({ p, onDone }: { p: PlayerSummary; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const go = async () => {
    const r = await run(() => client.deletePlayer(actor, { playerId: p.id, reason: 'Player deleted by owner' }));
    if (!r) return;
    if (r.ok) {
      notify(`Deleted ${p.displayName}.`);
      bump();
      onDone();
    } else if (r.errors?.['form']) setError(r.errors['form']);
    else check(r);
  };
  return (
    <>
      <Confirm danger title={`Delete "${p.displayName}"?`} body="This cannot be undone. It only works for a player who is not in any entry, match, ranking or request; otherwise rename or merge them instead." confirmLabel="Delete player" busy={busy} onConfirm={() => void go()} onCancel={onDone} />
      {error ? <p role="alert" className="mt-2 font-semibold text-ps-live">{error}</p> : null}
    </>
  );
}

function PlayerRowCard({ p, picked, onToggle }: { p: PlayerSummary; picked: boolean; onToggle: () => void }) {
  const [mode, setMode] = useState<'none' | 'rename' | 'split' | 'profile' | 'delete'>('none');
  const adult = p.ageStatus === 'adult_confirmed';
  return (
    <li className={cardCls}>
      <div className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-6 w-6" checked={picked} onChange={onToggle} aria-label={`Select ${p.displayName}`} />
        <div className="min-w-0 flex-1">
          <p className="break-words text-body font-bold">{p.displayName}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <AgeBadge status={p.ageStatus} />
            {p.provisional ? <Badge>Provisional</Badge> : null}
            {p.visibility === 'hidden' ? <Badge>Not on the site</Badge> : <Badge tone="good">On the site</Badge>}
            <span className="text-small text-fg-muted">{p.aliasCount} known spellings</span>
          </p>
          <p className="mt-1 text-small text-fg-muted">{AGE_LABEL[p.ageStatus]}: {adult && (p.provisional || p.visibility === 'hidden') ? ADULT_NOT_SHOWN : AGE_EXPLAIN[p.ageStatus]}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button small onClick={() => setMode(mode === 'rename' ? 'none' : 'rename')}>Rename</Button>
            <Button small onClick={() => setMode(mode === 'split' ? 'none' : 'split')}>Split into two people</Button>
            {adult ? <Button small onClick={() => setMode(mode === 'profile' ? 'none' : 'profile')}>Profile</Button> : null}
            <Button small variant="danger" onClick={() => setMode(mode === 'delete' ? 'none' : 'delete')}>Delete</Button>
          </div>
          {adult ? null : <p className="mt-2 text-small text-fg-muted">{PROFILE_ADULT_ONLY}</p>}
        </div>
      </div>
      {mode === 'rename' ? <RenameForm p={p} onDone={() => setMode('none')} /> : null}
      {mode === 'split' ? <SplitForm p={p} onDone={() => setMode('none')} /> : null}
      {mode === 'profile' ? <ProfileForm p={p} onDone={() => setMode('none')} /> : null}
      {mode === 'delete' ? <DeletePlayer p={p} onDone={() => setMode('none')} /> : null}
    </li>
  );
}

// An ADULT player's district, academy and bio (D-012, D-100). The store returns no profile for anyone else, and the database refuses.
function ProfileForm({ p, onDone }: { p: PlayerSummary; onDone: () => void }) {
  const { client } = useAdmin();
  const current = useAsync(() => client.getPlayerProfile({ playerId: p.id }), [p.id]);
  return (
    <div className="mt-3">
      <LoadState loading={current.loading} error={current.error}>
        {current.data ? <ProfileFields p={p} initial={current.data} onDone={onDone} /> : <p className="text-small text-fg-muted">{PROFILE_ADULT_ONLY}</p>}
      </LoadState>
    </div>
  );
}

function ProfileFields({ p, initial, onDone }: { p: PlayerSummary; initial: PlayerProfileFields; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [district, setDistrict] = useState(initial.district ?? '');
  const [academy, setAcademy] = useState(initial.academy ?? '');
  const [bio, setBio] = useState(initial.bio ?? '');
  const [asking, setAsking] = useState(false);
  const [busy, run] = useBusy();
  const v = validatePlayerProfile({ district, academy, bio }, p.ageStatus);
  const errors = v.ok ? {} : v.errors;
  const go = async () => {
    const r = await run(() => client.updatePlayerProfile(actor, { playerId: p.id, district, academy, bio, reason: 'Profile edited by owner' }));
    setAsking(false);
    if (r && check(r)) {
      notify(r.data.fields.length > 0 ? 'Profile saved. Press "Update the website" on the Home screen to show it on the site.' : 'Nothing to change.');
      bump();
      onDone();
    }
  };
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (v.ok) setAsking(true); }}>
      <Field label="District" htmlFor={`district-${p.id}`} hint={errors.district}>
        <TextInput id={`district-${p.id}`} value={district} onChange={setDistrict} maxLength={PROFILE_LIMITS.district + 20} />
      </Field>
      <Field label="Academy or club" htmlFor={`academy-${p.id}`} hint={errors.academy}>
        <TextInput id={`academy-${p.id}`} value={academy} onChange={setAcademy} maxLength={PROFILE_LIMITS.academy + 20} />
      </Field>
      <Field label="About the player (shown on the public page)" htmlFor={`bio-${p.id}`} hint={errors.bio ?? `Up to ${PROFILE_LIMITS.bio} characters. Write only what you know is true.`}>
        <textarea id={`bio-${p.id}`} className={inputCls} rows={4} value={bio} onChange={(e) => setBio(e.target.value)} />
      </Field>
      <div><Button type="submit" variant="primary" disabled={!v.ok}>Save profile</Button></div>
      {asking ? (
        <Confirm
          title={`Save the profile of ${p.displayName}?`}
          body="District, academy and the text about the player show on the public player page, and the academy also under the name in published draws, after the next website update."
          confirmLabel="Save profile"
          busy={busy}
          onConfirm={() => void go()}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </form>
  );
}

function RenameForm({ p, onDone }: { p: PlayerSummary; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [name, setName] = useState(p.displayName);
  const [asking, setAsking] = useState(false);
  const [busy, run] = useBusy();
  const go = async () => {
    const r = await run(() => client.renamePlayer(actor, { playerId: p.id, newDisplayName: name, keepOldAsAlias: true, reason: 'Renamed by owner' }));
    setAsking(false);
    if (r && check(r)) {
      notify(p.ageStatus === 'adult_confirmed' ? 'Renamed. The old web address now forwards to the new one.' : 'Renamed.');
      bump();
      onDone();
    }
  };
  return (
    <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setAsking(true); }}>
      <Field label="New name" htmlFor={`rename-${p.id}`}>
        <TextInput id={`rename-${p.id}`} value={name} onChange={setName} />
      </Field>
      <div><Button type="submit" variant="primary" disabled={name.trim() === '' || name.trim() === p.displayName}>Rename</Button></div>
      {asking ? <Confirm title={`Rename to "${name.trim()}"?`} body="The old name is kept as another spelling of the same person." confirmLabel="Rename" busy={busy} onConfirm={() => void go()} onCancel={() => setAsking(false)} /> : null}
    </form>
  );
}

function SplitForm({ p, onDone }: { p: PlayerSummary; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const parts = useAsync(() => client.listParticipants({ playerId: p.id, limit: 200 }), [p.id]);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [busy, run] = useBusy();
  const go = async () => {
    const r = await run(() => client.splitPlayer(actor, { playerId: p.id, newDisplayName: name, participantIds: [...chosen], reason: 'Split by owner' }));
    setAsking(false);
    if (r && check(r)) {
      notify('Split. The new person starts hidden and needs your review before they appear anywhere.');
      bump();
      onDone();
    }
  };
  return (
    <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); setAsking(true); }}>
      <p className="text-small text-fg-muted">Two different people were mixed into one. Tick the appearances that belong to the other person.</p>
      <LoadState loading={parts.loading} error={parts.error}>
        {parts.data && parts.data.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {parts.data.map((x) => (
              <li key={x.id}>
                <label className="flex min-h-tap items-start gap-2">
                  <input type="checkbox" className="mt-1 h-5 w-5" checked={chosen.has(x.id)} onChange={() => setChosen((s) => { const n = new Set(s); if (n.has(x.id)) n.delete(x.id); else n.add(x.id); return n; })} />
                  <span className="min-w-0 break-words text-small">
                    <span className="font-semibold">{x.rawName}</span>
                    {x.videoTitleRaw ? <span className="block text-fg-muted">{x.videoTitleRaw}</span> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No match appearances to move.</Empty>
        )}
      </LoadState>
      <Field label="Name of the other person" htmlFor={`split-${p.id}`}>
        <TextInput id={`split-${p.id}`} value={name} onChange={setName} />
      </Field>
      <div><Button type="submit" variant="primary" disabled={name.trim() === '' || chosen.size === 0}>Split</Button></div>
      {asking ? <Confirm title={`Move ${chosen.size} appearance${chosen.size === 1 ? '' : 's'} to "${name.trim()}"?`} body={`The new person keeps the same protection as ${p.displayName} (${AGE_LABEL[p.ageStatus]}). They will not be linked to ${p.displayName} again by the next sync.`} confirmLabel="Split" busy={busy} onConfirm={() => void go()} onCancel={() => setAsking(false)} /> : null}
    </form>
  );
}

// ----------------------------------------------------------------------------- duplicates

function Duplicates() {
  const { client } = useAdmin();
  const q = useAsync(() => client.listDuplicates({ limit: 40 }), []);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-muted">These look alike. Nothing is merged unless you say so. Names with only one word match many people, so they are marked weak.</p>
      <LoadState loading={q.loading} error={q.error}>
        {q.data && q.data.length > 0 ? q.data.map((d) => <PairCard key={`${d.a.id}-${d.b.id}`} pair={d} />) : <Empty>No possible duplicates.</Empty>}
      </LoadState>
    </div>
  );
}

function PairCard({ pair }: { pair: DuplicatePairDto }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [keep, setKeep] = useState<'a' | 'b' | null>(null);
  const [override, setOverride] = useState('');
  const [busy, run] = useBusy();
  const keepP = keep === 'a' ? pair.a : pair.b;
  const dropP = keep === 'a' ? pair.b : pair.a;

  const merge = async () => {
    const r = await run(() => client.mergePlayers(actor, { keepId: keepP.id, dropId: dropP.id, reason: 'Merged by owner', ...(pair.needsOverride ? { overrideReason: override.trim() } : {}) }));
    setKeep(null);
    if (r && check(r)) {
      notify(`Merged "${dropP.displayName}" into "${keepP.displayName}".`, r.data.undo);
      bump();
    }
  };
  const dismiss = async () => {
    const r = await run(() => client.dismissDuplicate(actor, { aId: pair.a.id, bId: pair.b.id, reason: 'Not the same person' }));
    if (r && check(r)) {
      notify('Marked as different people.');
      bump();
    }
  };

  const side = (p: PlayerSummary) => (
    <div className="min-w-0 flex-1 rounded-md border border-line p-3">
      <p className="break-words font-bold">{p.displayName}</p>
      <p className="mt-1"><AgeBadge status={p.ageStatus} /></p>
    </div>
  );

  return (
    <article className={cardCls}>
      <div className="mb-2 flex flex-wrap gap-2">
        <Badge tone={pair.strength === 'strong' ? 'good' : 'neutral'}>{pair.strength === 'strong' ? 'Likely the same' : 'Weak match: one-word name'}</Badge>
        {pair.needsOverride ? <Badge tone="warn">One may be under 18, one is confirmed adult</Badge> : null}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">{side(pair.a)}{side(pair.b)}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button small onClick={() => setKeep('a')}>Keep first, merge second</Button>
        <Button small onClick={() => setKeep('b')}>Keep second, merge first</Button>
        <Button small busy={busy} onClick={() => void dismiss()}>Not the same person</Button>
      </div>
      {keep ? (
        <Confirm
          title={`Merge "${dropP.displayName}" into "${keepP.displayName}"?`}
          body={<>The merged person gets the stricter protection of the two. {pair.needsOverride ? 'This mixes an under-18 player with a confirmed adult: write why you are sure they are the same person.' : ''}</>}
          confirmLabel="Merge"
          busy={busy}
          onConfirm={() => { if (!pair.needsOverride || override.trim().length >= 3) void merge(); }}
          onCancel={() => setKeep(null)}
        >
          {pair.needsOverride ? (
            <div className="mt-3">
              <Field label="Why are they the same person? (kept in the audit trail)" htmlFor={`ov-${pair.a.id}`}>
                <TextInput id={`ov-${pair.a.id}`} value={override} onChange={setOverride} />
              </Field>
            </div>
          ) : null}
        </Confirm>
      ) : null}
    </article>
  );
}

// ----------------------------------------------------------------------------- profile requests

function Requests() {
  const { client, actor, notify, check, bump } = useAdmin();
  const q = useAsync(() => client.listProfileRequests(), []);
  const [busy, run] = useBusy();
  const decide = async (id: string, decision: 'resolve' | 'reject') => {
    const r = await run(() => client.resolveProfileRequest(actor, { id, decision, reason: decision === 'resolve' ? 'Handled by owner' : 'Rejected by owner' }));
    if (r && check(r)) {
      notify(decision === 'resolve' ? 'Request marked as done.' : 'Request rejected.');
      bump();
    }
  };
  const KIND = { claim: 'Claim a profile', correction: 'Correction', removal: 'Removal', junior: 'Junior player request' } as const;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-muted">Requests from players or parents. Contact details are not shown here: reply from the original message.</p>
      <LoadState loading={q.loading} error={q.error}>
        {q.data && q.data.length > 0 ? (
          q.data.map((r) => (
            <article key={r.id} className={cardCls}>
              <p className="font-bold">{KIND[r.kind]}</p>
              <p className="text-small text-fg-muted">{formatShortInstantIst(r.receivedAt)}</p>
              <p className="mt-1">{r.summary}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button small variant="primary" busy={busy} onClick={() => void decide(r.id, 'resolve')}>Mark as done</Button>
                <Button small busy={busy} onClick={() => void decide(r.id, 'reject')}>Reject</Button>
              </div>
            </article>
          ))
        ) : (
          <Empty>No open requests.</Empty>
        )}
      </LoadState>
    </div>
  );
}
