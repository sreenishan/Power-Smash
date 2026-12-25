// An event's draw: made on the server from the CONFIRMED entries with a recorded draw number (the same number and
// settings make the same draw), previewed here (your view with names, or what the website will show, with "Protected player"), made again as often as wanted while it
// is a draft (with two taps to swap two places), then locked and published. A published draw cannot be changed: publishing makes the matches.
import { useState, type ReactNode } from 'react';
import type { CompetitionEventDetail, CompSlotRow, GenerateDrawResult, PublishDrawResult, MatchSyncOutcome } from '../../../lib/admin/competition/types';
import { features } from '../../../content/legal/status';
import { formatInstantIst } from '../../../lib/dates';
import { gamesText, isByeMatch, isWinner, outcomeNote, seedText, slotText, type BracketColumn, type BracketMatchView } from '../../../components/competition/helpers';
import { Badge, btnCls, Button, Confirm, Field, Icon, cardCls, cx, inputCls, useAdmin } from '../../ui';
import { bracketMatchSummary, COMP_LIMITS, compHash, DRAW_STATUS_LABEL, drawKey, firstRoundPlaces, firstRoundShares, groupPreview, groupSizesText, knockoutPreview, knockoutStage, openKnockoutPlaces, ownerEntryName, parseDrawNumber, parseInRange, publishReach, seedsNote, shareWords, suggestedGroups, swapProblem, tapPlace, UPDATE_MATCHES_LABEL, type PlacePick, type PreviewMode } from './logic';
import { ErrorText, H2, Input, Note, useAction, useCompetitionCaps, byRole } from './shared';
import { SyncOutcomeNote } from './UpdateMatches';

