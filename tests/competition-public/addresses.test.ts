// D-159: the addresses around the hub: /tournaments/<slug>/... redirects, the sitemap, and the writer that reads the built pages.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sitemapIndexEntries } from '../../src/lib/archive/sitemap';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { buildTournamentRedirects } from '../../src/lib/competition/public/redirects';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { competitionSitemapUrls } from '../../src/lib/competition/public/sitemap';

const ORIGIN = 'https://example.test';

describe('buildTournamentRedirects', () => {
  const built = (over: Partial<Parameters<typeof buildTournamentRedirects>[0]> = {}) => ({
    competitions: new Map([
      ['demo-cup', new Set(['ms', 'draws', 'entries', 'matches'])],
      ['own-page', new Set<string>()],
      ['submit', new Set<string>()],
      ['rankings', new Set<string>()],
    ]),
    tournaments: new Set(['own-page', 'submit']),
    register: new Set(['demo-cup']),
    ...over,
  });

  it('the tournament and its tabs go to the real address; a tab without a page goes to the Overview', () => {
    const { rules, left } = buildTournamentRedirects(built(), { max: 100 });
    expect(left).toBe(0);
    expect(rules.every((r) => r.status === 308)).toBe(true);
    expect(Object.fromEntries(rules.map((r) => [r.from, r.to]))).toEqual({
      '/tournaments/demo-cup/': '/competitions/demo-cup/',
      '/tournaments/demo-cup/entries/': '/competitions/demo-cup/entries/',
      '/tournaments/demo-cup/draws/': '/competitions/demo-cup/draws/',
      '/tournaments/demo-cup/matches/': '/competitions/demo-cup/matches/',
      '/tournaments/demo-cup/live/': '/competitions/demo-cup/',
      '/tournaments/demo-cup/winners/': '/competitions/demo-cup/',
      '/tournaments/demo-cup/register/': '/register/demo-cup/',
    });
    expect(buildTournamentRedirects(built({ register: new Set() }), { max: 100 }).rules.find((r) => r.from.endsWith('/register/'))?.to).toBe('/competitions/demo-cup/');
  });

  it('over the limit every tournament keeps its own address first, and an archive rule is never doubled', () => {
    const many = built({ competitions: new Map(['a', 'b', 'c'].map((s) => [s, new Set<string>()])) });
    const { rules, left } = buildTournamentRedirects(many, { max: 4 });
    expect(rules.map((r) => r.from)).toEqual(['/tournaments/a/', '/tournaments/b/', '/tournaments/c/', '/tournaments/a/entries/']);
    expect(left).toBe(17);
    expect(buildTournamentRedirects(many, { max: 4, takenFrom: new Set(['/tournaments/a/']) }).rules[0]!.from).toBe('/tournaments/b/');
  });

  it('the build step writes them from the built pages, also when the archive is left out of the release build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ps-redirects-'));
    try {
      for (const page of ['competitions', 'competitions/demo-cup', 'competitions/demo-cup/draws', 'competitions/rankings', 'tournaments', 'tournaments/submit']) {
        mkdirSync(join(dir, 'static', page), { recursive: true });
        writeFileSync(join(dir, 'static', page, 'index.html'), '<!doctype html>');
      }
      const out = join(dir, 'rules.json');
      execFileSync(process.execPath, ['scripts/write-archive-redirects.mjs', '--out', out, '--static', join(dir, 'static')], { env: { ...process.env, PS_STRICT: '1', PS_ARCHIVE_SOURCE: '' }, stdio: 'pipe' });
      const rules = JSON.parse(readFileSync(out, 'utf8')) as { from: string; to: string; status: number }[];
      expect(rules).toContainEqual({ from: '/tournaments/demo-cup/', to: '/competitions/demo-cup/', status: 308 });
      expect(rules).toContainEqual({ from: '/tournaments/demo-cup/draws/', to: '/competitions/demo-cup/draws/', status: 308 });
      expect(rules).toHaveLength(7);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('competitionSitemapUrls', () => {
  const real = { ...buildCompetitionSite(seedCompetitionData(), { source: 'supabase' }) };

  it('never lists the fictional seed, and nothing without a tournament', () => {
    expect(competitionSitemapUrls({ ...real, source: 'seed' }, ORIGIN)).toEqual([]);
    expect(competitionSitemapUrls({ ...real, tournaments: [], listOnly: [] }, ORIGIN)).toEqual([]);
  });

  it('lists the hub, its real tabs and its events once each, with a date only from a confirmed result', () => {
    const urls = competitionSitemapUrls(real, ORIGIN);
    const locs = urls.map((u) => u.loc.replace(ORIGIN, ''));
    expect(new Set(locs).size).toBe(locs.length);
    expect(locs).toEqual(expect.arrayContaining(['/competitions/', '/competitions/demo-corporate-shuttle-league-2026/', '/competitions/demo-corporate-shuttle-league-2026/winners/', '/competitions/sample-city-open-2026/ms/']));
    expect(locs).not.toContain('/competitions/sample-city-open-2026/winners/');
    expect(locs.some((l) => l.endsWith('/live/') || l.startsWith('/players/'))).toBe(false);
    expect(urls.find((u) => u.loc.endsWith('/mock-winter-cup-2027/'))?.lastmod).toBeNull();
    expect(urls.find((u) => u.loc.endsWith('/sample-city-open-2026/ms/'))?.lastmod).toBe('2026-11-07');
    const index = sitemapIndexEntries({ grid: [], players: [], tournaments: [] } as never, [], ORIGIN, false, urls);
    expect(index.at(-1)?.lastmod).toBe('2026-11-07');
  });
});
