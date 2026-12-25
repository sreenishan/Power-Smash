// The organizer's own listing details shown on an approved tournament's page (D-141): organizer or association, categories, age
// groups, entry fee, how to register and the registration link. PURE: shared by both admin stores, the Approve step, the owner's
// edit and the tests; the SQL in admin_set_tournament_listing_details (0031) checks the same rules again.
//  - Contact details are never published from free text (D-029): a field that holds a phone number (9 or more digits in one run,
//    however they are spaced; a date like 15-01-2027 has 8 and is fine), an email address (also written with [at]) or a web
//    address is HELD BACK, not cleaned up, and named in `held`, so the owner sees it in the
//    Inbox and can edit it. The release build's privacy scan would refuse a page with a phone number anyway; this stops it earlier.
//  - The registration link must be a plain https address (no user name or password, no spaces); anything else is held back.
//  - Lengths follow the form's limits (src/lib/contracts/lead-constants.ts); control characters are refused.

export const LISTING_DETAIL_FIELDS = ['organization', 'categories', 'ageGroups', 'entryFee', 'registrationDetails', 'registrationLink'] as const;
export type ListingDetailField = (typeof LISTING_DETAIL_FIELDS)[number];
export type ListingDetails = Record<ListingDetailField, string | null>;
export type HeldReason = 'phone' | 'email' | 'link' | 'bad_link' | 'too_long' | 'bad_text' | 'no_consent';

export const LISTING_DETAIL_LIMITS: Readonly<Record<ListingDetailField, number>> = {
  organization: 120,
  categories: 600,
  ageGroups: 200,
  entryFee: 800,
  registrationDetails: 800,
  registrationLink: 300,
};

export const LISTING_DETAIL_LABELS: Readonly<Record<ListingDetailField, string>> = {
  organization: 'Organizer or association',
  categories: 'Categories',
  ageGroups: 'Age groups',
  entryFee: 'Entry fee',
  registrationDetails: 'How to register',
  registrationLink: 'Registration link',
};

export const HELD_REASON_TEXT: Readonly<Record<HeldReason, string>> = {
  phone: 'it has a phone number',
  email: 'it has an email address',
  link: 'it has a web address (put links in Registration link)',
  bad_link: 'the link is not a plain https:// address',
  too_long: 'it is too long',
  bad_text: 'it has characters we cannot show',
  no_consent: 'the organizer did not tick "show publicly" (you can add it yourself if they agree)',
};

export function emptyListingDetails(): ListingDetails {
  return { organization: null, categories: null, ageGroups: null, entryFee: null, registrationDetails: null, registrationLink: null };
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+|[A-Za-z0-9._%+-]+\s*[[({<]\s*at\s*[\])}>]/i;
const WEB = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(com|in|org|net|co|info|me|io|app|link|ly)\b/i;

/** True when the text holds a phone-like number: 9 or more digits (of any script) in one run once spaces, dots, dashes and brackets
 *  are removed ("98765 43210", "+91-98765-43210", "0424 2251234"). The release build's privacy scan (scripts/lib/privacy-rules.ts)
 *  is the final check; this one is a little stricter so nothing reaches it. */
export function hasPhoneNumber(text: string): boolean {
  // a digit of any script (Tamil, Devanagari, full-width...) counts as a digit
  const ascii = text.replace(/\p{Nd}/gu, (d) => (/[0-9]/.test(d) ? d : '0'));
  const runs = ascii.match(/[+\d(][\d\s.\-()]{5,}\d/g) ?? [];
  return runs.some((r) => r.replace(/\D/g, '').length >= 9);
}

/** Text from the form: a string, or a list (the form's comma lists) joined with ", ". Empty becomes null. */
export function detailText(value: unknown): string | null {
  if (Array.isArray(value)) {
    const parts = value.filter((v): v is string => typeof v === 'string').map((v) => v.replace(/\s+/g, ' ').trim()).filter((v) => v !== '');
    return parts.length ? parts.join(', ') : null;
  }
  if (typeof value !== 'string') return null;
  const t = value.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return t === '' ? null : t;
}

/** The registration link, or a reason it cannot be shown. */
export function checkRegistrationLink(text: string): { ok: true; value: string } | { ok: false; reason: HeldReason } {
  if (/\s/.test(text) || text.length > LISTING_DETAIL_LIMITS.registrationLink) return { ok: false, reason: 'bad_link' };
  let u: URL;
  try {
    u = new URL(text);
  } catch {
    return { ok: false, reason: 'bad_link' };
  }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') || u.hostname.endsWith('.local') || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) {
    return { ok: false, reason: 'bad_link' };
  }
  return { ok: true, value: u.toString() };
}

/** Why one free-text field may not be shown, or null when it may. */
export function heldReason(field: Exclude<ListingDetailField, 'registrationLink'>, text: string): HeldReason | null {
  if (CONTROL.test(text)) return 'bad_text';
  if (text.length > LISTING_DETAIL_LIMITS[field]) return 'too_long';
  if (EMAIL.test(text)) return 'email';
  if (hasPhoneNumber(text)) return 'phone';
  if (WEB.test(text)) return 'link';
  return null;
}

export interface CheckedListingDetails {
  /** What may be shown: every held-back field is null here. */
  details: ListingDetails;
  /** The fields left out and why, in form order. */
  held: Array<{ field: ListingDetailField; reason: HeldReason }>;
}

/** Checks every field: the organizer's form payload on Approve, or the owner's edit. */
export function checkListingDetails(input: Partial<Record<ListingDetailField, unknown>>): CheckedListingDetails {
  const details = emptyListingDetails();
  const held: CheckedListingDetails['held'] = [];
  for (const field of LISTING_DETAIL_FIELDS) {
    const text = detailText(input[field]);
    if (text === null) continue;
    if (field === 'registrationLink') {
      const c = checkRegistrationLink(text);
      if (c.ok) details.registrationLink = c.value;
      else held.push({ field, reason: c.reason });
      continue;
    }
    const why = heldReason(field, text);
    if (why) held.push({ field, reason: why });
    else details[field] = text;
  }
  return { details, held };
}

/** The owner's edit: the checked details, or one plain message per refused field (for the form). */
export function validateListingEdit(input: Partial<Record<ListingDetailField, unknown>>): { ok: true; details: ListingDetails } | { ok: false; fieldErrors: Partial<Record<ListingDetailField, string>> } {
  const c = checkListingDetails(input);
  if (c.held.length === 0) return { ok: true, details: c.details };
  const fieldErrors: Partial<Record<ListingDetailField, string>> = {};
  for (const h of c.held) fieldErrors[h.field] = `This cannot be shown because ${HELD_REASON_TEXT[h.reason]}.`;
  return { ok: false, fieldErrors };
}

/** "How to register was not shown because it has a phone number." for the Inbox. */
export function heldText(h: { field: ListingDetailField; reason: HeldReason }): string {
  return `${LISTING_DETAIL_LABELS[h.field]} was not shown because ${HELD_REASON_TEXT[h.reason]}.`;
}

/** True when nothing is set (no details card on the page). */
export function isEmptyListingDetails(d: ListingDetails): boolean {
  return LISTING_DETAIL_FIELDS.every((f) => d[f] === null);
}