export function DrawTab({ detail }: { detail: CompetitionEventDetail }) {
  const draw = detail.draw;
  const confirmed = detail.entries.filter((e) => e.status === 'confirmed').length;
  const [made, setMade] = useState<GenerateDrawResult | null>(null);
  const [outcome, setOutcome] = useState<MatchSyncOutcome | null>(null);
  const published = draw !== null && draw.status !== 'draft';
  // still to come: a draft, or a group result is open. Once every one is confirmed it did not happen, so it is not promised any more.
  const stage = knockoutStage(detail);
  const madeByItself = stage === 'none' || stage === 'groups';
  return (
    <div className="flex flex-col gap-4">
      {draw ? (
        <section aria-labelledby="draw-h" className={`${cardCls} flex flex-col gap-3`}>
          <H2 id="draw-h">The draw</H2>
          <p className="flex flex-wrap gap-1.5">
            <Badge tone={published ? 'good' : 'warn'}>{DRAW_STATUS_LABEL[draw.status]}</Badge>
            <Badge>{`Draw number ${draw.seed}`}</Badge>
          </p>
          {published && draw.publishedAt ? <p className="text-small text-fg-muted">Published {formatInstantIst(draw.publishedAt)}.</p> : null}
          {!published ? <p className="text-small">Write down the draw number. Typing the same number again, with the same settings and the same confirmed entries, makes exactly the same draw.</p> : null}
          {draw.advancePerGroup != null && detail.event.format === 'groups_knockout' ? (
            <p className="text-small">
              {draw.advancePerGroup} {draw.advancePerGroup === 1 ? 'goes' : 'go'} through from each group.{madeByItself ? ' The knockout is made by itself when the last group result is confirmed.' : ''}
            </p>
          ) : null}
          {made && made.drawId === draw.id && made.notes.length > 0 ? (
            <ul aria-label="About this draw" className="list-disc pl-5 text-small">
              {made.notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          ) : null}
          <p><a href={compHash({ view: 'sheet', eventId: detail.event.id })} className={btnCls('quiet', true)}>Open the draw sheet (bracket and print)</a></p>
          <DrawPreview detail={detail} />
          {!published ? <SwapPlaces detail={detail} /> : null}
          {published ? (
            <p className="text-small text-fg-muted">The draw is published and cannot change, except to put a replacement in for a player who dropped out (below). To bring the matches in line with it, use &quot;{UPDATE_MATCHES_LABEL}&quot; at the top of this event.</p>
          ) : (
            <Publish detail={detail} onDone={(r) => setOutcome(r)} />
          )}
          {outcome ? <SyncOutcomeNote outcome={outcome} detail={detail} /> : null}
          {published && detail.event.format === 'groups_knockout' ? <MakeKnockout detail={detail} /> : null}
          {published ? <ReplaceEntry detail={detail} /> : null}
        </section>
      ) : (
        <p className="ps-admin-empty">No draw yet. {confirmed} confirmed {confirmed === 1 ? 'entry' : 'entries'}.</p>
      )}
      {!published ? <MakeDraw detail={detail} onMade={setMade} /> : null}
    </div>
  );
}

export function MakeDraw({ detail, onMade }: { detail: CompetitionEventDetail; onMade: (r: GenerateDrawResult) => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const confirmedEntries = detail.entries.filter((e) => e.status === 'confirmed');
  const seededCount = confirmedEntries.filter((e) => e.seed !== null).length;
  const [number, setNumber] = useState('');
  const [seeds, setSeeds] = useState(String(seededCount));
  const [separate, setSeparate] = useState(true);
  const [districts, setDistricts] = useState(false);
  const [groups, setGroups] = useState(String(suggestedGroups(confirmedEntries.length)));
  const [advance, setAdvance] = useState(String(detail.draw?.advancePerGroup ?? 2));
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const fmt = detail.event.format;
  const again = detail.draw !== null;

  // the first draw is made at once; making it again asks first, because changes made by hand are lost
  const make = async (sure = !again) => {
    setAsking(false);
    const n = parseDrawNumber(number);
    const errors: Record<string, string> = {};
    if (n !== null && Number.isNaN(n)) errors['seed'] = 'The draw number is a whole number from 0 to 4294967295 (as shown on an earlier draw), or empty for a new one.';
    const s = parseInRange(seeds, COMP_LIMITS.seeds);
    if (s === null || Number.isNaN(s)) errors['seeds'] = `Type how many seeds to use, from ${COMP_LIMITS.seeds.min} (none) to ${COMP_LIMITS.seeds.max}.`;
    const g = parseInRange(groups, COMP_LIMITS.groupCount);
    const a = parseInRange(advance, COMP_LIMITS.advancePerGroup);
    if (fmt === 'groups_knockout' && (g === null || Number.isNaN(g))) errors['groupCount'] = `Type the number of groups, ${COMP_LIMITS.groupCount.min} to ${COMP_LIMITS.groupCount.max}.`;
    if (fmt === 'groups_knockout' && (a === null || Number.isNaN(a))) errors['advancePerGroup'] = `Type how many go through from each group, ${COMP_LIMITS.advancePerGroup.min} to ${COMP_LIMITS.advancePerGroup.max}.`;
    if (Object.keys(errors).length > 0) return act.fail('Check the form.', errors);
    if (!sure) {
      act.clear();
      return setAsking(true);
    }
    const r = await act.run(() =>
      client.competitionGenerateDraw(actor, {
        eventId: detail.event.id,
        seed: n,
        separateClubs: fmt === 'knockout' && separate,
        ...(fmt === 'knockout' && districts ? { separateDistricts: true } : {}),
        seeds: s ?? 0,
        ...(fmt === 'groups_knockout' ? { groupCount: g, advancePerGroup: a } : {}),
        reason: again ? `Draw made again ${byRole(actor.role)}` : `Draw made ${byRole(actor.role)}`,
      }),
    );
    if (!r) return;
    onMade(r);
    notify(`Draw made. Draw number ${r.seed}.`);
    bump();
  };

  return (
    <form aria-label={again ? 'Make the draw again' : 'Make the draw'} className={`${cardCls} flex flex-col gap-3`} onSubmit={(e) => { e.preventDefault(); void make(); }}>
      <H2>{again ? 'Make the draw again' : 'Make the draw'}</H2>
      <p className="text-small text-fg-muted">The draw uses the {confirmedEntries.length} confirmed {confirmedEntries.length === 1 ? 'entry' : 'entries'} only. {again ? 'Making it again replaces the draft above.' : ''}</p>
      <Field label="Draw number (optional)" htmlFor="draw-number" hint="Leave empty for a new random draw. To make an earlier draw again exactly, type its number and use the same settings. Draws made before 24 December 2026 come out differently.">
        <Input id="draw-number" value={number} inputMode="numeric" maxLength={10} onChange={setNumber} error={act.fields['seed']} />
      </Field>
      <ErrorText id="draw-number-error" text={act.fields['seed']} />
      <Field label="How many seeds" htmlFor="draw-seeds" hint={`${seededCount} confirmed ${seededCount === 1 ? 'entry has' : 'entries have'} a seed. Seeds above this number are drawn like everyone else. 0 to ${COMP_LIMITS.seeds.max}. ${seedsNote(confirmedEntries.length, parseInRange(seeds, COMP_LIMITS.seeds))}`.trim()}>
        <Input id="draw-seeds" value={seeds} inputMode="numeric" maxLength={2} onChange={setSeeds} error={act.fields['seeds']} />
      </Field>
      <ErrorText id="draw-seeds-error" text={act.fields['seeds']} />
      {fmt === 'knockout' ? (
        <>
          <label className="flex min-h-tap items-start gap-2">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={separate} onChange={(e) => setSeparate(e.target.checked)} />
            <span>Keep players from the same club apart in the first round, when possible</span>
          </label>
          <label className="flex min-h-tap items-start gap-2">
            <input type="checkbox" className="mt-1 h-5 w-5" checked={districts} onChange={(e) => setDistricts(e.target.checked)} />
            <span>Keep districts apart in the first round, when possible<span className="block text-small text-fg-muted">Useful at a state event. It is off because in a district event everyone comes from the same place.</span></span>
          </label>
        </>
      ) : null}
      {fmt === 'groups_knockout' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Number of groups" htmlFor="draw-groups" hint={groupSizesText(confirmedEntries.length, parseInRange(groups, COMP_LIMITS.groupCount)) || 'Groups of 3 or 4 are usual.'}>
            <Input id="draw-groups" value={groups} inputMode="numeric" maxLength={3} onChange={setGroups} error={act.fields['groupCount']} />
          </Field>
          <Field label="Go through from each group" htmlFor="draw-advance">
            <Input id="draw-advance" value={advance} inputMode="numeric" maxLength={3} onChange={setAdvance} error={act.fields['advancePerGroup']} />
          </Field>
          <p className="text-small text-fg-muted sm:col-span-2">This number is kept with the draw: the knockout is made by itself when the last group result is confirmed.</p>
          <ErrorText id="draw-groups-error" text={act.fields['groupCount']} />
          <ErrorText id="draw-advance-error" text={act.fields['advancePerGroup']} />
        </div>
      ) : null}
      <ErrorText text={act.error} />
      <div><Button type="submit" variant={again ? 'quiet' : 'primary'} busy={act.busy}>{again ? 'Make the draw again' : 'Make the draw'}</Button></div>
      {asking ? (
        <Confirm
          title="Replace this draft draw?"
          body="A new draw takes its place, and every change of places made by hand is lost."
          confirmLabel="Yes, make it again"
          busy={act.busy}
          onConfirm={() => void make(true)}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </form>
  );
}

// D-150: once the groups are finished, the knockout from the final standings (group mates apart; a tie or a withdrawn qualifier is settled here)
function MakeKnockout({ detail }: { detail: CompetitionEventDetail }) {
  const { client, actor, notify, bump } = useAdmin();
  const stored = detail.draw?.advancePerGroup ?? null;
  const [advance, setAdvance] = useState(String(stored ?? 2));
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const act = useAction();
  const groupMatches = detail.matches.filter((m) => m.roundCode === 'group');
  const hasKnockout = detail.matches.some((m) => m.roundCode !== 'group');
  const open = groupMatches.filter((m) => !m.confirmed).length;
  if (hasKnockout) return <p className="text-small text-fg-muted" data-make-knockout>The knockout is made. Winners move on by themselves when you confirm each result.</p>;
  const number = parseInRange(advance, COMP_LIMITS.advancePerGroup);
  const undecided = number === null || Number.isNaN(number) ? [] : openKnockoutPlaces(detail, number);
  const entryName = (id: string) => {
    const e = detail.entries.find((x) => x.id === id);
    return e ? ownerEntryName(e) : 'Unknown entry';
  };
  const go = async () => {
    const a = number;
    if (a === null || Number.isNaN(a)) return act.fail('Check the number.', { advance: `Type how many go through from each group, ${COMP_LIMITS.advancePerGroup.min} to ${COMP_LIMITS.advancePerGroup.max}.` });
    const places = undecided.flatMap((o) => {
      const entryId = chosen[`${o.group}|${o.place}`];
      return entryId && o.options.includes(entryId) ? [{ group: o.group, place: o.place, entryId }] : [];
    });
    if (places.length < undecided.length) return act.fail('Choose who takes each open place first.');
    if (new Set(places.map((p) => p.entryId)).size < places.length) return act.fail('One name is chosen for two places. Choose a different name for each.');
    const r = await act.run(() => client.competitionMakeKnockout(actor, { eventId: detail.event.id, advancePerGroup: a, ...(places.length > 0 ? { places } : {}), reason: `Knockout made from the group results ${byRole(actor.role)}` }));
    if (!r) return;
    notify(`Knockout made: ${r.created} ${r.created === 1 ? 'match' : 'matches'}.`);
    bump();
  };
  return (
    <form aria-label="Make the knockout" className="ps-admin-row flex flex-col gap-3 p-3" data-make-knockout onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <H2>Make the knockout</H2>
      <p className="text-small text-fg-muted">
        {open > 0
          ? `${open} group ${open === 1 ? 'match is' : 'matches are'} not confirmed yet. ${stored === null ? 'Confirm every group result first.' : 'The knockout is made by itself after the last one, so you need this button only if that did not work.'}`
          : 'Every group result is confirmed. The best of each group go into the knockout: players from the same group are kept apart for as long as possible.'}
      </p>
      <Field label="Go through from each group" htmlFor="ko-advance">
        <Input id="ko-advance" value={advance} inputMode="numeric" maxLength={2} onChange={setAdvance} error={act.fields['advance']} />
      </Field>
      {stored !== null ? <p className="text-small text-fg-muted">{stored} is the number kept with this draw.</p> : null}
      {undecided.length > 0 ? <p className="text-small" data-open-places>The results do not decide every place. For a tie, draw lots with the players first, then choose the names here. This cannot be changed once the knockout is made.</p> : null}
      {undecided.map((o) => {
        const key = `${o.group}|${o.place}`;
        const value = chosen[key] ?? '';
        return (
          <Field key={key} label={`Group ${o.group}, place ${o.place} (${o.why === 'tie' ? 'tie' : 'player withdrew'})`} htmlFor={`ko-place-${o.group}-${o.place}`}>
            <select id={`ko-place-${o.group}-${o.place}`} className={inputCls} value={o.options.includes(value) ? value : ''} onChange={(e) => setChosen({ ...chosen, [key]: e.target.value })}>
              <option value="">Choose a name</option>
              {o.options.map((id) => <option key={id} value={id}>{entryName(id)}</option>)}
            </select>
          </Field>
        );
      })}
      <ErrorText id="ko-advance-error" text={act.fields['advance']} />
      <ErrorText text={act.error && !act.fields['advance'] ? act.error : null} />
      <div><Button type="submit" variant="primary" busy={act.busy}>Make the knockout</Button></div>
    </form>
  );
}

// D-155: after the draw is published, a replacement can take the place of an entry that dropped out, while that place has not played
const UNPLAYED = new Set(['scheduled', 'ready', 'postponed']);

/** The places of a published draw a replacement may take (an entry whose every match is unplayed), and the entries that may replace. */
export function replacementChoices(detail: CompetitionEventDetail): { places: { entryId: string; position: number; group: string | null; withdrawn: boolean }[]; replacements: string[] } {
  const draw = detail.draw;
  if (!draw || draw.status === 'draft') return { places: [], replacements: [] };
  const inDraw = new Set(draw.slots.map((s) => s.entryId).filter((x): x is string => x !== null));
  const status = new Map(detail.entries.map((e) => [e.id, e.status]));
  const played = (entry: string) => detail.matches.some((m) => (m.sideA === entry || m.sideB === entry) && (m.confirmed || !UNPLAYED.has(m.status)));
  const places = [...draw.slots]
    .sort((x, y) => x.position - y.position)
    .filter((s): s is typeof s & { entryId: string } => s.entryId !== null && !played(s.entryId))
    .map((s) => ({ entryId: s.entryId, position: s.position, group: s.group, withdrawn: status.get(s.entryId) === 'withdrawn' }));
  const replacements = detail.entries.filter((e) => !inDraw.has(e.id) && ['pending', 'confirmed', 'waitlisted'].includes(e.status)).map((e) => e.id);
  return { places, replacements };
}

function ReplaceEntry({ detail }: { detail: CompetitionEventDetail }) {
  const { client, actor, notify, bump } = useAdmin();
  const [place, setPlace] = useState('');
  const [rep, setRep] = useState('');
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const names = new Map(detail.entries.map((e) => [e.id, e.players.map((p) => p.displayName).join(' & ')]));
  const statusOf = new Map(detail.entries.map((e) => [e.id, e.status]));
  const { places, replacements } = replacementChoices(detail);
  const placeLabel = (p: (typeof places)[number]) => `${placeWords(detail.event.format, { position: p.position, entryId: p.entryId, group: p.group }, names)}${p.withdrawn ? ' (withdrawn)' : ''}`;
  const chosen = places.find((p) => p.entryId === place);
  const go = async () => {
    const r = await act.run(() => client.competitionReplaceDrawEntry(actor, { eventId: detail.event.id, oldEntryId: place, newEntryId: rep, reason: `Replacement put into the published draw ${byRole(actor.role)}` }));
    setAsking(false);
    if (!r) return;
    setPlace('');
    setRep('');
    notify(`Replacement made. ${r.matchesChanged} ${r.matchesChanged === 1 ? 'match now shows' : 'matches now show'} the new name. Press "Update the website" to show it on the site.`);
    bump();
  };
  return (
    <details className="ps-admin-row px-3 py-2" data-replace-entry>
      <summary className="min-h-tap cursor-pointer py-2 font-semibold">Replace a player who dropped out</summary>
      <div className="mt-2 flex flex-col gap-3">
        <p className="text-small text-fg-muted">
          The replacement takes the place and its matches. Only a place that has not started a match can be replaced; after that, record a walkover. Add the replacement in the Entries tab first (for a new doubles partner: withdraw the old pair there, then add the new pair).
        </p>
        {places.length === 0 ? (
          <p className="text-small">Every place in the draw has already started or played a match.</p>
        ) : replacements.length === 0 ? (
          <p className="text-small">There is nobody to put in yet. Add the replacement in the Entries tab (waiting list is fine), then come back here.</p>
        ) : (
          <form aria-label="Replace a player who dropped out" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (place === '' || rep === '') { act.fail('Pick the place and the replacement.', {}); return; } setAsking(true); }}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="The place" htmlFor="replace-place">
                <select id="replace-place" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)}>
                  <option value="">Pick a place</option>
                  {places.map((p) => <option key={p.entryId} value={p.entryId}>{placeLabel(p)}</option>)}
                </select>
              </Field>
              <Field label="Put in" htmlFor="replace-new">
                <select id="replace-new" className={inputCls} value={rep} onChange={(e) => setRep(e.target.value)}>
                  <option value="">Pick the replacement</option>
                  {replacements.map((id) => <option key={id} value={id}>{`${names.get(id) ?? 'unknown entry'}${statusOf.get(id) === 'waitlisted' ? ' (waiting list)' : statusOf.get(id) === 'pending' ? ' (pending)' : ''}`}</option>)}
                </select>
              </Field>
            </div>
            <ErrorText text={act.error} />
            <div><Button type="submit" busy={act.busy}>Replace</Button></div>
          </form>
        )}
        {asking && chosen ? (
          <Confirm
            title="Put the replacement in?"
            body={<>{names.get(rep) ?? 'The replacement'} takes {placeLabel(chosen)}{chosen.withdrawn ? '' : ', and that entry is withdrawn'}. This cannot be undone here.</>}
            confirmLabel="Yes, replace"
            busy={act.busy}
            onConfirm={() => void go()}
            onCancel={() => setAsking(false)}
          />
        ) : null}
      </div>
    </details>
  );
}

