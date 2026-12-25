import { describe, expect, it } from 'vitest';
import { footerGroups, footerGroupsFor, headerNav, headerNavFor, pathOf, shippedNavFlags } from '../../src/components/site/nav';
import { robotsTxt } from '../../src/lib/seo';
import { robotsSitemapUrl } from '../../src/lib/wiring/robots';
import { features } from '../../src/content/legal/status';

describe('archive nav links follow features.archivePages', () => {
  it('off: exactly the M1 nav, no archive links anywhere', () => {
    expect(headerNavFor({ archivePages: false })).toBe(headerNav);
    expect(footerGroupsFor({ archivePages: false })).toBe(footerGroups);
    const all = [...headerNavFor({ archivePages: false }), ...footerGroupsFor({ archivePages: false }).flatMap((g) => g.links)];
    expect(all.some((l) => /^\/(matches|players)\//.test(l.href))).toBe(false);
  });
  it('on: Matches and Players in header and footer, slash form, never posters', () => {
    const h = headerNavFor({ archivePages: true });
    expect(h.map((l) => l.href)).toEqual(expect.arrayContaining(['/matches/', '/players/']));
    const f = footerGroupsFor({ archivePages: true })
      .flatMap((g) => g.links)
      .map((l) => pathOf(l.href));
    expect(f).toEqual(expect.arrayContaining(['/matches/', '/players/']));
    expect([...h.map((l) => l.href), ...f].some((x) => x.startsWith('/posters'))).toBe(false);
    expect(new Set(h.map((l) => l.href)).size).toBe(h.length);
  });
  it('the shipped flag is still off (the owner and lawyer approve D-012 first)', () => {
    expect(features.archivePages).toBe(false);
    expect(headerNavFor().some((l) => l.href.startsWith('/matches/'))).toBe(false);
    // The Players link comes from features.playerPages (D-163), once, and not from the archive.
    expect(headerNavFor().filter((l) => l.href === '/players/')).toHaveLength(1);
  });
});

describe('Draws & results and Live scores links follow the pages in the build (D-115, D-131)', () => {
  const off = { archivePages: false, competitionPages: false, liveScores: false };
  it('off: exactly the M1 nav', () => {
    expect(headerNavFor(off)).toBe(headerNav);
    expect(footerGroupsFor(off)).toBe(footerGroups);
  });
  it('on: both links after Tournaments in the header, and after Tournaments under Players & parents in the footer', () => {
    const on = { archivePages: false, competitionPages: true, liveScores: true };
    const h = headerNavFor(on).map((l) => l.href);
    expect(h.slice(h.indexOf('/tournaments/'), h.indexOf('/tournaments/') + 3)).toEqual(['/tournaments/', '/competitions/', '/scores/']);
    expect(h.slice(-2)).toEqual(['/about/', '/contact/']);
    const g = footerGroupsFor(on).find((x) => x.title === 'Players & parents');
    const f = (g?.links ?? []).map((l) => l.href);
    expect(f.slice(f.indexOf('/tournaments/'), f.indexOf('/tournaments/') + 3)).toEqual(['/tournaments/', '/competitions/', '/scores/']);
    expect(new Set(f).size).toBe(f.length);
  });
  it('each link stands alone, and the archive links keep their place', () => {
    expect(headerNavFor({ archivePages: false, competitionPages: true }).map((l) => l.href)).toContain('/competitions/');
    expect(headerNavFor({ archivePages: false, competitionPages: true }).map((l) => l.href)).not.toContain('/scores/');
    expect(headerNavFor({ archivePages: false, liveScores: true }).map((l) => l.href)).not.toContain('/competitions/');
    const all = headerNavFor({ archivePages: true, competitionPages: true, liveScores: true }).map((l) => l.href);
    expect(all).toEqual(['/services/', '/videos/', '/pricing/', '/tournaments/', '/matches/', '/players/', '/competitions/', '/scores/', '/about/', '/contact/']);
  });
  it('the shipped build links both (competitionPages and liveScores are on)', () => {
    const shipped = shippedNavFlags();
    expect(shipped.competitionPages).toBe(true);
    expect(shipped.liveScores).toBe(true);
    expect(headerNavFor().map((l) => l.href)).toEqual(expect.arrayContaining(['/competitions/', '/scores/']));
  });
});

describe('robots sitemap line', () => {
  const site = 'https://example.test';
  it('whenever indexing is allowed (the index leaves the archive sitemaps out while the archive is off, D-173)', () => {
    expect(robotsSitemapUrl({ allowIndexing: true, archivePages: true, site })).toBe('https://example.test/sitemap-index.xml');
    expect(robotsSitemapUrl({ allowIndexing: true, archivePages: false, site })).toBe('https://example.test/sitemap-index.xml');
    expect(robotsSitemapUrl({ allowIndexing: false, archivePages: true, site })).toBeNull();
    expect(robotsSitemapUrl({ allowIndexing: true, archivePages: true, site: undefined })).toBeNull();
  });
  it('robots.txt text carries the line only then', () => {
    expect(robotsTxt({ allowIndexing: true, sitemapUrl: robotsSitemapUrl({ allowIndexing: true, archivePages: true, site }) })).toContain('Sitemap: https://example.test/sitemap-index.xml');
    expect(robotsTxt({ allowIndexing: false, sitemapUrl: robotsSitemapUrl({ allowIndexing: false, archivePages: true, site }) })).toBe('User-agent: *\nDisallow: /\n');
  });
});
