// The registration pages' model: one page per tournament with an open event (/register/<tournament>/, choose one or more events), and one
// page per event (/register/<tournament>/<event>/, the same form with that event ticked). An event counts only when it (a) is on a public competition page, (b) the registration data says takes registrations now, and (c) is NOT junior (fail closed, D-109: a junior event never shows a registration form, whatever the data says).
// Pure: no clock, no network. Addresses only through path() (R-LINKS); money only through formatInr (integer paise, D-020).
import { formatInr } from '../../money';
import { path } from '../../urls';
import type { CompetitionSite } from '../../competition/public/model';
import { playersForCategory } from '../constants';
import type { FormEvent } from '../form-logic';
import type { RawRegistrationData } from './provider';

export interface RegistrationPayment {
  instructions: string | null;
  /** Shown only together with the payee name (the database keeps them as a pair). */
  upiId: string | null;
  payeeName: string | null;
}

/** One tournament that takes registrations: everything the form needs to offer all of its open events. */
export interface RegistrationTournament {
  slug: string;
  name: string;
  /** /register/<tournament>/ */
  path: string;
  tournamentPath: string;
  startDate: string | null;
  endDate: string | null;
  /** The owner's last day for registrations (India calendar day, inclusive), or null when none is set: then no date is shown. */
  deadline: string | null;
  /** The day after which the form closes by itself: the deadline or the tournament's last day, whichever is earlier (0038 decides). */
  lastDay: string | null;
  events: FormEvent[];
  /** The payment texts, only when an event has a fee and only when the owner set them. */
  payment: RegistrationPayment | null;
}

export interface RegistrationPage {
  tournament: RegistrationTournament;
  eventId: string;
  tournamentSlug: string;
  tournamentName: string;
  eventCode: string;
  eventTitle: string;
  category: string;
  playersNeeded: 1 | 2;
  /** Integer paise, or null when the owner set no fee (nothing about a fee is shown). */
  feePaise: number | null;
  /** "₹500" when a fee is set, else null. */
  feeText: string | null;
  /** The payment texts, only for an event with a fee and only when the owner set them. */
  payment: RegistrationPayment | null;
  path: string;
  eventPath: string;
  tournamentPath: string;
  startDate: string | null;
  endDate: string | null;
}

/** /register/<tournament>/<event>/ (a sibling of the /competitions/ family, see src/pages/register/[tournament]/[event].astro) */
export const registrationPath = (tournamentSlug: string, eventCode: string): string => path(`/register/${tournamentSlug}/${eventCode}/`);

/** /register/<tournament>/: one form for all of the tournament's open events. */
export const registrationTournamentPath = (tournamentSlug: string): string => path(`/register/${tournamentSlug}/`);

/** The output folder of the registration pages, relative to .vercel/output/static (for an optional prune step). */
export const REGISTRATION_OUTPUT_PATHS = ['register'] as const;

const earlier = (a: string | null, b: string | null): string | null => (a === null || b === null ? (a ?? b) : a < b ? a : b);

export interface RegistrationPages {
  tournaments: RegistrationTournament[];
  pages: RegistrationPage[];
}

export function buildRegistrationPages(site: CompetitionSite, raw: RawRegistrationData): RegistrationPages {
  const out: RegistrationPages = { tournaments: [], pages: [] };
  // registration is switched off (no payment row means the view returned nothing): no pages at all
  const p = raw.payment;
  if (p === null) return out;
  const fees = new Map(raw.events.map((e) => [e.event_id, e.entry_fee_paise]));
  const pair = p.upi_id && p.payee_name ? { upiId: p.upi_id, payeeName: p.payee_name } : { upiId: null, payeeName: null };
  const paymentFor = (feePaise: number | null): RegistrationPayment | null => (feePaise !== null && (p.payment_instructions || pair.upiId) ? { instructions: p.payment_instructions, ...pair } : null);

  for (const t of site.tournaments) {
    // a finished or cancelled tournament takes nobody, even with an event left open (the database refuses it too, 0038)
    if (t.status === 'completed' || t.status === 'cancelled') continue;
    const open = t.events.filter((e) => fees.has(e.id) && !e.junior);
    if (open.length === 0) continue;
    const events: FormEvent[] = open.map((e) => ({ id: e.id, title: e.title, playersNeeded: playersForCategory(e.category), feePaise: fees.get(e.id) ?? null }));
    const deadline = t.registrationDeadline ?? null;
    const tournament: RegistrationTournament = {
      slug: t.slug,
      name: t.name,
      path: registrationTournamentPath(t.slug),
      tournamentPath: t.path,
      startDate: t.startDate,
      endDate: t.endDate,
      deadline,
      lastDay: earlier(deadline, t.endDate ?? t.startDate),
      events,
      payment: paymentFor(events.find((e) => e.feePaise !== null)?.feePaise ?? null),
    };
    out.tournaments.push(tournament);
    for (const [i, e] of open.entries()) {
      const { playersNeeded, feePaise } = events[i]!;
      out.pages.push({
        tournament,
        eventId: e.id,
        tournamentSlug: t.slug,
        tournamentName: t.name,
        eventCode: e.code,
        eventTitle: e.title,
        category: e.category,
        playersNeeded,
        feePaise,
        feeText: feePaise === null ? null : formatInr(feePaise, { trimZeroPaise: true }),
        payment: paymentFor(feePaise),
        path: registrationPath(t.slug, e.code),
        eventPath: e.path,
        tournamentPath: t.path,
        startDate: t.startDate,
        endDate: t.endDate,
      });
    }
  }
  return out;
}
