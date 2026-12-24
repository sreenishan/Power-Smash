// Registration rules shared by the browser form and the /api/register function (D-111). NO zod here, so the form can import this
// file without shipping the validation library (the zod contract is ./contract.ts, server and tests only). A change here is a change
// on both sides; tests/registration/parity.test.ts keeps them in step.
//
// What a registration is: one to six events of ONE tournament, the player's name AS TYPED and a partner's name per doubles event,
// optional clubs and districts, a contact phone and an optional email (all private, never public from here), the notice id and version
// the person saw, and one optional payment reference (a UPI or bank transaction reference). There is NO age field:
// a self-claimed age is never trusted (D-012). Nothing is charged on the site; card and UPI credentials are never asked for.
import { LABEL_CHARS_RE, MIN_FILL_MS, clampElapsedMs, ELAPSED_MS_MAX, NAME_CHARS_RE } from '../contracts/lead-constants';
import { heldReason } from '../contracts/listing-details';
import { REGISTRATION_LIMITS, partnerKey, type RegistrationItem } from './basics';
import { cleanText, normaliseEmail, normalisePhone, type TextIssue } from '../security/text';

export { MIN_FILL_MS, clampElapsedMs, ELAPSED_MS_MAX };
// what the form needs before anybody touches it lives in basics.ts (page weight)
export { REGISTRATION_ENDPOINT, REGISTRATION_HONEYPOT, REGISTRATION_LIMITS, partnerKey, type PartnerPart, type RegistrationItem } from './basics';

/** A person's name: the same characters the lead forms accept (letters of any script, digits, space and . , ' ( ) -). */
export const REGISTRATION_NAME_RE = NAME_CHARS_RE;

/** Machine codes in `{ ok: false, code }`. */
export const REGISTRATION_ERROR_CODES = [
  'closed', // [409] registration is switched off, or an event does not take registrations now (closed, past its last day)
  'validation', // [400/413/415/422] see fieldErrors
  'turnstile', // [403] the spam check failed, expired or was missing
  'rate_limited', // [429] too many tries, or sent too fast
  'duplicate', // [409] the idempotencyKey was used for a different registration
  'already_registered', // [409] this player is already registered for one of the events from this phone
  'full', // [409] an event has no places left
  'degraded', // [503] we could not store it: message us on WhatsApp
  'server', // [500] unexpected error
] as const;
export type RegistrationErrorCode = (typeof REGISTRATION_ERROR_CODES)[number];

export const REGISTRATION_ERROR_STATUS: Record<RegistrationErrorCode, number> = {
  closed: 409,
  validation: 422,
  turnstile: 403,
  rate_limited: 429,
  duplicate: 409,
  already_registered: 409,
  full: 409,
  degraded: 503,
  server: 500,
};

export const REGISTRATION_ERROR_MESSAGES: Record<RegistrationErrorCode, string> = {
  closed: 'Registration for this event is not open on the website right now.',
  validation: 'Some details need fixing. Please check the highlighted boxes.',
  turnstile: 'The spam check did not pass. Please try the check again.',
  rate_limited: 'Too many tries. Please wait a few minutes and try again.',
  duplicate: 'This registration was already sent. Please refresh the page and try again.',
  already_registered: 'This player is already registered for this event from this phone number.',
  full: 'Sorry, this event has no places left.',
  degraded: 'We could not save your registration just now. Please message us on WhatsApp so it is not lost.',
  server: 'Something went wrong on our side. Please try again later or message us on WhatsApp.',
};

/** A closed event with a known reason gets the clearer sentence (0038: closed carries deadline_passed or tournament_over). */
export const REGISTRATION_CLOSED_MESSAGES = {
  deadline_passed: 'The last day to register has passed.',
  tournament_over: 'This tournament is over, so it does not take registrations any more.',
} as const;
export type RegistrationClosedReason = keyof typeof REGISTRATION_CLOSED_MESSAGES;

