// The light part of the registration form: what the page needs before anybody touches the form (types, the steps, the fee words, the
// closing date). The rules themselves are in constants.ts and form-logic.ts, which re-export this file; the browser loads those two with
// the later steps on the first touch, so the page stays inside its script budget. Keep the text checks out of this file. PURE.
import { istToday } from '../contracts/lead-constants';
import { formatInr } from '../money';
import { waShareLink } from '../whatsapp';

export const REGISTRATION_ENDPOINT = '/api/register';
/** Field limits in Unicode code points: the form's `maxlength` and the checks in constants.ts use the same numbers. */
export const REGISTRATION_LIMITS = {
  /** Events in one registration (the same limit as registration_submit_group, 0038). */
  events: { min: 1, max: 6 },
  name: { min: 2, max: 80 },
  club: { max: 120 },
  district: { max: 60 },
  email: { max: 254 },
  paymentReference: { min: 8, max: 30 },
  turnstileToken: { max: 2048 },
  /** JSON body cap in bytes: six doubles events with full-length names, clubs and districts in a three-byte script still fit. */
  bodyBytes: 12 * 1024,
} as const;
/** The name of the honeypot input (must stay empty; the same trick as the lead forms). */
export const REGISTRATION_HONEYPOT = 'website';

export type PartnerPart = 'partnerName' | 'partnerClub' | 'partnerDistrict';
/** The error key of a partner box: each doubles event has its own. */
export const partnerKey = (part: PartnerPart, eventId: string): string => `${part}:${eventId}`;

/** One event of a stored registration, as the server answers it (the fee is the database's, not the page's). */
export interface RegistrationItem {
  eventId: string;
  /** Integer paise, or null when the owner set no fee (then "the organizer will tell you"; never "free"). */
  feePaise: number | null;
}

/** An event the form offers (public facts of the page model; the server decides again). */
export interface FormEvent {
  id: string;
  title: string;
  playersNeeded: 1 | 2;
  /** Integer paise, or null when the owner set no fee. */
  feePaise: number | null;
}

export interface PartnerValues {
  name: string;
  club: string;
  district: string;
}
export const EMPTY_PARTNER: PartnerValues = { name: '', club: '', district: '' };

export interface RegistrationFormValues {
  /** Ids of the ticked events. */
  events: string[];
  player1Name: string;
  club: string;
  district: string;
  /** Per event id. Kept when an event is unticked, so ticking it again brings the partner back; only ticked events are sent. */
  partners: Record<string, PartnerValues>;
  phone: string;
  whatsappOk: boolean;
  email: string;
  paymentReference: string;
  consent: boolean;
}

export function emptyRegistrationValues(preselected: string | null = null): RegistrationFormValues {
  return { events: preselected ? [preselected] : [], player1Name: '', club: '', district: '', partners: {}, phone: '', whatsappOk: false, email: '', paymentReference: '', consent: false };
}

// ------------------------------------------------------------------------------------------------------------- the steps

export const REGISTRATION_STEPS = ['Choose events', 'Players', 'Contact', 'Check and send'] as const;
export const LAST_STEP = REGISTRATION_STEPS.length - 1;

/** Which step holds the box of an error key (a server error for a box jumps back to its step). */
export function stepOfField(key: string): number {
  if (key === 'events') return 0;
  if (key === 'player1Name' || key === 'club' || key === 'district' || key.startsWith('partner')) return 1;
  if (key === 'phone' || key === 'email') return 2;
  return LAST_STEP;
}

/** The ticked events in the order of the page (not the order of ticking). */
export function chosenEvents(all: readonly FormEvent[], values: Pick<RegistrationFormValues, 'events'>): FormEvent[] {
  return all.filter((e) => values.events.includes(e.id));
}

// --------------------------------------------------------------------------------------------------------------- the fee

/** Said wherever an event has no fee set: missing information is never called free. */
export const FEE_UNKNOWN_TEXT = 'The organizer will tell you';
export const feeText = (paise: number | null): string => (paise === null ? FEE_UNKNOWN_TEXT : formatInr(paise, { trimZeroPaise: true }));

export interface FeeSummary {
  rows: Array<{ id: string; title: string; fee: string }>;
  total: string;
  /** At least one chosen event has a fee (the payment details and the reference box are shown). */
  hasFee: boolean;
}

/** One row per event and the total. With an unset fee among them the total names the known part and says the rest is still to come. */
export function feeSummary(events: ReadonlyArray<Pick<FormEvent, 'id' | 'title' | 'feePaise'>>): FeeSummary {
  const known = events.filter((e) => e.feePaise !== null);
  const sum = known.reduce((n, e) => n + (e.feePaise ?? 0), 0);
  const total = known.length === 0 ? FEE_UNKNOWN_TEXT : known.length === events.length ? feeText(sum) : `${feeText(sum)}, and the organizer will tell you the rest`;
  return { rows: events.map((e) => ({ id: e.id, title: e.title, fee: feeText(e.feePaise) })), total, hasFee: known.length > 0 };
}

/** The confirmation shows the fees the DATABASE stored (the page can be older); without them (a repeated send) the page's own. */
export function withServerFees(events: readonly FormEvent[], items: readonly RegistrationItem[]): FormEvent[] {
  return events.map((e) => {
    const item = items.find((i) => i.eventId.toLowerCase() === e.id.toLowerCase());
    return item ? { ...e, feePaise: item.feePaise } : e;
  });
}

// ------------------------------------------------------------------------------------------------------- closing and sharing

/** True once the last day for registrations (an India calendar day, inclusive) has passed. Only a courtesy: the server decides. */
export function registrationClosed(lastDay: string | null, now: Date): boolean {
  return lastDay !== null && istToday(now) > lastDay;
}

/** "Share on WhatsApp": the tournament, the events and the page address only. Never a player name or the code (D-149). */
export function registrationShareLink(tournamentName: string, events: readonly Pick<FormEvent, 'title'>[], pageUrl: string): string | null {
  return waShareLink(`Register for ${tournamentName}${events.length > 0 ? ` (${events.map((e) => e.title).join(', ')})` : ''}: ${pageUrl}`);
}
