// The two database calls of /api/register, over the SECURITY DEFINER RPCs of migration 0038 (service_role, secret key):
// registration_lookup_group and registration_submit_group. One registration is one to six events of ONE tournament, stored all or
// nothing under one code (PSG-...); a single event is a group of one. Nothing else: the endpoint never reads or writes the
// registrations table directly. The interface lets tests use a fake.
import type { SupabaseRest } from '../supabase/rest';
import { makeRefCode } from '../leads/ref';
import type { CleanRegistrationFields } from './constants';

/** One stored event of a group. The category and age group are public facts for the owner alert; the event's own ref stays here. */
export interface StoredItem {
  eventId: string;
  feePaise: number | null;
  category: string | null;
  ageGroup: string | null;
}
export interface StoredGroup {
  /** The one code of the registration (PSG-...). */
  ref: string;
  items: StoredItem[];
  /** Integer paise, or null when an event has no fee set. */
  totalPaise: number | null;
}

export type LookupOutcome = { outcome: 'none' } | ({ outcome: 'same' } & StoredGroup) | { outcome: 'different' };

/** Why an event is closed, when the database says so. */
export type ClosedReason = 'deadline_passed' | 'tournament_over';
type EventRefusal = 'closed' | 'full' | 'already_registered' | 'partner_required' | 'partner_not_allowed';

export type SubmitGroupOutcome =
  | ({ outcome: 'created' | 'replay' } & StoredGroup)
  /** eventId: the event the refusal is about; null when the whole feature is switched off. Nothing was stored for any event. */
  | { outcome: EventRefusal; eventId: string | null; reason: ClosedReason | null }
  | { outcome: 'conflict' | 'ref_taken' };

/** What the handler gives the store: the cleaned fields, the codes and the notice as shown. */
export interface SubmitGroupRecord extends CleanRegistrationFields {
  /** PSG-... */
  ref: string;
  /** PSR-..., one per event, in the order of `events` (the owner's list shows them; the visitor sees only `ref`). */
  eventRefs: string[];
  idempotencyKey: string;
  whatsappOk: boolean;
  consentId: string;
  consentVersion: string;
  consentText: string;
  ipHash: string | null;
}

export interface RegistrationStore {
  lookup(idempotencyKey: string, eventIds: readonly string[], phone: string): Promise<LookupOutcome>;
  submit(record: SubmitGroupRecord): Promise<SubmitGroupOutcome>;
}

const EVENT_REFUSALS: ReadonlySet<unknown> = new Set<EventRefusal>(['closed', 'full', 'already_registered', 'partner_required', 'partner_not_allowed']);
const CLOSED_REASONS: ReadonlySet<unknown> = new Set<ClosedReason>(['deadline_passed', 'tournament_over']);
const bad = (name: string): Error => new Error(`${name}: unexpected answer`);
const isPaise = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0;

function parseGroup(o: Record<string, unknown>, name: string): StoredGroup {
  if (typeof o.groupRef !== 'string' || !Array.isArray(o.items) || o.items.length === 0) throw bad(name);
  const items = o.items.map((x): StoredItem => {
    const i = x as Record<string, unknown> | null;
    if (typeof i?.eventId !== 'string') throw bad(name);
    return {
      eventId: i.eventId,
      feePaise: isPaise(i.feePaise) ? i.feePaise : null,
      category: typeof i.category === 'string' && /^[A-Z]{2}$/.test(i.category) ? i.category : null,
      ageGroup: typeof i.ageGroup === 'string' && /^[A-Za-z0-9_+]{1,20}$/.test(i.ageGroup) ? i.ageGroup : null,
    };
  });
  return { ref: o.groupRef, items, totalPaise: isPaise(o.totalPaise) ? o.totalPaise : null };
}

/** Reads the RPC answer defensively: anything unexpected is an error (the handler answers `degraded`), never a guessed success. */
export function parseSubmitOutcome(raw: unknown): SubmitGroupOutcome {
  const name = 'registration_submit_group';
  const o = raw as Record<string, unknown> | null;
  if (o?.outcome === 'created' || o?.outcome === 'replay') return { outcome: o.outcome, ...parseGroup(o, name) };
  if (o?.outcome === 'conflict' || o?.outcome === 'ref_taken') return { outcome: o.outcome };
  if (EVENT_REFUSALS.has(o?.outcome)) {
    return { outcome: o?.outcome as EventRefusal, eventId: typeof o?.eventId === 'string' ? o.eventId : null, reason: CLOSED_REASONS.has(o?.reason) ? (o?.reason as ClosedReason) : null };
  }
  throw bad(name);
}

export function parseLookupOutcome(raw: unknown): LookupOutcome {
  const name = 'registration_lookup_group';
  const o = raw as Record<string, unknown> | null;
  if (o?.outcome === 'none' || o?.outcome === 'different') return { outcome: o.outcome };
  if (o?.outcome === 'same') return { outcome: 'same', ...parseGroup(o, name) };
  throw bad(name);
}

/** The request of registration_submit_group (0038): every key present, null for what was left empty. */
export function submitGroupRequest(r: SubmitGroupRecord): Record<string, unknown> {
  return {
    groupRef: r.ref,
    idempotencyKey: r.idempotencyKey,
    items: r.events.map((e, i) => ({ eventId: e.eventId, ref: r.eventRefs[i], partnerName: e.partnerName, partnerClub: e.partnerClub, partnerDistrict: e.partnerDistrict })),
    playerName: r.player1Name,
    club: r.club,
    district: r.district,
    phone: r.phone,
    email: r.email,
    whatsappOk: r.whatsappOk,
    paymentReference: r.paymentReference,
    consentId: r.consentId,
    consentVersion: r.consentVersion,
    consentText: r.consentText,
    ipHash: r.ipHash,
  };
}

export function createRegistrationStore(db: SupabaseRest): RegistrationStore {
  return {
    lookup: async (idempotencyKey, eventIds, phone) => parseLookupOutcome(await db.rpc('registration_lookup_group', { p_key: idempotencyKey, p_events: eventIds, p_phone: phone })),
    submit: async (record) => parseSubmitOutcome(await db.rpc('registration_submit_group', { p_request: submitGroupRequest(record) })),
  };
}

/** PSR-<IST year>-<6 characters>: one event of a registration (the lead reference generator with its own prefix). */
export function makeRegistrationRef(now: Date, randomBytes: (n: number) => Uint8Array): string {
  return `PSR-${makeRefCode(now, randomBytes).slice(3)}`;
}

/** PSG-<IST year>-<6 characters>: the one code of a registration, whatever the number of events. */
export function makeGroupRef(now: Date, randomBytes: (n: number) => Uint8Array): string {
  return `PSG-${makeRefCode(now, randomBytes).slice(3)}`;
}
