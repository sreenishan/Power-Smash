// The tournaments the owner approves in the admin, as cards for the two tournament LISTS: the home page's "Upcoming tournaments" and
// /tournaments/ (D-115). The owner-written list in src/content/tournaments.ts stays as it is (its own pages, posters, sitemap); only
// these two views show both. A card from here links to the tournament's draws and results page (/competitions/<slug>/), the one
// page such a tournament has.
//  - Only real data: nothing from the fictional seed (that is shown only on the competition pages themselves, under their notice).
//  - A tournament reaches the competition site once it is public and has at least one open or closed event (model.ts); one without
//    a first day is left out (a list is ordered by date).
//  - D-137/D-140: an approved tournament with no event yet (an organizer's listing the owner approved) is listed too, and links to its
//    own simple page at /competitions/<slug>/ (D-140), the address it keeps once it gets events.
//  - The owner's own record wins: same address and same first day = the same tournament, listed once (its page links to the draws).
import type { TournamentRecord, TournamentStatus } from '../../../content/tournaments';
import { isIsoDate } from '../../dates';
import { path } from '../../urls';
import { CATEGORY_LABELS } from '../../archive/labels';
import type { ListingDetails } from '../../contracts/listing-details';
import type { TicketExtras } from '../../tournament-ticket';
import { liveScoresInBuild } from '../../live-scores/in-build';
import type { CompetitionSite, CompetitionTournamentPage } from './model';
import { tournamentFeeText } from './fees';
import { levelText, tournamentEntryText } from './overview';
import { competitionDrawsPath, competitionLivePath } from './paths';

export interface ListedTournament {
  tournament: TournamentRecord;
  /** Where the card links: /tournaments/<slug>/ for the owner's list, /competitions/<slug>/ for an admin tournament; null = no page yet. */
  href: string | null;
  /** The approved poster's public address (D-139), or null. The owner's own list has none here. */
  posterUrl: string | null;
  /** D-157: the organizer's own details (fee, categories, registration link; D-141 rules already applied), or null. */
  details: ListingDetails | null;
  /** D-159: entries, "View draws", "Live scores" and the last day to register, or null when there is nothing to add. */
  extras: TicketExtras | null;
}

const STATUS: Readonly<Record<string, TournamentStatus>> = { cancelled: 'cancelled', postponed: 'postponed', completed: 'completed' };

/** What a ticket adds from the tournament's own pages. "View draws" only with a published draw. */
function extrasOf(c: CompetitionTournamentPage): TicketExtras {
  return {
    entryText: tournamentEntryText(c.events),
    feeText: tournamentFeeText(c.events),
    drawsHref: c.events.some((e) => e.drawPublished) ? competitionDrawsPath(c.slug) : null,
    liveHref: liveScoresInBuild() ? competitionLivePath(c.slug) : null,
    registrationDeadline: c.registrationDeadline ?? null,
  };
}

/** The owner's list plus the approved admin tournaments, each with the address its card links to. */
export function listedTournaments(owner: readonly TournamentRecord[], site: Pick<CompetitionSite, 'source' | 'tournaments'> & Partial<Pick<CompetitionSite, 'listOnly'>>): ListedTournament[] {
  const out: ListedTournament[] = owner.map((t) => ({ tournament: t, href: path(`/tournaments/${t.slug}/`), posterUrl: null, details: null, extras: null }));
  if (site.source === 'seed') return out;
  const ownerKeys = new Map(out.map((x) => [`${x.tournament.slug}|${x.tournament.startDate}`, x]));
  for (const c of site.tournaments) {
    if (!c.startDate || !isIsoDate(c.startDate)) continue;
    const own = ownerKeys.get(`${c.slug}|${c.startDate}`);
    if (own) {
      // listed once, with the owner's own words; its draws are still one tap away
      own.extras = extrasOf(c);
      continue;
    }
    const endDate = c.endDate && isIsoDate(c.endDate) && c.endDate >= c.startDate ? c.endDate : null;
    out.push({
      tournament: {
        slug: c.slug,
        name: c.name,
        startDate: c.startDate,
        endDate,
        venue: c.venue,
        city: c.city,
        district: c.district ?? null,
        level: levelText(c.level),
        categories: [...new Set(c.events.map((e) => e.title))],
        organizerName: null,
        description: null,
        status: STATUS[c.status ?? ''] ?? 'scheduled',
        coveredByPowerSmash: false,
        showContact: false,
        contact: null,
      },
      href: c.path,
      posterUrl: c.posterUrl ?? null,
      details: c.details ?? null,
      extras: extrasOf(c),
    });
  }
  for (const c of site.listOnly ?? []) {
    if (ownerKeys.has(`${c.slug}|${c.startDate}`)) continue;
    out.push({
      tournament: {
        slug: c.slug,
        name: c.name,
        startDate: c.startDate,
        endDate: c.endDate,
        venue: c.venue,
        city: c.city,
        district: c.district,
        // D-141: the owner's level and categories feed the /tournaments filters too
        level: levelText(c.level),
        categories: c.categories.map((code) => CATEGORY_LABELS[code] ?? code),
        organizerName: null,
        description: null,
        status: STATUS[c.status ?? ''] ?? 'scheduled',
        coveredByPowerSmash: false,
        showContact: false,
        contact: null,
      },
      href: c.path,
      posterUrl: c.posterUrl ?? null,
      details: c.details ?? null,
      extras: c.registrationDeadline ? { entryText: null, drawsHref: null, liveHref: null, registrationDeadline: c.registrationDeadline } : null,
    });
  }
  return out;
}

/** A lookup from a card's record to its poster address (D-139); null when it has none. */
export function posterLookup(list: readonly ListedTournament[]): (t: TournamentRecord) => string | null {
  const map = new Map(list.map((x) => [x.tournament, x.posterUrl] as const));
  return (t) => map.get(t) ?? null;
}

/** A lookup from a card's record to the organizer's details (D-157); null when it has none. */
export function detailsLookup(list: readonly ListedTournament[]): (t: TournamentRecord) => ListingDetails | null {
  const map = new Map(list.map((x) => [x.tournament, x.details] as const));
  return (t) => map.get(t) ?? null;
}

/** A lookup from a card's record to what its tournament's pages add (D-159); null when they add nothing. */
export function extrasLookup(list: readonly ListedTournament[]): (t: TournamentRecord) => TicketExtras | null {
  const map = new Map(list.map((x) => [x.tournament, x.extras] as const));
  return (t) => map.get(t) ?? null;
}

/** A lookup from a card's record to its link (the lists pass records through the shared split and section helpers). */
export function hrefLookup(list: readonly ListedTournament[]): (t: TournamentRecord) => string | null {
  const map = new Map(list.map((x) => [x.tournament, x.href] as const));
  return (t) => (map.has(t) ? map.get(t)! : path(`/tournaments/${t.slug}/`));
}
