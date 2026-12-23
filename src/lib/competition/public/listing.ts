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
import type { CompetitionSite } from './model';

export interface ListedTournament {
  tournament: TournamentRecord;
  /** Where the card links: /tournaments/<slug>/ for the owner's list, /competitions/<slug>/ for an admin tournament; null = no page yet. */
  href: string | null;
  /** The approved poster's public address (D-139), or null. The owner's own list has none here. */
  posterUrl: string | null;
  /** D-157: the organizer's own details (fee, categories, registration link; D-141 rules already applied), or null. */
  details: ListingDetails | null;
}

const STATUS: Readonly<Record<string, TournamentStatus>> = { cancelled: 'cancelled', postponed: 'postponed' };
const LEVEL_LABELS: Readonly<Record<string, string>> = {
  district: 'District', state: 'State', zonal: 'Zonal', national: 'National', open: 'Open', corporate: 'Corporate', veterans: 'Veterans', school_college: 'School or college', other: 'Other',
};

/** The owner's list plus the approved admin tournaments, each with the address its card links to. */
export function listedTournaments(owner: readonly TournamentRecord[], site: Pick<CompetitionSite, 'source' | 'tournaments'> & Partial<Pick<CompetitionSite, 'listOnly'>>): ListedTournament[] {
  const out: ListedTournament[] = owner.map((t) => ({ tournament: t, href: path(`/tournaments/${t.slug}/`), posterUrl: null, details: null }));
  if (site.source === 'seed') return out;
  const ownerKeys = new Set(owner.map((t) => `${t.slug}|${t.startDate}`));
  for (const c of site.tournaments) {
    if (!c.startDate || !isIsoDate(c.startDate)) continue;
    if (ownerKeys.has(`${c.slug}|${c.startDate}`)) continue;
    const endDate = c.endDate && isIsoDate(c.endDate) && c.endDate >= c.startDate ? c.endDate : null;
    out.push({
      tournament: {
        slug: c.slug,
        name: c.name,
        startDate: c.startDate,
        endDate,
        venue: c.venue,
        city: c.city,
        district: null,
        level: null,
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
        level: c.level ? (LEVEL_LABELS[c.level] ?? null) : null,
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

/** A lookup from a card's record to its link (the lists pass records through the shared split and section helpers). */
export function hrefLookup(list: readonly ListedTournament[]): (t: TournamentRecord) => string | null {
  const map = new Map(list.map((x) => [x.tournament, x.href] as const));
  return (t) => (map.has(t) ? map.get(t)! : path(`/tournaments/${t.slug}/`));
}
