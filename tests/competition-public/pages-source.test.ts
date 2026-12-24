// Static checks of the competition page sources (the built output is checked by tests/build/* after the lead's build):
// no raw HTML injection, no hand-typed owner marker, no "Live" wording, no player link, no hand-written internal page link, no client
// JavaScript, noindex for sample data, and the strict-build refusal of the seed.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const DIR = join(ROOT, 'src', 'pages', 'competitions');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(DIR).filter((f) => f.endsWith('.astro'));
const routes = files.filter((f) => !relative(DIR, f).startsWith('_'));
const FIXED_ROUTE = join(DIR, '[...page].astro');
/** Everything that renders a whole page: the routes, except the fixed-page switch, plus the two fixed page bodies in _parts/. */
const pages = [
  ...routes.filter((f) => f !== FIXED_ROUTE),
  join(DIR, '_parts', 'CompetitionIndexPage.astro'),
  join(DIR, '_parts', 'CompetitionRankingsPage.astro'),
  join(DIR, '_parts', 'TournamentHubPage.astro'),
  join(DIR, '_parts', 'TournamentListingPage.astro'),
].filter((f) => f !== join(DIR, '[tournament]', 'index.astro')); // the tournament route only picks the hub or the listing page (D-140)
const read = (f: string): string => readFileSync(f, 'utf8');