// D-143: change a draft draw by hand (swap two entries, or move one into an empty place). Saved at once; the draw number then makes the
// draw as it was before the change, so the note says so.
export function placeWords(format: string, slot: { position: number; entryId: string | null; group: string | null }, names: ReadonlyMap<string, string>): string {
  const who = slot.entryId === null ? 'empty (bye)' : names.get(slot.entryId) ?? 'unknown entry';
  if (format === 'knockout') return `Line ${slot.position}: ${who}`;
  return slot.group ? `Group ${slot.group}, place ${slot.position}: ${who}` : `Place ${slot.position}: ${who}`;
}

const SWAPPED = 'Places changed. The draw number now makes the draw as it was before your change.';

function SwapPlaces({ detail }: { detail: CompetitionEventDetail }) {
  const { client, actor, notify, bump } = useAdmin();
  const draw = detail.draw!;
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const act = useAction();
  const names = new Map(detail.entries.map((e) => [e.id, e.players.map((p) => p.displayName).join(' & ')]));
  const slots = [...draw.slots].sort((x, y) => x.position - y.position);
  const options = slots.map((s) => ({ value: String(s.position), label: placeWords(detail.event.format, s, names) }));
  const go = async () => {
    if (a === '' || b === '') return act.fail('Pick both places.', {});
    const r = await act.run(() =>
      client.competitionSwapDrawPlaces(actor, { eventId: detail.event.id, drawId: draw.id, a: Number(a), b: Number(b), reason: `Draw places changed by hand ${byRole(actor.role)}` }),
    );
    if (!r) return;
    setA('');
    setB('');
    notify(SWAPPED);
    bump();
  };
  return (
    <details className="ps-admin-row px-3 py-2" data-swap-places>
      <summary className="min-h-tap cursor-pointer py-2 font-semibold">Change places by hand</summary>
      <form aria-label="Change places by hand" className="mt-2 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <p className="text-small text-fg-muted">Swap two players, or move a player into an empty place (a bye). The change is saved at once and can be changed again until you publish.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="This place" htmlFor="swap-a">
            <select id="swap-a" className={inputCls} value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">Pick a place</option>
              {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
          <Field label="Swap with" htmlFor="swap-b">
            <select id="swap-b" className={inputCls} value={b} onChange={(e) => setB(e.target.value)}>
              <option value="">Pick a place</option>
              {options.filter((o) => o.value !== a).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Field>
        </div>
        <ErrorText text={act.error} />
        <div><Button type="submit" busy={act.busy}>Swap the two places</Button></div>
      </form>
    </details>
  );
}

function Publish({ detail, onDone }: { detail: CompetitionEventDetail; onDone: (r: PublishDrawResult) => void }) {
  const { client, actor, notify, bump } = useAdmin();
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const draw = detail.draw!;
  const go = async () => {
    const r = await act.run(() => client.competitionPublishDraw(actor, { eventId: detail.event.id, drawId: draw.id, reason: `Draw published ${byRole(actor.role)}` }));
    setAsking(false);
    if (!r) return;
    onDone(r);
    notify(`Draw published. ${r.created} ${r.created === 1 ? 'match' : 'matches'} made.`);
    bump();
  };
  return (
    <div className="flex flex-col gap-2">
      {detail.event.status !== 'open' ? (
        <Note tone="warn">
          The event is not open yet, so the draw cannot be published. <a href={compHash({ view: 'editEvent', eventId: detail.event.id })}>Change the event status to Open</a> first.
        </Note>
      ) : null}
      <div><Button variant="primary" disabled={detail.event.status !== 'open'} onClick={() => setAsking(true)}>Lock and publish the draw</Button></div>
      <ErrorText text={act.error} />
      {asking ? (
        <Confirm
          title="Lock and publish this draw?"
          body={
            <>
              Publishing locks the draw. <strong>A published draw cannot be made again or rearranged.</strong> The matches are made from it now. After this, the only change is putting a reserve in for a player who drops out. Check the names and positions first. {publishReach(features.competitionPages)}
            </>
          }
          confirmLabel="Lock and publish the draw"
          danger
          busy={act.busy}
          onConfirm={() => void go()}
          onCancel={() => setAsking(false)}
        />
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------- the preview

/** Tapping two places of a draft to swap them: which place is picked, what a tap does, and what to show under the tapped place. */
interface Picker {
  pick: PlacePick | null;
  tap: (position: number) => void;
  under: (positions: readonly number[]) => ReactNode;
}

function usePlacePicker(detail: CompetitionEventDetail): Picker {
  const { client, actor, notify, bump } = useAdmin();
  const act = useAction();
  const draw = detail.draw;
  const [saved, setPick] = useState<PlacePick | null>(null);
  /** The place tapped last: the hint or the question shows right there, so a long list never has to be scrolled to find it. */
  const [last, setLast] = useState<number | null>(null);
  // a pick belongs to one draw with these places: a draw made again, or changed by someone else, starts without one
  const key = draw ? drawKey(draw) : '';
  const pick = saved && saved.drawKey === key ? saved : null;
  const slots = draw?.slots ?? [];
  const names = new Map(detail.entries.map((e) => [e.id, e.players.map((p) => p.displayName).join(' & ')]));
  const words = (position: number) => {
    const slot = slots.find((x) => x.position === position);
    return slot ? placeWords(detail.event.format, slot, names) : '';
  };
  const tap = (position: number) => {
    if (!draw || act.busy) return;
    act.clear();
    setLast(position);
    const next = tapPlace(pick, key, position);
    const problem = next && next.b !== null ? swapProblem(detail.event.format, slots, next.a, next.b) : null;
    if (next && problem !== null) {
      setPick({ ...next, b: null });
      return act.fail(problem);
    }
    setPick(next);
  };
  const backTo = (position: number) => requestAnimationFrame(() => document.getElementById(`place-${position}`)?.focus());
  const swap = async (a: number, b: number) => {
    const r = await act.run(() => client.competitionSwapDrawPlaces(actor, { eventId: detail.event.id, drawId: draw!.id, a, b, reason: `Draw places changed by hand ${byRole(actor.role)}` }));
    setPick(null);
    backTo(b);
    if (!r) return;
    notify(SWAPPED);
    bump();
  };
  const under = (positions: readonly number[]) => {
    if (last === null || !positions.includes(last)) return null;
    const b = pick?.b ?? null;
    return (
      <div className="px-3 pb-3">
        {act.error ? <div className="pt-2"><ErrorText text={act.error} /></div> : null}
        {pick && b === null ? <p role="status" className="pt-2 text-small font-semibold">{words(pick.a)} is picked. Now tap the place to swap it with, or tap it again to cancel.</p> : null}
        {pick && b !== null ? (
          <Confirm
            key={`${pick.a}-${b}`}
            title="Swap these two places?"
            body={<>{words(pick.a)}, and {words(b)}. The change is saved at once; you can swap them back.</>}
            confirmLabel="Yes, swap them"
            busy={act.busy}
            onConfirm={() => void swap(pick.a, b)}
            onCancel={() => { setPick(null); backTo(b); }}
          />
        ) : null}
      </div>
    );
  };
  return { pick, tap, under };
}

/** A name (or a bye) of a draft draw as a button. */
function PlaceButton({ position, prefix, picker, className, children }: { position: number; prefix: string; picker: Picker; className: string; children: ReactNode }) {
  const on = picker.pick !== null && (picker.pick.a === position || picker.pick.b === position);
  return (
    <button type="button" id={`place-${position}`} aria-pressed={on} onClick={() => picker.tap(position)} className={cx(className, 'min-h-tap w-full cursor-pointer text-left focus-visible:-outline-offset-4', on && 'is-winner')}>
      <span className="sr-only">{prefix}: </span>
      {children}
      {on ? <span aria-hidden="true" className="ml-auto shrink-0 text-small font-semibold">Picked</span> : null}
    </button>
  );
}

export function DrawPreview({ detail }: { detail: CompetitionEventDetail }) {
  const [mode, setMode] = useState<PreviewMode>('owner');
  const caps = useCompetitionCaps();
  const pickerState = usePlacePicker(detail);
  const draw = detail.draw;
  if (!draw) return null;
  // places are tapped only in the full view of a draft, by a role that may change the draw
  const picker = mode === 'owner' && draw.status === 'draft' && caps.draw ? pickerState : null;
  const shares = picker ? firstRoundShares(detail) : [];
  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="text-small font-semibold text-heading">Show</legend>
        <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="ps-admin-row flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2 has-[:checked]:border-ps-court has-[:checked]:bg-ps-court-tint has-[:checked]:font-semibold"><input type="radio" name="draw-mode" className="h-5 w-5" checked={mode === 'owner'} onChange={() => setMode('owner')} />Your view (all names)</label>
          <label className="ps-admin-row flex min-h-tap cursor-pointer items-center gap-3 px-3 py-2 has-[:checked]:border-ps-court has-[:checked]:bg-ps-court-tint has-[:checked]:font-semibold"><input type="radio" name="draw-mode" className="h-5 w-5" checked={mode === 'public'} onChange={() => setMode('public')} />What the website will show</label>
        </div>
      </fieldset>
      {mode === 'public' ? <p className="text-small text-fg-muted">Players who are not confirmed adults, and everyone in a junior event, show as &quot;Protected player&quot;. Only confirmed results show a winner or a score.</p> : null}
      {picker ? <p className="text-small" data-tap-to-swap>To change places by hand, tap a name{detail.event.format === 'knockout' ? ' or a bye in the first round' : ''}, then tap the place to swap it with.</p> : null}
      {shares.length > 0 ? <Note tone="warn">{shares.length === 1 ? '1 first-round match has two sides' : `${shares.length} first-round matches have two sides`} from the same club or district. {shares.length === 1 ? 'It is marked' : 'They are marked'} below.</Note> : null}
      {detail.event.format === 'knockout' ? <KnockoutView detail={detail} mode={mode} picker={picker} /> : <GroupsView detail={detail} mode={mode} picker={picker} />}
    </div>
  );
}

function KnockoutView({ detail, mode, picker }: { detail: CompetitionEventDetail; mode: PreviewMode; picker: Picker | null }) {
  const { columns, problems, unconfirmed } = knockoutPreview(detail.draw!.slots, detail.entries, detail.matches, mode);
  const pending = new Set(unconfirmed);
  const places = picker ? firstRoundPlaces(detail.draw!.slots, columns) : null;
  const shares = new Map((picker ? firstRoundShares(detail) : []).map((s) => [2 * s.match - 1, shareWords(s)]));
  return (
    <div className="flex flex-col gap-5" data-testid={`draw-preview-${mode}`}>
      {problems.length > 0 ? <ErrorText text={problems.join(' ')} /> : null}
      {pending.size > 0 ? <p className="text-small text-fg-muted">A result marked &quot;not confirmed yet&quot; is saved but not confirmed: the winner moves on, and the website shows it, only after you confirm it under Matches.</p> : null}
      {columns.map((c) => <RoundList key={c.code} column={c} pending={pending} picker={picker} places={places} shares={shares} />)}
    </div>
  );
}

type MatchPlaces = { a: CompSlotRow; b: CompSlotRow };

function RoundList({ column, pending, picker, places, shares }: { column: BracketColumn; pending: ReadonlySet<string>; picker: Picker | null; places: ReadonlyMap<string, MatchPlaces> | null; /** What the two sides share, by the first place of the match. */ shares: ReadonlyMap<number, string> }) {
  const headingId = `round-${column.code}`;
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="ps-admin-vs !text-small">{column.label}</h3>
      <ol className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {column.matches.map((m) => {
          const at = places?.get(m.id) ?? null;
          return <BracketLine key={m.id} m={m} pending={pending.has(m.id)} picker={picker} places={at} shared={at ? shares.get(at.a.position) ?? '' : ''} />;
        })}
      </ol>
    </section>
  );
}

function BracketLine({ m, pending, picker, places, shared }: { m: BracketMatchView; pending: boolean; picker: Picker | null; places: MatchPlaces | null; shared: string }) {
  const bye = isByeMatch(m);
  const side = (s: 'A' | 'B') => {
    const slot = s === 'A' ? m.a : m.b;
    const win = isWinner(s, m.winner, m.status);
    const seed = slot.kind === 'entry' ? seedText(slot.seed) : '';
    const inside = (
      <>
        {seed ? <span className="ps-num shrink-0 text-small font-semibold text-fg-muted">{seed}</span> : null}
        <span className="ps-admin-match-name">
          {slotText(slot)}
          {win ? <span className="sr-only">{pending ? ' (winner, not confirmed yet)' : ' (winner)'}</span> : ''}
        </span>
        {win ? <Icon name="check" size={18} /> : null}
      </>
    );
    if (picker && places) {
      const position = (s === 'A' ? places.a : places.b).position;
      return <PlaceButton position={position} prefix={`Line ${position}`} picker={picker} className="ps-admin-match-side">{inside}</PlaceButton>;
    }
    return <span className={cx('ps-admin-match-side', win && 'is-winner')}>{inside}</span>;
  };
  const note = outcomeNote(m.status);
  const score = gamesText(m.games);
  return (
    <li aria-label={pending ? `${bracketMatchSummary(m)}. Not confirmed yet.` : bracketMatchSummary(m)} className="ps-admin-match">
      {side('A')}
      {side('B')}
      {bye ? <span className="ps-admin-match-foot block">Goes through without a match (bye)</span> : null}
      {shared ? <span className="ps-admin-match-foot flex items-center gap-1.5 font-semibold"><Icon name="alert" size={16} />{shared}</span> : null}
      {!bye && (score || note) ? <span className="ps-admin-match-foot ps-num block">{[note, score, pending ? 'not confirmed yet' : ''].filter(Boolean).join(' · ')}</span> : null}
      {picker && places ? picker.under([places.a.position, places.b.position]) : null}
    </li>
  );
}

function GroupsView({ detail, mode, picker }: { detail: CompetitionEventDetail; mode: PreviewMode; picker: Picker | null }) {
  const groups = groupPreview(detail.draw!.slots, detail.entries, mode);
  return (
    <div className="flex flex-col gap-3" data-testid={`draw-preview-${mode}`}>
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <h3 className="ps-admin-vs !text-small">{g.label}</h3>
          <ol className="ps-admin-list mt-2">
            {g.names.map((n, i) => {
              const inside = <><span className="ps-num w-6 shrink-0 text-small font-semibold text-fg-muted">{i + 1}</span><span className="min-w-0 break-words">{n}</span></>;
              const position = g.positions[i]!;
              return picker ? (
                <li key={position} className="!block !p-0">
                  <PlaceButton position={position} prefix={g.label} picker={picker} className="ps-admin-match-side">{inside}</PlaceButton>
                  {picker.under([position])}
                </li>
              ) : <li key={position} className="!justify-start">{inside}</li>;
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
