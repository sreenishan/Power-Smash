// The build gate of the public competition pages (src/lib/competition/in-build.ts): the strict release build carries them only with
// features.competitionPages on; every other build carries them (with the sample notice while the data is the seed).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMPETITION_OUTPUT_PATHS, competitionFixedPaths, competitionInBuild } from '../../src/lib/competition/in-build';
import { FEATURE_INFO, features } from '../../src/content/legal/status';
import { loadCompetitionSite, resetCompetitionSiteCache } from '../../src/lib/competition/public/load';

describe('competitionInBuild', () => {
  it('a non-strict build always carries the pages', () => {
    expect(competitionInBuild({}, { competitionPages: false })).toBe(true);
    expect(competitionInBuild({ PS_STRICT: '0' }, { competitionPages: false })).toBe(true);
    expect(competitionInBuild({ PS_STRICT: 'true' }, { competitionPages: false })).toBe(true);
  });

  it('the strict build carries them only when the switch is exactly true', () => {
    expect(competitionInBuild({ PS_STRICT: '1' }, { competitionPages: false })).toBe(false);
    expect(competitionInBuild({ PS_STRICT: '1' }, { competitionPages: 'true' as unknown as boolean })).toBe(false);
    expect(competitionInBuild({ PS_STRICT: '1' }, { competitionPages: true })).toBe(true);
  });

  it('the switch is ON since 2026-12-17 (owner yes, lawyer check, D-131) and documented', () => {
    expect(features.competitionPages).toBe(true);
    expect(FEATURE_INFO.competitionPages.arrives.trim()).not.toBe('');
    expect(FEATURE_INFO.competitionPages.unlocks).toMatch(/not official BWF/);
  });

  it('the fixed pages (/competitions/, /competitions/rankings/) are not generated at all when the build carries no competition pages', () => {
    // strict release build, switch off: no path, so no competitions folder and no owner marker from these pages
    expect(competitionFixedPaths({ PS_STRICT: '1' }, { competitionPages: false })).toEqual([]);
    expect(competitionFixedPaths({ PS_STRICT: '1' }, { competitionPages: 'true' as unknown as boolean })).toEqual([]);
    const on = competitionFixedPaths({ PS_STRICT: '1' }, { competitionPages: true });
    expect(on).toEqual([
      { params: { page: undefined }, props: { which: 'index' } },
      { params: { page: 'rankings' }, props: { which: 'rankings' } },
    ]);
    expect(competitionFixedPaths({}, { competitionPages: false })).toEqual(on);
  });

  it('the prune list is the one competitions folder, relative and inside the static output', () => {
    expect([...COMPETITION_OUTPUT_PATHS]).toEqual(['competitions']);
    for (const p of COMPETITION_OUTPUT_PATHS) expect(p).not.toMatch(/^\/|\.\./);
  });
});

describe('loadCompetitionSite follows the gate', () => {
  const saved = { strict: process.env.PS_STRICT, source: process.env.PS_COMPETITION_SOURCE, url: process.env.PUBLIC_SUPABASE_URL, key: process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    for (const [name, value] of [['PUBLIC_SUPABASE_URL', saved.url], ['PUBLIC_SUPABASE_PUBLISHABLE_KEY', saved.key]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    if (saved.strict === undefined) delete process.env.PS_STRICT;
    else process.env.PS_STRICT = saved.strict;
    if (saved.source === undefined) delete process.env.PS_COMPETITION_SOURCE;
    else process.env.PS_COMPETITION_SOURCE = saved.source;
    resetCompetitionSiteCache();
  });

  it('strict build with the switch on: the fixed pages are built, and without the supabase source the site is the seed (which the release gate refuses through its sample notice)', async () => {
    process.env.PS_STRICT = '1';
    delete process.env.PS_COMPETITION_SOURCE;
    resetCompetitionSiteCache();
    const site = await loadCompetitionSite();
    expect(site.source).toBe('seed');
    expect(competitionFixedPaths().map((p) => p.props.which)).toEqual(['index', 'rankings']);
    // the switch-off case of the same gate (no path, no page) is pinned with explicit flags above
  });

  it('developer build: the fictional seed, marked as such', async () => {
    delete process.env.PS_STRICT;
    delete process.env.PS_COMPETITION_SOURCE;
    resetCompetitionSiteCache();
    const site = await loadCompetitionSite();
    expect(site.source).toBe('seed');
    expect(site.tournaments.length).toBeGreaterThan(0);
  });

  it('a failed Supabase read falls back to the seed AND is marked as the seed (so the release gate refuses it, never published as real)', async () => {
    process.env.PS_STRICT = '1';
    process.env.PS_COMPETITION_SOURCE = 'supabase';
    process.env.PUBLIC_SUPABASE_URL = 'https://example-project.supabase.co';
    process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY = ['sb', 'publishable', 'FAKE'].join('_');
    vi.stubGlobal('fetch', () => Promise.reject(new Error('network down')));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    resetCompetitionSiteCache();
    const site = await loadCompetitionSite();
    expect(site.source).toBe('seed');
    expect(site.tournaments.length).toBeGreaterThan(0);
  });
});
