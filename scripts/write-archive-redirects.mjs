// Build step: writes the redirect rules as JSON for scripts/finalize-headers.ts (review C2-1; Vercel port, area B):
//   node scripts/write-archive-redirects.mjs [--out <file>] [--static <folder>]
//     default tmp/archive-redirects.json ([{from, to, status}, ...]) and the build output's static folder
// Run it AFTER astro build and BEFORE finalize-headers (which turns the rules into routes in .vercel/output/config.json). The lead chains
// it in scripts/build.mjs and scripts/build-strict.mjs; it is not an npm hook (.npmrc ignore-scripts=true).
//  - The archive's rules: it loads the same provider as the pages, so the rules always match the pages that were built. None while the
//    release build leaves the archive out (D-107).
//  - D-159: /tournaments/<slug>/ to /competitions/<slug>/, read from the pages the build wrote (no second read of the database).
// jiti is used only to import the TypeScript library.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createJiti } from 'jiti';
import { STATIC_DIR } from './lib/output-paths.mjs';

const jiti = createJiti(import.meta.url, { interopDefault: true });
const load = (file) => jiti.import(pathToFileURL(resolve(file)).href);
const option = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return resolve(i > -1 ? process.argv[i + 1] : fallback);
};
const out = option('--out', 'tmp/archive-redirects.json');
const staticDir = option('--static', STATIC_DIR);

const { archiveInBuild } = await load('src/lib/archive/in-build.ts');
const { buildRedirects, REDIRECTS_MAX_LINES } = await load('src/lib/archive/redirects.ts');
const { buildTournamentRedirects } = await load('src/lib/competition/public/redirects.ts');

async function archiveRules() {
  if (!archiveInBuild(process.env)) {
    // the release build leaves the archive out until its legal switch is on (D-107): no archive page, so no archive redirect
    console.log('write-archive-redirects: the archive is left out of this build (D-107); no archive rule.');
    return [];
  }
  const { selectArchiveProvider } = await load('src/lib/archive/select.ts');
  const { buildPublicArchive } = await load('src/lib/archive/model.ts');
  const provider = selectArchiveProvider();
  const raw = await provider.load();
  const result = buildRedirects(buildPublicArchive(raw, { source: provider.id }), raw);
  for (const s of result.skipped) console.warn(`[redirects] ${s}`);
  if (result.errors.length > 0) {
    for (const e of result.errors) console.error(`[redirects] ${e}`);
    process.exit(1);
  }
  return result.rules;
}

/** The folders inside `dir` that hold a page (index.html). */
function pageFolders(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'index.html')))
    .map((d) => d.name);
}

const archive = await archiveRules();
const competitions = join(staticDir, 'competitions');
// ten fewer than the release line: the two fixed admin redirects (finalize-headers) count as well
const tournaments = buildTournamentRedirects(
  {
    competitions: new Map(pageFolders(competitions).map((slug) => [slug, new Set(pageFolders(join(competitions, slug)))])),
    tournaments: new Set(pageFolders(join(staticDir, 'tournaments'))),
    register: new Set(pageFolders(join(staticDir, 'register'))),
  },
  { max: REDIRECTS_MAX_LINES - 10 - archive.length, takenFrom: new Set(archive.map((r) => r.from)) },
);
if (tournaments.left > 0) console.warn(`[redirects] ${tournaments.left} /tournaments/ address(es) left out: the limit is ${REDIRECTS_MAX_LINES} rules (D-009).`);
const rules = [...archive, ...tournaments.rules];
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(rules, null, 2) + '\n', 'utf8');
console.log(`write-archive-redirects: ${rules.length} rule(s) written to ${out} (${archive.length} archive, ${tournaments.rules.length} tournament).`);