/** Per-field codes in `fieldErrors`. */
export const REGISTRATION_FIELD_CODES = [
  'required',
  'too_short',
  'too_long',
  'invalid',
  'invalid_phone',
  'invalid_email',
  'invalid_reference',
  'card_not_allowed',
  'partner_required',
  'partner_not_allowed',
  'consent_required',
  'invalid_text',
  'events_required',
  'too_many_events',
] as const;
export type RegistrationFieldCode = (typeof REGISTRATION_FIELD_CODES)[number];

export const REGISTRATION_FIELD_MESSAGES: Record<RegistrationFieldCode, string> = {
  required: 'Please fill this in.',
  too_short: 'This is too short.',
  too_long: 'This is too long. Please shorten it.',
  invalid: 'Please use letters, spaces and . , \' ( ) - only.',
  invalid_phone: 'Please enter a valid mobile number with 10 digits.',
  invalid_email: 'Please enter a valid email address, or leave it empty.',
  invalid_reference: 'The payment reference is 8 to 30 letters and digits, for example the 12-digit UPI reference. Leave it empty if you have not paid yet.',
  card_not_allowed: 'This looks like a card number. Never type card details here: we only need the payment reference.',
  partner_required: 'This is a doubles event: please give your partner\'s name too (a different name).',
  partner_not_allowed: 'This is a singles event: leave the partner\'s name empty.',
  consent_required: 'Please tick this to continue.',
  invalid_text: 'Please write only the name here: no phone number, email or web address.',
  events_required: 'Please choose at least one event.',
  too_many_events: `Please choose at most ${REGISTRATION_LIMITS.events.max} events. Send a second registration for the others.`,
};

/** Singles categories take one player, doubles two (the same rule as admin_add_entry and registration_submit in SQL). */
export const SINGLES_CATEGORIES = ['MS', 'WS', 'BS', 'GS'] as const;
export function playersForCategory(category: string): 1 | 2 {
  return (SINGLES_CATEGORIES as readonly string[]).includes(category) ? 1 : 2;
}

// ---------------------------------------------------------------------------------------------------------------
// Payment reference: a UPI or bank transaction reference (UTR). Spaces and hyphens are removed, letters are made capital; then it must
// be 8 to 30 letters and digits. 13 to 19 digits that pass the Luhn check look like a CARD NUMBER and are refused, so a card number
// typed by mistake is never stored or sent (the same rule is app.registration_card_like in SQL).
// ---------------------------------------------------------------------------------------------------------------
const PAYMENT_REF_RE = /^[A-Z0-9]{8,30}$/;

export function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

export function looksLikeCardNumber(value: string): boolean {
  const digits = value.replace(/[\s-]/g, '');
  return /^\d{13,19}$/.test(digits) && luhnValid(digits);
}

export type PaymentReferenceCheck = { ok: true; value: string | null } | { ok: false; code: 'invalid_reference' | 'card_not_allowed' };

/** Blank = no reference (null). Otherwise the cleaned reference, or why it is refused. */
/** Words that mean someone is typing a secret, not a reference: such text is refused whole, never cleaned and stored. */
const SECRET_WORDS = /\b(?:m?pin|password|passcode|otp|cvv|cvc|expiry)\b/i;

export function normalisePaymentReference(raw: string | null | undefined): PaymentReferenceCheck {
  const typed = (raw ?? '').normalize('NFKC');
  const s = typed.replace(/[\s-]/g, '').toUpperCase();
  if (s === '') return { ok: true, value: null };
  if (looksLikeCardNumber(s)) return { ok: false, code: 'card_not_allowed' };
  if (SECRET_WORDS.test(typed)) return { ok: false, code: 'invalid_reference' };
  // a transaction reference is mostly digits (a UPI reference is 12): at least 6 digits, the same rule as the SQL check (0020)
  if (!PAYMENT_REF_RE.test(s) || s.replace(/\D/g, '').length < 6) return { ok: false, code: 'invalid_reference' };
  return { ok: true, value: s };
}

