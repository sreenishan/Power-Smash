// Navigation data for the header and footer (spec 6.2, limited to pages that EXIST in M1).
// No Matches, Players, search, Live, Alerts or Send-your-video links until those pages exist (M2/M3). Draws & results and Live
// scores join through headerNavFor/footerGroupsFor only while this build carries /competitions/ and /scores/.
// The header follows the owner's website brief (D-173, amends the header part of D-025): Services, Videos, Pricing, Tournaments,
// About and Contact, with Book coverage as the one gold button. The audience entry points (sponsors, players and parents) live in
// the footer groups and on the Home page.
// Every href is written through path() (src/lib/urls.ts, R-LINKS): internal pages end with a slash ("/services/").

import { features as siteFeatures } from '../../content/legal/status';
import { competitionInBuild } from '../../lib/competition/in-build';
import { playerPagesInBuild } from '../../lib/competition/players/in-build';
import { LIVE_COURTS_PATH, liveScoresInBuild } from '../../lib/live-scores/in-build';
import { ARCHIVE_ROUTES, COMPETITION_ROUTES, PLAYERS_SECTION, ROUTES, path } from '../../lib/urls';

export interface NavLink {
  readonly label: string;
  readonly href: string;
}

const link = (label: string, href: string): NavLink => ({ label, href: path(href) });

/** Every page that exists in M1 (the shell pages plus /book, /contact, /partner, /tournaments/submit and the legal pages), in canonical slash form. */
export const M1_ROUTES: readonly string[] = Object.values(ROUTES);

/** Header navigation (D-173): the coverage pages first, then Tournaments, About and Contact. */
export const headerNav: readonly NavLink[] = [
  link('Services', ROUTES.services),
  link('Videos', ROUTES.videos),
  link('Pricing', ROUTES.pricing),
  link('Tournaments', ROUTES.tournaments),
  link('About', ROUTES.about),
  link('Contact', ROUTES.contact),
];

/** Archive links (Matches, Players). Shown ONLY when features.archivePages is true (D-012 wording approved); see headerNavFor(). */
export const archiveHeaderLinks: readonly NavLink[] = [link('Matches', ARCHIVE_ROUTES.matches), link('Players', ARCHIVE_ROUTES.players)];

/** Draws and results (/competitions/) and the live courts page (/scores/). Shown only while this build carries those pages. */
export const drawsLink: NavLink = link('Draws & results', COMPETITION_ROUTES.index);
export const liveScoresLink: NavLink = link('Live scores', LIVE_COURTS_PATH);

/**
 * Which optional sections this build carries. `competitionPages` and `liveScores` mean "the page is in THIS build" (not just the
 * legal switch): the competition pages also need the strict-build rule of competitionInBuild. Missing = off.
 */
export interface NavFlags {
  readonly archivePages: boolean;
  readonly competitionPages?: boolean;
  /** Pages of players made from entered results (D-159). The archive brings its own Players link, so it is never listed twice. */
  readonly playerPages?: boolean;
  readonly liveScores?: boolean;
}

/** What the shipped build carries (the defaults of headerNavFor and footerGroupsFor). */
export function shippedNavFlags(): NavFlags {
  return { archivePages: siteFeatures.archivePages, competitionPages: competitionInBuild(), playerPages: siteFeatures.playerPages && playerPagesInBuild(), liveScores: liveScoresInBuild() };
}

const playersLink = (flags: NavFlags): NavLink[] => (flags.playerPages === true && flags.archivePages !== true ? [link('Players', ARCHIVE_ROUTES.players)] : []);

const extraLinks = (flags: NavFlags): NavLink[] => [...(flags.competitionPages === true ? [drawsLink] : []), ...(flags.liveScores === true ? [liveScoresLink] : []), ...playersLink(flags)];

/**
 * The header navigation for a feature set. With every optional section off it is exactly `headerNav`. The archive and the
 * competition links join right after Tournaments; About and Contact stay last.
 */
export function headerNavFor(flags: NavFlags = shippedNavFlags()): readonly NavLink[] {
  const extra = extraLinks(flags);
  if (flags.archivePages !== true && extra.length === 0) return headerNav;
  const archive = flags.archivePages === true ? archiveHeaderLinks : [];
  const at = headerNav.findIndex((l) => l.href === path(ROUTES.tournaments)) + 1;
  return [...headerNav.slice(0, at), ...archive, ...extra, ...headerNav.slice(at)];
}

export const bookCoverageLink: NavLink = link('Book coverage', ROUTES.book);

export interface FooterGroup {
  readonly title: string;
  readonly links: readonly NavLink[];
}

export const footerGroups: readonly FooterGroup[] = [
  {
    title: 'Coverage',
    links: [
      link('Coverage services', ROUTES.services),
      link('Video gallery', ROUTES.videos),
      link('Pricing', ROUTES.pricing),
      link('Book coverage', ROUTES.book),
      link('List your tournament', ROUTES.submitTournament),
    ],
  },
  {
    title: 'Sponsors',
    links: [link('Partner with us', ROUTES.partner)],
  },
  {
    title: 'Players & parents',
    links: [
      link('Highlight reels and match files', PLAYERS_SECTION),
      link('Tournaments', ROUTES.tournaments),
      link('Support the channel', ROUTES.support),
    ],
  },
  {
    title: 'Power Smash',
    links: [link('About', ROUTES.about), link('Contact', ROUTES.contact)],
  },
];

/**
 * The footer groups for a feature set. With every optional section off it is exactly `footerGroups`; the archive links join
 * "Players & parents" at the front, Draws & results and Live scores after its Tournaments link.
 */
export function footerGroupsFor(flags: NavFlags = shippedNavFlags()): readonly FooterGroup[] {
  const extra = extraLinks(flags);
  if (flags.archivePages !== true && extra.length === 0) return footerGroups;
  const archive = flags.archivePages === true ? archiveHeaderLinks.map((l) => (l.label === 'Matches' ? link('Match videos', ARCHIVE_ROUTES.matches) : link('Player profiles', ARCHIVE_ROUTES.players))) : [];
  return footerGroups.map((g) => {
    if (g.title !== 'Players & parents') return g;
    const at = g.links.findIndex((l) => l.href === path(ROUTES.tournaments)) + 1;
    return { ...g, links: [...archive, ...g.links.slice(0, at), ...extra, ...g.links.slice(at)] };
  });
}

export const legalLinks: readonly NavLink[] = [
  link('Privacy policy', ROUTES.privacy),
  link('Terms of use', ROUTES.terms),
  link('Cancellation and refunds', ROUTES.refunds),
  link('Delivery policy', ROUTES.delivery),
  link('Disclosures', ROUTES.disclosures),
  link('Content removal', ROUTES.contentRemoval),
];

/** Strip the query and hash: "/services/#players" -> "/services/". */
export function pathOf(href: string): string {
  return href.split('#')[0].split('?')[0];
}

const withoutTrailingSlash = (p: string): string => (p.length > 1 ? p.replace(/\/+$/, '') : p);

/** The nav link for the current page is marked aria-current. The first-level section matches its children. Slash or no slash. */
export function isCurrent(href: string, pathname: string): boolean {
  if (href.includes('#')) return false; // anchors never mark a page as current
  const target = withoutTrailingSlash(pathOf(href));
  const here = withoutTrailingSlash(pathname);
  if (target === '/') return here === '/';
  return here === target || here.startsWith(`${target}/`);
}
