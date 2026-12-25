// The texts of an approved tournament's own page (D-141): organizer, categories, age groups, fee, how to register, registration link.
// Used on the Inbox card of an organizer's submission and on every approved tournament under Tournaments. Kept free of the competition
// helpers so the Inbox does not load them.
import { useState } from 'react';
import { heldText, LISTING_DETAIL_FIELDS, LISTING_DETAIL_LABELS, LISTING_DETAIL_LIMITS, type HeldReason, type ListingDetailField, type ListingDetails } from '../../../lib/contracts/listing-details';
import { messageFor } from '../../messages';
import { Button, Field, inputCls, LoadState, TextInput, useAdmin, useAsync, useBusy } from '../../ui';

/** What happened to the website update a save asked for (D-137, D-138): requested, refused by GitHub, or not set up. */
export function deployText(deploy: string | undefined): string {
  if (deploy === 'requested') return 'The website is updating: it shows on the tournament list in about 3 minutes.';
  if (deploy === 'failed') return 'GitHub did not accept the website update, so it is not on the site yet. Press "Update the website" in a few minutes; if it keeps failing, the GitHub key may have expired.';
  return 'The automatic website update is not set up, so it shows after the next website update (press "Update the website").';
}

/** The button with the form behind it, and what was held back from the organizer's own text. */
export function PageDetails({ tournamentId, refCode, held }: { tournamentId: string; refCode: string; held: ReadonlyArray<{ field: ListingDetailField; reason: HeldReason }> }) {
  const [open, setOpen] = useState(false);
  if (open) return <PageDetailsForm tournamentId={tournamentId} reason={`Organizer submission ${refCode}: owner edited the page details`} onDone={() => setOpen(false)} />;
  return (
    <div className="mt-1 flex flex-col gap-1">
      {held.map((h) => <p key={h.field} className="text-small text-fg-muted">{heldText(h)}</p>)}
      <div><Button small onClick={() => setOpen(true)}>Edit page details</Button></div>
    </div>
  );
}

export function PageDetailsForm({ tournamentId, reason, onDone }: { tournamentId: string; reason: string; onDone: () => void }) {
  const { client } = useAdmin();
  const q = useAsync(() => client.getListingDetails({ tournamentId }), [tournamentId]);
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-md border border-line p-3" data-page-details>
      <p className="text-small text-fg-muted">What players see on the tournament&apos;s page. No phone numbers or email addresses: players use the registration link.</p>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {q.data ? <PageDetailsFields tournamentId={tournamentId} initial={q.data} reason={reason} onDone={onDone} /> : null}
      </LoadState>
    </div>
  );
}

/** The form once loaded (split out so tests render it without effects). */
export function PageDetailsFields({ tournamentId, initial, reason, onDone }: { tournamentId: string; initial: ListingDetails; reason: string; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [value, setValue] = useState<ListingDetails>(initial);
  const [errors, setErrors] = useState<Partial<Record<ListingDetailField | 'form', string>>>({});
  const [busy, run] = useBusy();
  const save = async () => {
    setErrors({});
    const res = await run(() => client.setListingDetails(actor, { tournamentId, details: value, reason }));
    if (!res) return;
    if (check(res)) {
      const deploy = (res.data as { deploy?: string; changed: string[] }).deploy;
      notify(res.data.changed.length === 0 ? 'Nothing changed.' : `Saved. ${deployText(deploy)}`);
      bump();
      onDone();
    } else setErrors(res.errors ?? { form: messageFor(res.code) });
  };
  return (
    <form aria-label="Page details" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {LISTING_DETAIL_FIELDS.map((f) => {
        const id = `ld-${tournamentId}-${f}`;
        const set = (v: string) => setValue({ ...value, [f]: v });
        return (
          <Field key={f} label={LISTING_DETAIL_LABELS[f]} htmlFor={id}>
            {f === 'registrationDetails' || f === 'entryFee' ? (
              <textarea id={id} className={inputCls} rows={3} maxLength={LISTING_DETAIL_LIMITS[f]} value={value[f] ?? ''} onChange={(e) => set(e.target.value)} />
            ) : (
              <TextInput id={id} value={value[f] ?? ''} maxLength={LISTING_DETAIL_LIMITS[f]} placeholder={f === 'registrationLink' ? 'https://' : undefined} onChange={set} />
            )}
            {errors[f] ? <p role="alert" className="text-small font-semibold text-ps-live">{errors[f]}</p> : null}
          </Field>
        );
      })}
      {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" small variant="primary" busy={busy}>Save</Button>
        <Button small onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
