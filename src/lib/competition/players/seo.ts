// Structured data, sitemap lines and the share text of the pages of players made from entered results (D-159). Builders only: the page
// writes the data through <JsonLd> (safeJsonLd). Nothing for the fictional seed.
import type { SitemapUrl } from '../../archive/sitemap';
import { compact } from '../../jsonld';
import { absoluteUrl, playerPath } from '../../urls';
import type { PlayerPage, PlayerPages } from './load';
import type { PlayerProfile } from './profile';

/** ProfilePage with the facts the page shows; results themselves are not put into structured data. */
export function resultsProfileJsonLd(p: Pick<PlayerProfile, 'slug' | 'name' | 'club' | 'district'>, origin: string | URL): Record<string, unknown> {
  const url = absoluteUrl(playerPath(p.slug), origin);
  return compact({
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    url,
    mainEntity: {
      '@type': 'Person',
      name: p.name,
      url,
      affiliation: p.club ? { '@type': 'Organization', name: p.club } : undefined,
      homeLocation: p.district ? { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: p.district, addressCountry: 'IN' } } : undefined,
    },
  });
}

/** Sitemap lines of the players the archive's own list (playerSitemapUrls) does not have. Real data only. */
export function resultPlayerSitemapUrls(pages: Pick<PlayerPages, 'pages' | 'resultsSource'>, origin: string | URL): SitemapUrl[] {
  if (pages.resultsSource === 'seed') return [];
  return pages.pages.filter((p) => p.archive === null).map((p) => ({ loc: absoluteUrl(playerPath(p.slug), origin), lastmod: p.results?.lastmod ?? null }));
}

/** D-149: the share text of a page with entered results never types a player's name. A page of videos only keeps its text. */
export function playerShareText(p: Pick<PlayerPage, 'name' | 'results'>, url: string): string {
  return p.results ? `Badminton player page: tournaments and results on Power Smash ${url}` : `${p.name} - badminton match videos on Power Smash ${url}`;
}
