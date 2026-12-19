// An organizer's tournament listing (an enquiry of kind tournament_submission) on its Inbox card: the tournament's own details and
// two buttons, Approve and Reject, one tap each (D-137, simplifies D-103). Approve adds it to the tournament list, approves it, marks
// the enquiry Won and asks for a website update; Reject marks the enquiry Lost. Both can be undone: hide the tournament in
// More, Tournaments, or reopen the enquiry. No contact detail is copied to the tournament.
import { useState } from 'react';
import { FIELD_WORDS, type SubmissionPreview } from '../../lib/admin/submission-candidate';
import type { SubmissionDecision, SubmissionDecisionResult } from '../../lib/admin/submission-decision';
import type { InboxLead } from '../../lib/inbox/lead';
import { formatDate } from '../../lib/dates';
import { hashFor } from '../messages';
import { Badge, Button, Field, inputCls, LoadState, TextInput, useAdmin, useAsync, useBusy } from '../ui';
import { heldText, LISTING_DETAIL_FIELDS, LISTING_DETAIL_LABELS, LISTING_DETAIL_LIMITS, type ListingDetailField, type ListingDetails } from '../../lib/contracts/listing-details';

export function SubmissionToTournament({ lead }: { lead: InboxLead }) {
  const { client } = useAdmin();
  const q = useAsync(() => client.previewSubmission({ leadId: lead.id }), [lead.id, lead.status]);
  return (
    <div className="mt-3 border-t border-line pt-3" data-submission-decision>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {q.data ? <Decide p={q.data} lead={lead} /> : null}
      </LoadState>
    </div>
  );
}

const when = (start: string | null, end: string | null): string =>
  start === null ? 'Not given' : end === null || end === start ? formatDate(start) : `${formatDate(start)} to ${formatDate(end)}`;

type Outcome = SubmissionDecisionResult;

/** What happened to the website update a decision asked for (D-137, D-138): requested, refused by GitHub, or not set up. */
function deployText(deploy: string | undefined): string {
  if (deploy === 'requested') return 'The website is updating: it shows on the tournament list in about 3 minutes.';
  if (deploy === 'failed') return 'GitHub did not accept the website update, so it is not on the site yet. Press "Update the website" in a few minutes; if it keeps failing, the GitHub key may have expired.';
  return 'The automatic website update is not set up, so it shows after the next website update (press "Update the website").';
}

const POSTER_FAILED = ' The poster could not be added to the tournament; tap Approve again later to retry.';

function approvedText(o: Outcome): string {
  const held = o.details.held.length ? ` ${o.details.held.map(heldText).join(' ')} Use "Edit page details" to fix it.` : '';
  const failed = o.details.outcome === 'failed' ? ' The organizer\'s details could not be added; tap Approve again later to retry.' : '';
  const poster = (o.poster === 'failed' ? POSTER_FAILED : '') + failed + held;
  if (!o.shownOnSite) return `Approved. It stays off the website because the place is not recognised as Tamil Nadu.${poster}`;
  return `Approved. ${deployText(o.deploy)}${poster}`;
}

/** The organizer's poster (D-139): a small picture that opens full size, through a link that works for an hour. */
function Poster({ poster, approved }: { poster: SubmissionPreview['poster']; approved: boolean }) {
  if (!poster) return null;
  const note = approved ? 'Poster: shown on the website with the tournament.' : 'Poster: private until you approve.';
  if (!poster.viewUrl) return <p className="text-small text-fg-muted">{note} (The picture could not be loaded here.)</p>;
  return (
    <div className="flex items-start gap-3">
      <a href={poster.viewUrl} target="_blank" rel="noopener noreferrer" className="shrink-0">
        <img src={poster.viewUrl} alt="Poster sent by the organizer" width={96} className="h-auto w-24 rounded-md border border-line" loading="lazy" />
      </a>
      <p className="text-small text-fg-muted">{note} Tap it to see it full size.</p>
    </div>
  );
}

