// Everything /players/ needs, once per build: the players of the video archive and the players made from entered results, joined by
// address (one page per person, D-159). Each half follows its own switch: loadPublicArchive() is empty without the archive (D-107), and
// the results half is empty without playerPagesInBuild().
import { assertPageBudget } from '../../archive/budget';
import { loadPublicArchive, type ArchivePlayer, type MinimalPlayer } from '../../archive/model';
import { loadCompetitionSite } from '../public/load';
import type { CompetitionSite } from '../public/model';
import { playerPagesInBuild } from './in-build';
import { buildPlayerProfiles, type PlayerProfile } from './profile';

export type PlayerSource = 'seed' | 'supabase';

/** One person's page: videos and entered results stay two separate blocks (D-110, D-016). At least one is set. */
export interface PlayerPage {
  slug: string;
  name: string;
  archive: ArchivePlayer | null;
  results: PlayerProfile | null;
}

export interface PlayerPages {
  archiveSource: PlayerSource;
  resultsSource: PlayerSource;
  /** A to Z. */
  pages: PlayerPage[];
  /** Unknown-age people of the archive: a page without a name (D-012). */
  minimal: MinimalPlayer[];
}

const sameName = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * One page per address. Both halves of a real build read the same player record, so the same address with the same name is one person.
 * Otherwise (another name, or one half made-up and the other real) they are NOT joined: the results keep the address, because the
 * competition pages link to it, and the archive half is left out and reported.
 */
export function joinPlayers(archive: readonly ArchivePlayer[], results: readonly PlayerProfile[], sameSource: boolean): { pages: PlayerPage[]; leftOut: string[] } {
  const bySlug = new Map<string, PlayerPage>(results.map((r) => [r.slug, { slug: r.slug, name: r.name, archive: null, results: r }]));
  const leftOut: string[] = [];
  for (const a of archive) {
    const hit = bySlug.get(a.slug);
    if (!hit) bySlug.set(a.slug, { slug: a.slug, name: a.name, archive: a, results: null });
    else if (sameSource && sameName(a.name, hit.name)) hit.archive = a;
    else leftOut.push(a.slug);
  }
  return { pages: [...bySlug.values()].sort((x, y) => x.name.localeCompare(y.name, 'en-IN') || (x.slug < y.slug ? -1 : 1)), leftOut };
}

/** About how many pages the competition part of the site has (hub tabs, events), for the page budget. */
const competitionPageCount = (site: Pick<CompetitionSite, 'tournaments' | 'listOnly'>): number =>
  site.tournaments.reduce((n, t) => n + 6 + t.events.length, 0) + site.listOnly.length;

let cached: Promise<PlayerPages> | null = null;

export function loadPlayerPages(): Promise<PlayerPages> {
  cached ??= (async () => {
    const [archive, site] = await Promise.all([loadPublicArchive(), loadCompetitionSite()]);
    const results = playerPagesInBuild() ? buildPlayerProfiles(site) : [];
    const { pages, leftOut } = joinPlayers(archive.players, results, archive.source === site.source);
    if (leftOut.length > 0) console.warn(`players: ${leftOut.length} archive player page(s) left out: the address belongs to a player with entered results under another name.`);
    const taken = new Set(pages.map((p) => p.slug));
    assertPageBudget(archive, 60 + competitionPageCount(site), pages.filter((p) => p.archive === null).length);
    return { archiveSource: archive.source, resultsSource: site.source, pages, minimal: archive.minimalPlayers.filter((m) => !taken.has(m.slug)) };
  })();
  return cached;
}

/** For tests: forget the memoised pages. */
export function resetPlayerPagesCache(): void {
  cached = null;
}
