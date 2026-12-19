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
import { Badge, Button, LoadState, useAdmin, useAsync, useBusy } from '../ui';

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

function approvedText(o: Outcome): string {
  if (!o.shownOnSite) return 'Approved. It stays off the website because the place is not recognised as Tamil Nadu.';
  if (o.deploy === 'requested') return 'Approved. The website is updating: it shows on the tournament list in about 3 minutes.';
  return 'Approved. It shows on the tournament list after the next website update (press "Update the website").';
}

function Decide({ p, lead }: { p: SubmissionPreview; lead: InboxLead }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, run] = useBusy();
  const r = p.record;
  const approved = p.addedAs !== null && (lead.status === 'won' || lead.status === 'completed');
  const rejected = lead.status === 'lost';

  const decide = async (decision: SubmissionDecision) => {
    setErrors({});
    const res = await run(() => client.decideSubmission(actor, { leadId: lead.id, decision }));
    if (!res) return;
    if (check(res)) {
      notify(decision === 'approve' ? approvedText(res.data) : 'Rejected. Nothing goes on the website. You can reopen the enquiry with "Update".');
      bump();
    } else setErrors(res.errors ?? {});
  };

  if (approved) {
    return (
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone="good">Approved</Badge>
        <span className="text-small">On the tournament list.</span>
        <a href={hashFor('tournaments')} className="text-small font-semibold">Open Tournaments</a>
      </p>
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
      {r && r.region !== 'tamil_nadu' ? <p className="text-small">The place is not recognised as Tamil Nadu, so even if you approve it, it stays off the website.</p> : null}
      {p.dropped.length > 0 ? <p className="text-small text-fg-muted">Not taken (not usable): {p.dropped.map((f) => FIELD_WORDS[f]).join(', ')}. You can add it later with "Details" in Tournaments.</p> : null}
      {p.problem && !p.addedAs ? <p role="alert" className="font-semibold text-ps-live">{p.problem}</p> : null}
      {errors.form ? <p role="alert" className="font-semibold text-ps-live">{errors.form}</p> : null}
      {rejected ? <p className="text-small"><Badge tone="warn">Rejected</Badge> To change your mind, reopen the enquiry with "Update", then approve.</p> : (
        <div className="flex flex-wrap gap-2">
          <Button small variant="primary" busy={busy} disabled={(!r || p.problem !== null) && !p.addedAs} onClick={() => void decide('approve')}>Approve</Button>
          <Button small busy={busy} onClick={() => void decide('reject')}>Reject</Button>
        </div>
      )}
    </div>
  );
}