function Decide({ p, lead }: { p: SubmissionPreview; lead: InboxLead }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, run] = useBusy();
  const r = p.record;
  // from the tournament as stored: approved = published or completed; where it is = its stored region (D-138), else what was typed
  const approved = p.addedAs !== null && (p.addedAs.status === 'published' || p.addedAs.status === 'completed' || (p.addedAs.status === undefined && (lead.status === 'won' || lead.status === 'completed')));
  const rejected = lead.status === 'lost' && !approved;
  const inTamilNadu = (p.addedAs?.region ?? r?.region) === 'tamil_nadu';

  const markTamilNadu = async () => {
    if (!p.addedAs) return;
    setErrors({});
    const res = await run(() => client.setTournamentRegion(actor, { id: p.addedAs!.tournamentId, region: 'tamil_nadu', reason: `Organizer submission ${p.refCode}: owner confirmed the place is in Tamil Nadu` }));
    if (!res) return;
    if (check(res)) {
      const deploy = (res.data as { deploy?: string }).deploy;
      notify(deploy === undefined ? 'Done. It stays hidden on the website because it was hidden in Tournaments.' : `Done. ${deployText(deploy)}`);
      bump();
    } else setErrors(res.errors ?? { form: 'That did not work. If it keeps failing, the database change 0029 is not applied yet.' });
  };

  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const decide = async (decision: SubmissionDecision) => {
    setErrors({});
    const reason = decision === 'reject' ? rejectReason.trim() || null : null;
    const res = await run(() => client.decideSubmission(actor, { leadId: lead.id, decision, reason }));
    if (!res) return;
    if (check(res)) {
      notify(decision === 'approve' ? approvedText(res.data) : 'Rejected. Nothing goes on the website. The reason is kept on the enquiry so you can tell the organizer. You can reopen the enquiry with "Update".');
      setRejecting(false);
      bump();
    } else setErrors(res.errors ?? {});
  };

  if (approved) {
    return (
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone="good">Approved</Badge>
          <span className="text-small">{inTamilNadu ? 'On the tournament list.' : 'Approved, but off the website: the place is not recognised as Tamil Nadu.'}</span>
          <a href={hashFor('tournaments')} className="text-small font-semibold">Open Tournaments</a>
        </p>
        {r ? <p className="break-words text-small text-fg-muted">{r.name} · {when(r.startDate, r.endDate)} · {[r.venue, r.city, r.district].filter(Boolean).join(', ') || 'Place not given'}</p> : null}
        <Poster poster={p.poster} approved />
        {p.addedAs ? <PageDetails tournamentId={p.addedAs.tournamentId} refCode={p.refCode} held={p.listing.held} /> : null}
        {!inTamilNadu ? (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Button small variant="primary" busy={busy} onClick={() => void markTamilNadu()}>It is in Tamil Nadu</Button>
            <span className="text-small text-fg-muted">Puts it on the website.</span>
          </div>
        ) : null}
        {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {r ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-small">
          <dt className="font-bold">Tournament</dt><dd className="break-words">{r.name}</dd>
          <dt className="font-bold">Dates</dt><dd>{when(r.startDate, r.endDate)}</dd>
          <dt className="font-bold">Place</dt><dd className="break-words">{[r.venue, r.city, r.district].filter(Boolean).join(', ') || 'Not given'}</dd>
        </dl>
      ) : null}
      <Poster poster={p.poster} approved={false} />
      <OrganizerDetails p={p} />
      {r && r.region !== 'tamil_nadu' ? <p className="text-small">The place is not recognised as Tamil Nadu, so even if you approve it, it stays off the website.</p> : null}
      {p.dropped.length > 0 ? <p className="text-small text-fg-muted">Not taken (not usable): {p.dropped.map((f) => FIELD_WORDS[f]).join(', ')}. You can add it later with "Details" in Tournaments.</p> : null}
      {p.problem && !p.addedAs ? <p role="alert" className="font-semibold text-ps-live">{p.problem}</p> : null}
      {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
      {rejected ? (
        <p className="text-small">
          <Badge tone="warn">Rejected</Badge> {lead.lostReason && lead.lostReason !== 'Tournament not approved' ? <span className="break-words">{lead.lostReason}. </span> : null}To change your mind, reopen the enquiry with "Update", then approve.
        </p>
      ) : rejecting ? (
        <div className="flex flex-col gap-2" data-reject-reason>
          <Field label="Why is it not approved? (optional)" htmlFor={`reject-${lead.id}`} hint="Kept on the enquiry so you can tell the organizer. Nothing is sent automatically.">
            <TextInput id={`reject-${lead.id}`} value={rejectReason} onChange={setRejectReason} maxLength={400} placeholder="For example: dates or venue missing" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button small variant="danger" busy={busy} onClick={() => void decide('reject')}>Reject</Button>
            <Button small onClick={() => setRejecting(false)}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button small variant="primary" busy={busy} disabled={(!r || p.problem !== null) && !p.addedAs} onClick={() => void decide('approve')}>Approve</Button>
          <Button small busy={busy} onClick={() => setRejecting(true)}>Reject</Button>
        </div>
      )}
    </div>
  );
}

/** D-141: what the organizer typed that would go on the tournament page, and what would be held back (phone number, email...). */
function OrganizerDetails({ p }: { p: SubmissionPreview }) {
  const shown = LISTING_DETAIL_FIELDS.filter((f) => p.listing.details[f] !== null);
  if (shown.length === 0 && p.listing.held.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-small" data-organizer-details>
      {shown.length > 0 ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          {shown.map((f) => (
            <div key={f} className="contents">
              <dt className="font-bold">{LISTING_DETAIL_LABELS[f]}</dt>
              <dd className="whitespace-pre-line break-words">{p.listing.details[f]}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {p.listing.held.map((h) => <p key={h.field} className="text-fg-muted">{heldText(h)}</p>)}
      <p className="text-fg-muted">These go on the tournament's page when you approve. You can change them afterwards.</p>
    </div>
  );
}

/** D-141: the owner's edit of the details on an approved tournament's page. */
function PageDetails({ tournamentId, refCode, held }: { tournamentId: string; refCode: string; held: SubmissionPreview['listing']['held'] }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [open, setOpen] = useState(false);
  const q = useAsync(() => (open ? client.getListingDetails({ tournamentId }) : Promise.resolve({ ok: true as const, data: null })), [open, tournamentId]);
  const [draft, setDraft] = useState<ListingDetails | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ListingDetailField | 'form', string>>>({});
  const [busy, run] = useBusy();
  const value = draft ?? q.data;

  const save = async () => {
    if (!value) return;
    setErrors({});
    const res = await run(() => client.setListingDetails(actor, { tournamentId, details: value, reason: `Organizer submission ${refCode}: owner edited the page details` }));
    if (!res) return;
    if (check(res)) {
      const deploy = (res.data as { deploy?: string; changed: string[] }).deploy;
      notify(res.data.changed.length === 0 ? 'Nothing changed.' : `Saved. ${deployText(deploy)}`);
      setOpen(false);
      setDraft(null);
      bump();
    } else setErrors(res.errors ?? { form: 'That did not work. If it keeps failing, the database change 0031 is not applied yet.' });
  };

  if (!open) {
    return (
      <div className="mt-1 flex flex-col gap-1">
        {held.map((h) => <p key={h.field} className="text-small text-fg-muted">{heldText(h)}</p>)}
        <div><Button small onClick={() => setOpen(true)}>Edit page details</Button></div>
      </div>
    );
  }
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-md border border-line p-3" data-page-details>
      <p className="text-small text-fg-muted">What players see on the tournament's page. No phone numbers or email addresses: players use the registration link.</p>
      <LoadState loading={q.loading && !value} error={q.error}>
        {value ? (
          <>
            {LISTING_DETAIL_FIELDS.map((f) => (
              <Field key={f} label={LISTING_DETAIL_LABELS[f]} htmlFor={`ld-${tournamentId}-${f}`}>
                {f === 'registrationDetails' ? (
                  <textarea id={`ld-${tournamentId}-${f}`} className={inputCls} rows={3} maxLength={LISTING_DETAIL_LIMITS[f]} value={value[f] ?? ''} onChange={(e) => setDraft({ ...value, [f]: e.target.value })} />
                ) : (
                  <TextInput id={`ld-${tournamentId}-${f}`} value={value[f] ?? ''} maxLength={LISTING_DETAIL_LIMITS[f]} placeholder={f === 'registrationLink' ? 'https://' : undefined} onChange={(v) => setDraft({ ...value, [f]: v })} />
                )}
                {errors[f] ? <p role="alert" className="text-small font-semibold text-ps-live">{errors[f]}</p> : null}
              </Field>
            ))}
            {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button small variant="primary" busy={busy} onClick={() => void save()}>Save</Button>
              <Button small onClick={() => { setOpen(false); setDraft(null); setErrors({}); }}>Cancel</Button>
            </div>
          </>
        ) : null}
      </LoadState>
    </div>
  );
}
