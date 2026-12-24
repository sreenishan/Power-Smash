// The tournament's own rules and its registration deadline (0037): the owner writes them once per tournament and the public tournament
// page shows them. PURE: shared by both admin stores, the admin form and the public pages; admin_set_tournament_rules checks the same
// rules again.
//  - The rules are plain text, 1 to 3000 characters. The same text guard as the listing details (listing-details.ts, D-029): no phone
//    number, no email or web address, no control characters. Text that breaks it is refused with the reason, never cleaned up.
//  - The deadline is a calendar day in India (YYYY-MM-DD) and is INCLUSIVE: registration closes when that day ends.
import { isIsoDate } from '../dates';
import { detailText, HELD_REASON_TEXT, hasPhoneNumber, heldReason, type HeldReason } from './listing-details';

export interface TournamentRules {
  rulesText: string | null;
  /** YYYY-MM-DD, the last day to register (India time). */
  registrationDeadline: string | null;
}

export const TOURNAMENT_RULES_FIELDS = ['rulesText', 'registrationDeadline'] as const;
export type TournamentRulesField = (typeof TOURNAMENT_RULES_FIELDS)[number];

export const TOURNAMENT_RULES_LIMITS = { rulesText: 3000 } as const;

export const TOURNAMENT_RULES_LABELS: Readonly<Record<TournamentRulesField, string>> = {
  rulesText: 'Tournament rules',
  registrationDeadline: 'Last day to register',
};

export function emptyTournamentRules(): TournamentRules {
  return { rulesText: null, registrationDeadline: null };
}

// heldReason reads one short field (up to 800 characters), so a long text is read in overlapping pieces cut between words
const PIECE = 700;
const OVERLAP = 150;

function pieces(text: string): string[] {
  const words = text.split(/(?<=\s)/);
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    let piece = '';
    let j = i;
    while (j < words.length && (piece === '' || piece.length + words[j]!.length <= PIECE)) piece += words[j++];
    out.push(piece);
    if (j >= words.length) break;
    // step back over the last words so something split by the cut ("name [at] site") is still read whole
    let back = 0;
    let next = j;
    while (next - 1 > i && back + words[next - 1]!.length <= OVERLAP) back += words[--next]!.length;
    i = next;
  }
  return out;
}

/** Why the rules text may not be shown, or null when it may. */
export function rulesTextProblem(text: string): HeldReason | null {
  if ([...text].length > TOURNAMENT_RULES_LIMITS.rulesText) return 'too_long';
  if (hasPhoneNumber(text)) return 'phone';
  for (const p of pieces(text)) {
    const why = heldReason('registrationDetails', p);
    // only one unbroken word can make a piece too long: nothing a page can show
    if (why) return why === 'too_long' ? 'bad_text' : why;
  }
  return null;
}

/** The checked rules, or one plain message per refused field (for the form). Empty text clears a field. */
export function validateTournamentRules(input: { rulesText?: string | null; registrationDeadline?: string | null }): { ok: true; rules: TournamentRules } | { ok: false; fieldErrors: Partial<Record<TournamentRulesField, string>> } {
  const rulesText = detailText(input.rulesText);
  const registrationDeadline = input.registrationDeadline?.trim() || null;
  const fieldErrors: Partial<Record<TournamentRulesField, string>> = {};
  if (rulesText !== null) {
    const why = rulesTextProblem(rulesText);
    if (why === 'too_long') fieldErrors.rulesText = `The rules must be ${TOURNAMENT_RULES_LIMITS.rulesText} characters or fewer.`;
    else if (why === 'link') fieldErrors.rulesText = 'This cannot be shown because it has a web address.';
    else if (why) fieldErrors.rulesText = `This cannot be shown because ${HELD_REASON_TEXT[why]}.`;
  }
  // the same years as the SQL: anything else is a typing mistake
  if (registrationDeadline !== null && (!isIsoDate(registrationDeadline) || registrationDeadline < '2000-01-01' || registrationDeadline > '2100-12-31')) fieldErrors.registrationDeadline = 'The last day to register is not a real date.';
  return Object.keys(fieldErrors).length > 0 ? { ok: false, fieldErrors } : { ok: true, rules: { rulesText, registrationDeadline } };
}

/** True once the last day to register is over. `today` is the India calendar day (todayIst). No deadline = never over. */
export function registrationDeadlinePassed(deadline: string | null | undefined, today: string): boolean {
  return typeof deadline === 'string' && isIsoDate(deadline) && today > deadline;
}