/** Name key used for "is this the same player?" (lower case, single spaces); mirrors event_registrations.player_key in SQL. */
export function playerNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** The one code a visitor gets for all events of a registration: PSG-<IST year>-<6 characters> (group_ref in 0038). */
export const REGISTRATION_GROUP_REF_PATTERN = /^PSG-\d{4}-[0-9A-HJKMNP-TV-Z]{6}$/;

/** Reference shape of one event's row (the owner's list): PSR-<IST year>-<6 characters of Crockford base32 without I L O U>. */
export const REGISTRATION_REF_PATTERN = /^PSR-\d{4}-[0-9A-HJKMNP-TV-Z]{6}$/;

export interface RegistrationSuccessResponse {
  ok: true;
  /** The ONE code that covers every event of this registration. */
  ref: string;
  items: RegistrationItem[];
  /** The sum in integer paise, or null when at least one event has no fee set. */
  totalPaise: number | null;
  /** WhatsApp link quoting the reference (no personal data), absent when no number is configured. */
  waLink?: string;
  replay?: boolean;
}

export interface RegistrationErrorResponse {
  ok: false;
  code: RegistrationErrorCode;
  message: string;
  fieldErrors?: Record<string, RegistrationFieldCode>;
  waLink?: string;
  correlationId: string;
  /** The event the refusal is about (closed, full, already_registered), when the database named one. Nothing was stored for any event. */
  eventId?: string;
  /** closed only: why, when the database said so. */
  reason?: RegistrationClosedReason;
  retryAfterSec?: number;
  /** degraded only: the provisional reference quoted in the WhatsApp text (nothing was stored). */
  ref?: string;
}

export type RegistrationResponse = RegistrationSuccessResponse | RegistrationErrorResponse;

/** One chosen event in the request body; the partner boxes belong to a doubles event only. */
export interface RegistrationEventBody {
  eventId: string;
  partnerName?: string;
  partnerClub?: string;
  partnerDistrict?: string;
}

/** The request body the form sends (the server re-checks every field). */
export interface RegistrationRequestBody {
  events: RegistrationEventBody[];
  player1Name: string;
  club?: string;
  district?: string;
  phone: string;
  email?: string;
  whatsappOk?: boolean;
  paymentReference?: string;
  /** given is the tick box itself: the server stores consent only when it is exactly true. */
  consent: { id: string; version: string; given: boolean };
  idempotencyKey: string;
  token: string;
  website?: string;
  elapsedMs?: number;
}

const NAME_ISSUE: Record<TextIssue, RegistrationFieldCode> = {
  too_short: 'too_short',
  too_long: 'too_long',
  control_chars: 'invalid',
  url_not_allowed: 'invalid',
  formula_not_allowed: 'invalid',
  html_not_allowed: 'invalid',
  too_many_digits: 'invalid',
  invalid: 'invalid',
};

/** A player's name as the lead forms clean a name (cleanText with the name characters): the cleaned value, or why it is refused. */
export function cleanPlayerName(raw: string): { ok: true; value: string } | { ok: false; code: RegistrationFieldCode } {
  if (raw.trim() === '') return { ok: false, code: 'required' };
  const r = cleanText(raw, { min: REGISTRATION_LIMITS.name.min, max: REGISTRATION_LIMITS.name.max, pattern: REGISTRATION_NAME_RE });
  return r.ok ? r : { ok: false, code: NAME_ISSUE[r.issue] };
}

/** An optional club or district: null when blank, the cleaned one-line text, or why it is refused (0038 guards it like listing text). */
export function cleanPlaceText(raw: string, max: number): { ok: true; value: string | null } | { ok: false; code: RegistrationFieldCode } {
  if (raw.trim() === '') return { ok: true, value: null };
  const r = cleanText(raw, { min: 1, max, pattern: LABEL_CHARS_RE });
  if (!r.ok) return { ok: false, code: r.issue === 'too_long' ? 'too_long' : 'invalid_text' };
  return heldReason('organization', r.value) === null ? r : { ok: false, code: 'invalid_text' };
}

export interface RegistrationEventChoice {
  eventId: string;
  playersNeeded: 1 | 2;
  partnerName: string;
  partnerClub: string;
  partnerDistrict: string;
}

