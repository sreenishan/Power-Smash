// The competition pages in /sitemap-tournaments.xml (D-159): REAL data only. The fictional seed gives nothing (its pages are noindex), and
// an address is listed only when the page exists (the same rules as the tab bar). The live page is left out: it has no lasting content.
// lastmod only from a confirmed result (never invented).
import { istDateOf } from '../../dates';
import type { SitemapUrl } from '../../archive/sitemap';
import { absoluteUrl, COMPETITION_ROUTES } from '../../urls';
import type { CompetitionEventPage, CompetitionSite } from './model';
import { tournamentTabs } from './tabs';

const lastResult = (events: readonly CompetitionEventPage[]): string | null =>
  events
    .flatMap((e) => e.results.map((r) => istDateOf(r.updatedAt)))
    .filter((d): d is string => d !== null)
    .sort()
    .at(-1) ?? null;

export function competitionSitemapUrls(site: Pick<CompetitionSite, 'source' | 'tournaments' | 'listOnly' | 'rankings'>, origin: string | URL): SitemapUrl[] {
  if (site.source === 'seed' || (site.tournaments.length === 0 && site.listOnly.length === 0)) return [];
  const url = (page: string, lastmod: string | null = null): SitemapUrl => ({ loc: absoluteUrl(page, origin), lastmod });
  return [
    url(COMPETITION_ROUTES.index),
    ...(site.rankings.length > 0 ? [url(COMPETITION_ROUTES.rankings)] : []),
    ...site.tournaments.flatMap((t) => [
      ...tournamentTabs(t, false).map((tab) => url(tab.href, lastResult(t.events))),
      ...t.events.map((e) => url(e.path, lastResult([e]))),
    ]),
    ...site.listOnly.map((t) => url(t.path)),
  ];
}