describe('competition page sources', () => {
  it('has the routes of the tabs (D-159), the two fixed page bodies and the notice', () => {
    expect(routes.map((f) => relative(DIR, f).split('\\').join('/')).sort()).toEqual([
      '[...page].astro',
      '[tournament]/[event].astro',
      '[tournament]/draws.astro',
      '[tournament]/entries.astro',
      '[tournament]/index.astro',
      '[tournament]/live.astro',
      '[tournament]/matches.astro',
      '[tournament]/players.astro',
      '[tournament]/seeds.astro',
      '[tournament]/winners.astro',
    ]);
    for (const p of pages) expect(files).toContain(p);
    expect(files.some((f) => f.endsWith('CompetitionSampleNotice.astro'))).toBe(true);
  });

  it('the fixed pages are generated only through competitionFixedPaths (none in a build without competition pages)', () => {
    const src = read(FIXED_ROUTE);
    expect(src).toContain('getStaticPaths = (() => competitionFixedPaths())');
    expect(src).toContain('<CompetitionIndexPage />');
    expect(src).toContain('<CompetitionRankingsPage />');
    // no static index.astro or rankings.astro that would always be built
    expect(routes.some((f) => ['index.astro', 'rankings.astro'].includes(relative(DIR, f)))).toBe(false);
  });

  it('the event, tournament and matches pages say when the snapshot was taken', () => {
    for (const f of [join(DIR, '[tournament]', '[event].astro'), join(DIR, '_parts', 'TournamentHubPage.astro'), ...['draws.astro', 'entries.astro', 'matches.astro', 'players.astro', 'seeds.astro', 'winners.astro'].map((x) => join(DIR, '[tournament]', x))]) {
      const src = read(f);
      expect(src).toContain('updatedText(generatedAt)');
      expect(src).toContain('data-updated-note');
    }
  });

  it('every page of a tournament carries the tab bar with its own tab, and says Cancelled or Postponed', () => {
    const tab: Record<string, string> = { 'draws.astro': 'draws', 'entries.astro': 'entries', 'matches.astro': 'matches', 'players.astro': 'players', 'seeds.astro': 'seeds', 'winners.astro': 'winners' };
    for (const [file, key] of Object.entries(tab)) expect(read(join(DIR, '[tournament]', file))).toContain(`<TournamentTabs tournament={t} current="${key}" />`);
    expect(read(join(DIR, '[tournament]', '[event].astro'))).toContain('<TournamentTabs tournament={t} current="draws" within />');
    expect(read(join(DIR, '_parts', 'TournamentHubPage.astro'))).toContain('<TournamentTabs tournament={t} current="overview" />');
    for (const f of [...Object.keys(tab), '[event].astro'].map((x) => join(DIR, '[tournament]', x)).concat(join(DIR, '_parts', 'TournamentHubPage.astro'), join(DIR, '_parts', 'TournamentListingPage.astro'))) {
      expect(read(f)).toContain('<TournamentStatusNotice status={t.status} />');
    }
    // a tab that may be missing has no page either
    expect(read(join(DIR, '[tournament]', 'entries.astro'))).toContain('site.tournaments.filter(hasEntriesTab)');
    expect(read(join(DIR, '[tournament]', 'winners.astro'))).toContain('site.tournaments.filter(hasWinnersTab)');
    expect(read(join(DIR, '[tournament]', 'players.astro'))).toContain('site.tournaments.filter(hasPlayersTab)');
    expect(read(join(DIR, '[tournament]', 'seeds.astro'))).toContain('site.tournaments.filter(hasSeedsTab)');
  });

  it('the event page: entries once for group events, and no second region named by the bracket heading', () => {
    const src = read(join(DIR, '[tournament]', '[event].astro'));
    expect(src).toContain('const showFlatEntries = e.groups.length === 0;');
    expect(src).toMatch(/\{showFlatEntries && \(/);
    // D-165: a published draw stands above the entry list
    expect(src).toContain('const drawFirst = e.bracket !== null && showFlatEntries;');
    expect(src.indexOf('{drawFirst && (')).toBeLessThan(src.indexOf('{showFlatEntries && ('));
    expect(src).not.toContain('labelledBy="draw-heading"');
  });

  it.each(files.map((f) => [relative(ROOT, f), f]))('%s: no set:html, no typed owner marker, no client script, no player link', (_name, f) => {
    const src = read(f as string);
    expect(src).not.toMatch(/set:html|dangerouslySetInnerHTML/);
    expect(src).not.toContain('TODO' + '(owner)');
    expect(src).not.toMatch(/<script/);
    expect(src).not.toMatch(/\/players\//);
    // internal page links only through the paths module or the page model, never a literal href="/..."
    expect(src).not.toMatch(/href="\//);
    expect(src).not.toMatch(/href=\{`\//);
  });

  it.each(pages.map((f) => [relative(ROOT, f), f]))('%s: noindex for sample data, the sample notice, a canonical path', (_name, f) => {
    const src = read(f as string);
    expect(src).toMatch(/noindex=\{[^}]*source === 'seed'\}/);
    expect(src).toContain('<CompetitionSampleNotice');
    expect(src).toMatch(/canonicalPath=\{/);
  });

  it('the event page never claims a live score itself; the only live element is the gated LiveScores component (D-113)', () => {
    const full = read(join(DIR, '[tournament]', '[event].astro'));
    // the gated component: imported once from components/competition/live/ and placed once with the event id
    expect(full).toContain("import LiveScores from '../../../components/competition/live/LiveScores.astro';");
    expect(full.match(/<LiveScores\b[^>]*\/>/g)).toEqual(['<LiveScores eventId={e.id} />']);
    // everything else on the page: confirmed results only, never "live"
    const src = full
      .split('\n')
      .filter((l) => !/import LiveScores from|<LiveScores eventId=\{e\.id\} \/>/.test(l))
      .join('\n');
    expect(src).toContain('live={false}');
    expect(src).not.toMatch(/live=\{true\}|\blive\b(?!=)/);
  });

  it('the notice prints the owner marker in the strict build for the seed or with the switch off', () => {
    const src = read(join(DIR, '_parts', 'CompetitionSampleNotice.astro'));
    expect(src).toMatch(/strict && \(isSeed \|\| legalOff\)/);
    expect(src).toContain('<Todo what=');
    expect(src).toContain("process.env.PS_STRICT === '1'");
    expect(src).toContain('features.competitionPages !== true');
  });
});
