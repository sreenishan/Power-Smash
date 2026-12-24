import type { APIRoute } from 'astro';
import { tournaments as ownerTournaments } from '../content/tournaments';
import { loadPublicArchive } from '../lib/archive/model';
import { tournamentSitemapUrls, urlsetXml } from '../lib/archive/sitemap';
import { loadCompetitionSite } from '../lib/competition/public/load';
import { competitionSitemapUrls } from '../lib/competition/public/sitemap';

// Owner-entered tournaments (their pages exist) plus archive tournaments once TOURNAMENT_PAGES_BUILT is true, plus the competition pages of
// real tournaments (D-159). Prerendered.
export const prerender = true;

export const GET: APIRoute = async ({ site }) => {
  const archive = await loadPublicArchive();
  const origin = site ?? 'http://localhost:4321';
  const urls = [...tournamentSitemapUrls(archive, ownerTournaments, origin), ...competitionSitemapUrls(await loadCompetitionSite(), origin)];
  return new Response(urlsetXml(urls), {
    status: 200,
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  });
};
