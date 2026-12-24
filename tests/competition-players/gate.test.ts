// The switch of the player pages (D-159): its own gate next to the archive's, what the prune step keeps, who may be linked, one page
// per person, search engines, and the page budget.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { features } from '../../src/content/legal/status';
import { headerNavFor, footerGroupsFor, shippedNavFlags } from '../../src/components/site/nav';
import { assertPageBudget, estimatePageCount } from '../../src/lib/archive/budget';
import { ARCHIVE_OUTPUT_PATHS, prunedOutputPaths } from '../../src/lib/archive/in-build';
import { emptyArchive, resetPublicArchiveCache, type ArchivePlayer } from '../../src/lib/archive/model';
import { fitsQuery } from '../../src/lib/competition/players/filter-client';
import { playerPagesInBuild } from '../../src/lib/competition/players/in-build';
import { joinPlayers, loadPlayerPages, resetPlayerPagesCache, type PlayerPage } from '../../src/lib/competition/players/load';
import type { PlayerProfile } from '../../src/lib/competition/players/profile';
import { playerShareText, resultPlayerSitemapUrls, resultsProfileJsonLd } from '../../src/lib/competition/players/seo';
import { resetCompetitionSiteCache } from '../../src/lib/competition/public/load';
import { playerHref } from '../../src/lib/competition/public/player-link';
import { pruneArchive } from '../../scripts/prune-archive.mjs';

const STRICT = { PS_STRICT: '1' };
const ON = { competitionPages: true, playerPages: true };
const saved = process.env.PS_STRICT;
const reset = (): void => {
  resetPublicArchiveCache();
  resetCompetitionSiteCache();
  resetPlayerPagesCache();
};
afterEach(() => {
  if (saved === undefined) delete process.env.PS_STRICT;
  else process.env.PS_STRICT = saved;
  reset();
});

describe('playerPagesInBuild', () => {
  it('the release build needs both switches to be exactly true; every other build has the pages', () => {
    expect(playerPagesInBuild(STRICT, ON)).toBe(true);
    expect(playerPagesInBuild(STRICT, { ...ON, playerPages: false })).toBe(false);
    expect(playerPagesInBuild(STRICT, { ...ON, competitionPages: false })).toBe(false);
    expect(playerPagesInBuild(STRICT, { ...ON, playerPages: 'true' as unknown as boolean })).toBe(false);
    expect(playerPagesInBuild({}, { competitionPages: false, playerPages: false })).toBe(true);
  });
  it('the switch is on (D-163), so the release build carries the pages, the links and the menu entry', () => {
    expect(features.playerPages).toBe(true);
    process.env.PS_STRICT = '1';
    reset();
    expect(playerPagesInBuild()).toBe(true);
    expect(playerHref('demo-karthik-r')).toBe('/players/demo-karthik-r/');
    expect(shippedNavFlags().playerPages).toBe(true);
    expect(headerNavFor().map((l) => l.href)).toContain('/players/');
  });
  it('with the switch off the release build has no link to a player page', () => {
    expect(playerHref('demo-karthik-r', playerPagesInBuild(STRICT, { ...ON, playerPages: false }))).toBeNull();
  });
});

describe('the prune step', () => {
  const run = async (flags: { archivePages: boolean; competitionPages?: boolean; playerPages?: boolean }) => {
    const dir = mkdtempSync(join(tmpdir(), 'ps-prune-players-'));
    for (const d of ['matches', 'players/demo-one']) mkdirSync(join(dir, d), { recursive: true });
    for (const f of ['matches/index.html', 'players/index.html', 'players/demo-one/index.html', 'search-index.json', 'sitemap-matches.xml', 'sitemap-players.xml']) writeFileSync(join(dir, f), 'x');
    await pruneArchive({ staticDir: dir, env: STRICT, flags, log: () => undefined });
    return (f: string) => existsSync(join(dir, f));
  };
  it('keeps the player pages when only the archive is off, and still removes the rest of the archive', async () => {
    const has = await run({ archivePages: false, ...ON });
    expect(['players/index.html', 'players/demo-one/index.html', 'sitemap-players.xml'].every(has)).toBe(true);
    expect(['matches/index.html', 'search-index.json', 'sitemap-matches.xml'].some(has)).toBe(false);
  });
  it('removes them when both are off, or the switch is not given', async () => {
    expect((await run({ archivePages: false, competitionPages: true, playerPages: false }))('players/index.html')).toBe(false);
    expect((await run({ archivePages: false }))('players/index.html')).toBe(false);
    expect(prunedOutputPaths(STRICT, { archivePages: false })).toEqual([...ARCHIVE_OUTPUT_PATHS]);
    expect(prunedOutputPaths({}, { archivePages: false })).toEqual([]);
  });
});

describe('playerHref', () => {
  it('an address only while the pages are in the build, and only for a usable key', () => {
    expect(playerHref('demo-karthik-r', true)).toBe('/players/demo-karthik-r/');
    expect(playerHref('demo-karthik-r', false)).toBeNull();
    for (const bad of [null, undefined, '', 'index', 'page', 'Upper', '../x', 'a b', 'a'.repeat(121)]) expect(playerHref(bad, true)).toBeNull();
  });
});