export interface RegistrationFieldValues {
  events: RegistrationEventChoice[];
  player1Name: string;
  club: string;
  district: string;
  phone: string;
  email: string;
  paymentReference: string;
  consent: boolean;
}

export interface CleanEventChoice {
  eventId: string;
  partnerName: string | null;
  partnerClub: string | null;
  partnerDistrict: string | null;
}

export interface CleanRegistrationFields {
  events: CleanEventChoice[];
  player1Name: string;
  club: string | null;
  district: string | null;
  phone: string;
  email: string | null;
  paymentReference: string | null;
}

export type RegistrationFieldCheck = { ok: true; value: CleanRegistrationFields } | { ok: false; fieldErrors: Record<string, RegistrationFieldCode> };

/**
 * THE field rules, run by the form before sending (and per step, form-logic.ts) and by the server after the shape check (one function,
 * so the two can never disagree). `playersNeeded` comes from the event's category (playersForCategory); the database checks it again.
 * The errors are in the order of the form's steps, so the first key is the first box to fix.
 */
export function checkRegistrationFields(v: RegistrationFieldValues): RegistrationFieldCheck {
  const errors: Record<string, RegistrationFieldCode> = {};
  if (v.events.length < REGISTRATION_LIMITS.events.min) errors.events = 'events_required';
  else if (v.events.length > REGISTRATION_LIMITS.events.max) errors.events = 'too_many_events';
  else if (new Set(v.events.map((e) => e.eventId)).size !== v.events.length) errors.events = 'invalid';

  const p1 = cleanPlayerName(v.player1Name);
  if (!p1.ok) errors.player1Name = p1.code;
  const place = (key: string, raw: string, max: number): string | null => {
    const r = cleanPlaceText(raw, max);
    if (r.ok) return r.value;
    errors[key] = r.code;
    return null;
  };
  const club = place('club', v.club, REGISTRATION_LIMITS.club.max);
  const district = place('district', v.district, REGISTRATION_LIMITS.district.max);

  const events = v.events.map((e): CleanEventChoice => {
    const nameKey = partnerKey('partnerName', e.eventId);
    if (e.playersNeeded === 1) {
      if ([e.partnerName, e.partnerClub, e.partnerDistrict].some((t) => t.trim() !== '')) errors[nameKey] = 'partner_not_allowed';
      return { eventId: e.eventId, partnerName: null, partnerClub: null, partnerDistrict: null };
    }
    let partnerName: string | null = null;
    const r = cleanPlayerName(e.partnerName);
    if (!r.ok) errors[nameKey] = r.code === 'required' ? 'partner_required' : r.code;
    else if (p1.ok && playerNameKey(r.value) === playerNameKey(p1.value)) errors[nameKey] = 'partner_required';
    else partnerName = r.value;
    return {
      eventId: e.eventId,
      partnerName,
      partnerClub: place(partnerKey('partnerClub', e.eventId), e.partnerClub, REGISTRATION_LIMITS.club.max),
      partnerDistrict: place(partnerKey('partnerDistrict', e.eventId), e.partnerDistrict, REGISTRATION_LIMITS.district.max),
    };
  });

  const phone = v.phone.trim() === '' ? null : normalisePhone(v.phone);
  if (v.phone.trim() === '') errors.phone = 'required';
  else if (phone === null) errors.phone = 'invalid_phone';
  const email = v.email.trim() === '' ? null : normaliseEmail(v.email);
  if (v.email.trim() !== '' && email === null) errors.email = 'invalid_email';
  const ref = normalisePaymentReference(v.paymentReference);
  if (!ref.ok) errors.paymentReference = ref.code;
  if (v.consent !== true) errors.consent = 'consent_required';
  if (Object.keys(errors).length > 0 || !p1.ok || phone === null || !ref.ok) return { ok: false, fieldErrors: errors };
  return { ok: true, value: { events, player1Name: p1.value, club, district, phone, email, paymentReference: ref.value } };
}
