// The registration form's pure parts (client side, no zod): the four steps, which boxes belong to which step, the fee summary, the
// request body it sends and how it reads the answer. Tested on their own (tests/registration/form-logic.test.ts); the React island
// (src/components/registration/RegistrationForm.tsx) only draws. Nothing typed is ever put in the address or in browser storage.
import { EMPTY_PARTNER, chosenEvents, stepOfField, type FormEvent, type RegistrationFormValues } from './basics';
import {
  REGISTRATION_CLOSED_MESSAGES,
  REGISTRATION_ERROR_MESSAGES,
  REGISTRATION_FIELD_MESSAGES,
  REGISTRATION_HONEYPOT,
  checkRegistrationFields,
  clampElapsedMs,
  type RegistrationFieldCheck,
  type RegistrationFieldCode,
  type RegistrationItem,
  type RegistrationRequestBody,
  type RegistrationResponse,
} from './constants';

export * from './basics';

function checkValues(all: readonly FormEvent[], v: RegistrationFormValues): RegistrationFieldCheck {
  const chosen = chosenEvents(all, v);
  return checkRegistrationFields({
    events: chosen.map((e) => {
      const p = e.playersNeeded === 2 ? (v.partners[e.id] ?? EMPTY_PARTNER) : EMPTY_PARTNER;
      return { eventId: e.id, playersNeeded: e.playersNeeded, partnerName: p.name, partnerClub: p.club, partnerDistrict: p.district };
    }),
    player1Name: v.player1Name,
    club: v.club,
    district: v.district,
    phone: v.phone,
    email: v.email,
    // the box exists only when a chosen event has a fee: a reference typed before a fee event was unticked is not sent
    paymentReference: chosen.some((e) => e.feePaise !== null) ? v.paymentReference : '',
    consent: v.consent,
  });
}

/** The errors of the boxes of ONE step, in box order (empty = the step is fine). */
export function stepErrors(all: readonly FormEvent[], values: RegistrationFormValues, step: number): Record<string, RegistrationFieldCode> {
  const checked = checkValues(all, values);
  if (checked.ok) return {};
  return Object.fromEntries(Object.entries(checked.fieldErrors).filter(([key]) => stepOfField(key) === step));
}

/** Plain-English message per field from the shared codes. */
export function fieldMessages(codes: Record<string, RegistrationFieldCode>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, c] of Object.entries(codes)) out[k] = REGISTRATION_FIELD_MESSAGES[c] ?? REGISTRATION_FIELD_MESSAGES.invalid;
  return out;
}

// ------------------------------------------------------------------------------------------------------- the body and the answer

export type BuildResult = { ok: true; body: RegistrationRequestBody } | { ok: false; fieldErrors: Record<string, RegistrationFieldCode> };

/**
 * Checks the values with THE shared rules and builds the body. The phone is sent as typed (the server cleans it again); a blank
 * optional field is left out. A partner is never sent for a singles event.
 */
export function buildRegistrationBody(input: {
  events: readonly FormEvent[];
  values: RegistrationFormValues;
  consent: { id: string; version: string };
  idempotencyKey: string;
  token: string;
  honeypot: string;
  elapsedMs: number;
}): BuildResult {
  const checked = checkValues(input.events, input.values);
  if (!checked.ok) return checked;
  const c = checked.value;
  const body: RegistrationRequestBody = {
    events: c.events.map((e) => ({
      eventId: e.eventId,
      ...(e.partnerName ? { partnerName: e.partnerName } : {}),
      ...(e.partnerClub ? { partnerClub: e.partnerClub } : {}),
      ...(e.partnerDistrict ? { partnerDistrict: e.partnerDistrict } : {}),
    })),
    player1Name: c.player1Name,
    phone: input.values.phone.trim(),
    whatsappOk: input.values.whatsappOk,
    // the tick itself travels too: the server refuses a body without given: true (D-028, as the lead contract does)
    consent: { id: input.consent.id, version: input.consent.version, given: input.values.consent === true },
    idempotencyKey: input.idempotencyKey,
    token: input.token,
    elapsedMs: clampElapsedMs(input.elapsedMs),
  };
  if (c.club) body.club = c.club;
  if (c.district) body.district = c.district;
  if (c.email) body.email = c.email;
  if (c.paymentReference) body.paymentReference = c.paymentReference;
  if (input.honeypot !== '') (body as unknown as Record<string, unknown>)[REGISTRATION_HONEYPOT] = input.honeypot;
  return { ok: true, body };
}

export type ReadAnswer =
  | { kind: 'done'; ref: string; items: RegistrationItem[]; waLink: string | null }
  | { kind: 'fields'; message: string; fieldErrors: Record<string, string>; resetCheck: boolean }
  | { kind: 'problem'; message: string; waLink: string | null; resetCheck: boolean; newKey: boolean; correlationId: string | null };

const isItem = (i: unknown): i is RegistrationItem => {
  const o = i as Partial<RegistrationItem> | null;
  return typeof o?.eventId === 'string' && (o.feePaise === null || (Number.isInteger(o.feePaise) && (o.feePaise as number) > 0));
};

/**
 * What the form does with an answer. A spent Turnstile token is reset after every answer that reached the server. A refusal about one
 * of several events names it (`titles`: lower-case event id to title), and says that nothing was sent: the registration is all or nothing.
 */
export function readRegistrationAnswer(status: number, body: unknown, titles: Readonly<Record<string, string>> = {}): ReadAnswer {
  const r = body as RegistrationResponse | null;
  if (r && r.ok === true && typeof r.ref === 'string') {
    return { kind: 'done', ref: r.ref, items: Array.isArray(r.items) ? r.items.filter(isItem) : [], waLink: typeof r.waLink === 'string' ? r.waLink : null };
  }
  if (r && r.ok === false && typeof r.code === 'string') {
    const message = (r.code === 'closed' && r.reason ? REGISTRATION_CLOSED_MESSAGES[r.reason] : undefined) ?? REGISTRATION_ERROR_MESSAGES[r.code] ?? REGISTRATION_ERROR_MESSAGES.server;
    if (r.code === 'validation' && r.fieldErrors) return { kind: 'fields', message, fieldErrors: fieldMessages(r.fieldErrors), resetCheck: true };
    // a reason (the last day has passed) is about the whole tournament, so there is no other event left to send
    const title = typeof r.eventId === 'string' && !r.reason ? titles[r.eventId.toLowerCase()] : undefined;
    const several = title !== undefined && Object.keys(titles).length > 1;
    return {
      kind: 'problem',
      message: several ? `${title}: ${message} Nothing was sent. Go back, untick this event and send the others.` : message,
      waLink: typeof r.waLink === 'string' ? r.waLink : null,
      resetCheck: true,
      newKey: r.code === 'duplicate',
      correlationId: typeof r.correlationId === 'string' ? r.correlationId : null,
    };
  }
  return { kind: 'problem', message: status >= 500 ? REGISTRATION_ERROR_MESSAGES.server : REGISTRATION_ERROR_MESSAGES.validation, waLink: null, resetCheck: true, newKey: false, correlationId: null };
}