describe('the menu', () => {
  const off = { archivePages: false };
  const hrefs = (f: Parameters<typeof headerNavFor>[0]) => headerNavFor(f).map((l) => l.href);
  it('links Players for either kind of player page, and never twice', () => {
    expect(hrefs(off)).not.toContain('/players/');
    expect(hrefs({ ...off, playerPages: true })).toContain('/players/');
    expect(hrefs({ ...off, playerPages: true })).not.toContain('/matches/');
    expect(hrefs({ archivePages: true, playerPages: true }).filter((h) => h === '/players/')).toHaveLength(1);
    for (const archivePages of [true, false]) {
      const footer = footerGroupsFor({ archivePages, playerPages: true }).flatMap((g) => g.links.map((l) => l.href));
      expect(footer.filter((h) => h === '/players/')).toHaveLength(1);
    }
  });
});

const video = (slug: string, name: string): ArchivePlayer => ({ slug, name }) as ArchivePlayer;
const result = (slug: string, name: string, more: Partial<PlayerProfile> = {}): PlayerProfile => ({ slug, name, club: null, district: null, bio: null, lastmod: null, ...more }) as PlayerProfile;

describe('one page per person', () => {
  it('joins the same address and name, keeps the others apart', () => {
    const { pages, leftOut } = joinPlayers([video('demo-a', 'Demo A'), video('demo-c', 'Demo C')], [result('demo-a', 'demo  a'), result('demo-b', 'Demo B')], true);
    expect(pages.map((p) => [p.slug, p.archive !== null, p.results !== null])).toEqual([['demo-a', true, true], ['demo-b', false, true], ['demo-c', true, false]]);
    expect(leftOut).toEqual([]);
  });
  it('never joins two different people, nor made-up data with real data', () => {
    for (const [name, same] of [['Demo Other', true], ['Demo A', false]] as const) {
      const { pages, leftOut } = joinPlayers([video('demo-a', name)], [result('demo-a', 'Demo A')], same);
      expect(pages).toHaveLength(1);
      expect(pages[0]).toMatchObject({ archive: null, name: 'Demo A' });
      expect(leftOut).toEqual(['demo-a']);
    }
  });
  it('the sample build: Demo Karthik R has both blocks on one page, every address once', async () => {
    delete process.env.PS_STRICT;
    reset();
    const { pages, minimal } = await loadPlayerPages();
    const both = pages.find((p) => p.slug === 'demo-karthik-r')!;
    expect(both.archive).not.toBeNull();
    expect(both.results).not.toBeNull();
    const slugs = [...pages, ...minimal].map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  }, 60_000);
});

describe('search engines, sharing and the page budget', () => {
  const pages: PlayerPage[] = [
    { slug: 'demo-a', name: 'Demo A', archive: video('demo-a', 'Demo A'), results: result('demo-a', 'Demo A') },
    { slug: 'demo-b', name: 'Demo B', archive: null, results: result('demo-b', 'Demo B', { lastmod: '2026-11-08' }) },
  ];
  it('sitemap lines for real data only, without repeating the archive list', () => {
    expect(resultPlayerSitemapUrls({ pages, resultsSource: 'supabase' }, 'https://example.test')).toEqual([{ loc: 'https://example.test/players/demo-b/', lastmod: '2026-11-08' }]);
    expect(resultPlayerSitemapUrls({ pages, resultsSource: 'seed' }, 'https://example.test')).toEqual([]);
  });
  it('structured data holds only what is known', () => {
    const json = JSON.stringify(resultsProfileJsonLd({ slug: 'demo-b', name: 'Demo B', club: null, district: null }, 'https://example.test'));
    expect(json).toContain('"ProfilePage"');
    expect(json).not.toMatch(/affiliation|homeLocation|null/);
  });
  it('the share text of a page with results never types the name (D-149)', () => {
    expect(playerShareText(pages[1]!, 'https://example.test/p')).not.toContain('Demo B');
  });
  it('counts the pages of players without an archive page', () => {
    const a = emptyArchive();
    expect(estimatePageCount(a, 25)).toBe(estimatePageCount(a) + 25);
    expect(() => assertPageBudget(a, 60, 14_000)).toThrow(/page budget/i);
  });
});

describe('Find a player', () => {
  it('finds by name, club or district, every word, any case and accent', () => {
    const row = 'Demo Karthik R Sample Racket Academy, Sample District';
    for (const q of ['karth', 'KARTHIK demo', 'racket', 'dístrict', '  ']) expect(fitsQuery(row, q), q).toBe(true);
    expect(fitsQuery(row, 'karthik zzz')).toBe(false);
  });
});

describe('page sources', () => {
  const read = (f: string): string => readFileSync(join(process.cwd(), f), 'utf8');
  it('the player page: noindex for made-up results, one removal link, the notices, no count of what is missing', () => {
    const page = read('src/pages/players/[slug].astro');
    expect(page).toContain('noindex={page === null || madeUpResults}');
    expect(page).toContain('<ArchiveSeedNotice');
    expect(page).toContain('<PlayerPagesNotice');
    expect(page).toContain('ROUTES.contentRemoval');
    const results = read('src/components/player/PlayerResults.astro');
    expect(results).toContain('Only confirmed results entered on this site are counted.');
    expect(results).not.toMatch(/limitations|excluded/);
    for (const src of [page, results, read('src/components/player/PlayerMatches.astro'), read('src/pages/players/index.astro')]) expect(src).not.toMatch(/set:html/);
  });
  it('the notice prints the owner marker in the release build for sample data or with the switch off', () => {
    const src = read('src/components/player/PlayerPagesNotice.astro');
    expect(src).toContain('strict && (isSeed || legalOff)');
    expect(src).toContain('features.playerPages !== true');
  });
});
