// Which pages carry the admin's "Footer partner strip" (spec 8.3, D-031), decided from the address in one place (SiteFooter.astro).
// Only content pages with real independent content of their own and NO player names: the Tournaments list (/tournaments/) and an
// owner-listed tournament's page (/tournaments/<slug>/). Never the listing form, a calendar file, the home page (it has its own home
// strip), the competition pages (they list players, some protected), the archive (/players/, /matches/) or any other page: null =
// no slot at all. The slot's own guard (checkSlotOnPage) still checks the result again.
import type { PageContext } from './guard';

const TOURNAMENT_PAGE = /^\/tournaments\/(?!submit\/?$)[a-z0-9]+(?:-[a-z0-9]+)*\/?$/;

export function footerSlotPage(pathname: string): PageContext | null {
  const p = pathname.toLowerCase();
  if (p === '/tournaments/' || p === '/tournaments') return { kind: 'tournaments_index', isProtected: false, hasIndependentContent: true };
  if (TOURNAMENT_PAGE.test(p)) return { kind: 'tournament', isProtected: false, hasIndependentContent: true };
  return null;
}
