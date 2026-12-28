// What a tournament ticket says (D-157), as one pure function so a test can check it: when, where, what is played, what it costs and
// how to enter, for a visitor who sees the tournament for the first time. Only what the organizer or the owner gave is shown; nothing
// is guessed. The dates are IST calendar dates; "In 4 days" is counted at build time and again in the browser (ticket-clock.ts, D-174).
import { publicContact, tournamentPhase, tournamentStatusLabel, type TournamentPhase, type TournamentRecord } from '../content/tournaments';
import { shortFeeText } from './contracts/category-fees';
import type { ListingDetails } from './contracts/listing-details';
import { registrationDeadlinePassed } from './contracts/tournament-rules';
import { addDays, dateBadge, formatDate, formatDateRange, type DateBadge } from './dates';
import { countdownWords } from './ticket-clock';

/** Category chips shown on a ticket; the rest is counted ("+3 more"). */
export const TICKET_CATEGORIES = 6;

/** D-159: what the tournament's own pages add to its ticket (src/lib/competition/public/listing.ts). */
export interface TicketExtras {
  /** "24 entries". */
  entryText: string | null;
  /** D-170: "₹500 to ₹1,200", from the events' own fees; it wins over the organizer's one text. */
  feeText?: string | null;
  drawsHref: string | null;
  /** The tournament's live page, when this build has one. */
  liveHref: string | null;
  /** YYYY-MM-DD, inclusive. */
  registrationDeadline: string | null;
}

export interface TournamentTicket {
  phase: TournamentPhase;
  /** The full date in words, for screen readers. */
  when: string;
  badge: DateBadge;
  /** "Happening now", "Tomorrow", "In 4 days"; null when it is far away, over, cancelled or postponed. */
  countdown: string | null;
  status: 'Cancelled' | 'Postponed' | null;
  /** Null when the record has none; `placeMissing` is true only while it still matters (not over, not cancelled). */
  place: string | null;
  placeMissing: boolean;
  categories: string[];
  moreCategories: number;
  ageGroups: string | null;
  entryFee: string | null;
  organizer: string | null;
  /** The organizer's https registration link, only before the first day and never for a cancelled or postponed tournament. */
  registerUrl: string | null;
  entryText: string | null;
  /** "Register by 10 Feb 2027": only while registration can be open and only with a known last day. */
  registerBy: string | null;
  /** The last IST date on which the Register button and "Register by" are true; null when registration is not open. */
  registerLast: string | null;
  /** "View draws": a published draw exists. */
  drawsHref: string | null;
  /** "Live scores": only on the days of the tournament. A place to look, never a claim that a match is on. */
  liveHref: string | null;
  /** The words of the details button. */
  detailsLabel: string;
}

const clean = (v: string | null | undefined): string | null => {
  const t = v?.replace(/\s+/g, ' ').trim();
  return t ? t : null;
};
const unique = (values: readonly (string | null)[]): string[] => {
  const seen = new Set<string>();
  return values.filter((v): v is string => {
    if (v === null || seen.has(v.toLowerCase())) return false;
    seen.add(v.toLowerCase());
    return true;
  });
};

export function tournamentTicket(t: TournamentRecord, details: ListingDetails | null, today: string, extras: TicketExtras | null = null): TournamentTicket {
  const phase = tournamentPhase(t, today);
  const status = tournamentStatusLabel(t);
  const place = unique([clean(t.venue), clean(t.city), clean(t.district)]).join(', ') || null;
  // the owner's categories first; the organizer's own words only when there are none
  const own = unique(t.categories.map(clean));
  const categories = own.length > 0 ? own : unique((details?.categories ?? '').split(/[,;\n]/).map(clean));
  const deadline = extras?.registrationDeadline ?? null;
  const open = phase === 'upcoming' && status === null && !registrationDeadlinePassed(deadline, today);
  return {
    phase,
    when: formatDateRange(t.startDate, t.endDate),
    badge: dateBadge(t.startDate, t.endDate),
    countdown: status === null ? countdownWords(t.startDate, phase, today) : null,
    status,
    place,
    placeMissing: place === null && phase !== 'past' && status !== 'Cancelled',
    categories: categories.slice(0, TICKET_CATEGORIES),
    moreCategories: Math.max(0, categories.length - TICKET_CATEGORIES),
    ageGroups: clean(details?.ageGroups),
    entryFee: phase === 'past' ? null : (extras?.feeText ?? shortFeeText(details?.entryFee)),
    organizer: clean(t.organizerName) ?? clean(details?.organization),
    registerUrl: open ? (publicContact(t)?.registrationUrl ?? details?.registrationLink ?? null) : null,
    entryText: extras?.entryText ?? null,
    registerBy: open && deadline ? `Register by ${formatDate(deadline)}` : null,
    registerLast: open ? [addDays(t.startDate, -1), ...(deadline ? [deadline] : [])].sort()[0]! : null,
    drawsHref: extras?.drawsHref ?? null,
    liveHref: phase === 'ongoing' && status === null ? (extras?.liveHref ?? null) : null,
    detailsLabel: open && clean(details?.registrationDetails) ? 'See how to enter' : 'See details',
  };
}
