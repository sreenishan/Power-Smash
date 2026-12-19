// One-step Approve or Reject for an organizer's tournament listing (D-137, simplifies D-103). The owner asked for "one tick":
//  - Approve = add the submission to the tournament list (D-103, admin_add_submitted_tournament) + approve it (admin_decide_tournament,
//    'promote') + mark the enquiry Won. Each step is the existing audited store call, in that order; a step that was already done
//    (added earlier, enquiry already Won) is skipped, so pressing Approve again after a half-finished run completes it.
//  - Reject = mark the enquiry Lost ("Tournament not approved"), and reject the tournament too if it had been added earlier.
// Nothing here talks to the database directly; both stores (memory for preview and tests, Supabase for real) run the same steps.
// The website update request after an approval is made by the HTTP handler (handler.ts), like an emergency hide.
import type { Actor, AdminStore, StoreResult } from './types';
import { failResult, okResult } from './types';

export type SubmissionDecision = 'approve' | 'reject';

export interface SubmissionDecisionResult {
  decision: SubmissionDecision;
  /** The tournament created or already linked to the enquiry; null when rejected before it was ever added. */
  tournamentId: string | null;
  /** False when the place given is not recognised as Tamil Nadu: the tournament is approved but stays off the site (D-018). */
  shownOnSite: boolean;
  /** The enquiry's status could not be moved (it was closed earlier); the tournament decision still stands. */
  leadUnchanged: boolean;
  /** Set by the HTTP handler after an approval: whether the website update was requested. */
  deploy?: 'requested' | 'failed' | 'not_configured';
}

export const REJECT_REASON = 'Tournament not approved';

type Steps = Pick<AdminStore, 'previewSubmission' | 'addSubmission' | 'decideTournament' | 'updateLead'>;

export async function decideSubmission(store: Steps, actor: Actor, input: { leadId: string; decision: SubmissionDecision }): Promise<StoreResult<SubmissionDecisionResult>> {
  const p = await store.previewSubmission({ leadId: input.leadId });
  if (!p.ok) return p;
  const preview = p.data;
  let tournamentId = preview.addedAs?.tournamentId ?? null;

  if (input.decision === 'reject') {
    if (tournamentId) {
      const d = await store.decideTournament(actor, { id: tournamentId, decision: 'reject', reason: `Organizer submission ${preview.refCode} rejected by owner` });
      if (!d.ok) return d;
    }
    const l = await store.updateLead(actor, { id: input.leadId, to: 'lost', lostReason: REJECT_REASON });
    if (!l.ok && tournamentId === null) return l;
    return okResult({ decision: 'reject', tournamentId, shownOnSite: false, leadUnchanged: !l.ok });
  }

  if (tournamentId === null) {
    if (!preview.record || preview.problem) return failResult('INVALID', { form: preview.problem ?? 'This listing has no usable tournament name, so it cannot be added.' });
    const a = await store.addSubmission(actor, { leadId: input.leadId, reason: `Organizer submission ${preview.refCode} approved by owner` });
    if (!a.ok) return a;
    tournamentId = a.data.tournamentId;
  }
  const d = await store.decideTournament(actor, { id: tournamentId, decision: 'promote', reason: `Organizer submission ${preview.refCode} approved by owner` });
  if (!d.ok) return d;
  const l = await store.updateLead(actor, { id: input.leadId, to: 'won' });
  // where it is: the tournament's stored region when it was added earlier (the owner may have corrected it, D-138), else the computed one
  const region = preview.addedAs?.region ?? preview.record?.region;
  return okResult({ decision: 'approve', tournamentId, shownOnSite: region === 'tamil_nadu', leadUnchanged: !l.ok });
}
