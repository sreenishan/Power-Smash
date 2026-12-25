# DECISIONS - architecture decision records for Power Smash Phase 1

Spec section 0 rule 3 says: deviate from the recommended stack only for a concrete blocker and record every decision with its reason here. These records reconcile the spec with the verified research (`VERIFIED_FACTS.md`, ids `VF-xx`) and the four audits (`SPEC_AUDIT.md`, ids `SA-xx`, `PC-xx`). Milestones `M0`-`M4` are defined in `BUILD_PLAN_PHASE1.md`.

Status values

- **adopted** - a technical decision Claude Code will follow; it costs the owner nothing and changes no public promise.
- **proposed - needs owner approval** - it changes scope, spends money, changes what the owner does, or needs a lawyer or CA. Claude Code builds the safe default but must not treat it as settled.

This file holds D-001 to D-097. D-040 and D-041 were added after Milestone M0 (2026-10-21); the other records were corrected in place where M0 evidence showed the plan was wrong (D-001, D-002, D-003, D-008, D-009, D-016, D-017, D-027, D-030, D-033). D-042 to D-075 were added after Milestone M1 and its review-fix wave (2026-10-21), from the worker notes in `docs/m1/` and the three independent reviews; where one of them changes an older record, that record carries a one-line "Amended by" note and is not rewritten. The "M1 proposal id map" near the end shows where each worker proposal went, and the last section lists what the owner must still answer. D-076 to D-096 were added after the M2/M3 wave and its review (2026-10-22), from `docs/m2/`, `docs/m1/m2b-notes.md`, `docs/m1/m3-slice-notes.md`, `docs/m1/tooling-notes.md`, `docs/m1/fix-forms-notes.md` section 11 and the three M2 reviews (S2-, B2-, C2- ids); the "M2/M3 proposal id map" shows where each worker proposal went. D-097 (2026-10-22) moves hosting from Cloudflare Workers to Vercel on the owner's decision; the older records it changes carry a one-line "Amended by" or "Superseded by" note and are not rewritten.

Rules that apply to every record: no price, fee or tax rate is invented or hardcoded; every number comes from `VERIFIED_FACTS.md` or the spec; where a source is a third-party summary the record says so; nothing here is legal advice.

Index

| ID | Title | Status |
|---|---|---|
| D-001 | Hosting and deploy target: Cloudflare Workers with static assets (Workers-only adapter) | adopted |
| D-002 | Toolchain pins and supply-chain policy | adopted |
| D-003 | Windows 10 tooling gate (G0) and fallback | adopted |
| D-004 | Dev, preview and test database approach (no Docker) | adopted |
| D-005 | Supabase keys, GRANTs, `api` views and function rules | adopted |
| D-006 | Auth, MFA and admin architecture | adopted |
| D-007 | Owner-only admin in Phase 1 | proposed - needs owner approval |
| D-008 | Freshness and rebuild strategy | adopted |
| D-009 | File-count and Workers Free budgets | adopted |
| D-010 | Search design | adopted |
| D-011 | Backups and restore | adopted |
| D-012 | Protected-player (junior) default | proposed - needs owner approval |
| D-013 | Player identity tiers and which pages exist | proposed - needs owner approval |
| D-014 | Takedown: suppression, tombstones, emergency hide | adopted |
| D-015 | Claim, removal and parental-consent verification | proposed - needs owner approval |
| D-016 | YouTube Developer Policy mitigation | proposed - needs owner approval |
| D-017 | Parser redesign, test-first plan and fixtures | adopted |
| D-018 | Content scope: non-Tamil-Nadu, international, team ties | proposed - needs owner approval |
| D-019 | Rights model: organizer permission and licences (BAI) | proposed - needs owner approval |
| D-020 | Payments sequencing | adopted |
| D-021 | Payment and tax record fields (GST, TDS, invoices) | adopted |
| D-022 | Email design | adopted |
| D-023 | Domain purchase path | proposed - needs owner approval |
| D-024 | Sponsor packages and inventory | proposed - needs owner approval |
| D-025 | Lead funnel: WhatsApp-first and short forms | proposed - needs owner approval |
| D-026 | Alerts list: channel and consent | proposed - needs owner approval |
| D-027 | Secrets and environment-variable model | adopted |
| D-028 | Privacy, consent, retention, logs and breach architecture | adopted |
| D-029 | Security baseline | adopted |
| D-030 | Dates, time zone and time-dependent content | adopted |
| D-031 | Sponsor placement delivery and tracking integrity | adopted |
| D-032 | Data-model deltas | adopted |
| D-033 | YouTube sync design details | adopted |
| D-034 | Phase 1 re-sequencing and Definition-of-Done split | proposed - needs owner approval |
| D-035 | Phase 1 scope substitutions and re-timings | proposed - needs owner approval |
| D-036 | Spend triggers and professional help | proposed - needs owner approval |
| D-037 | Compliance additions (e-commerce, IT Rules, SPDI, DPDP dates, CERT-In) | adopted |
| D-038 | Repository, git identity and CI minutes | proposed - needs owner approval |
| D-039 | Uptime monitor for the home page and the lead endpoint | proposed - needs owner approval |
| D-040 | M0 outcomes and toolchain facts | adopted |
| D-041 | Brand token deviations from the spec | proposed - needs owner approval (rasteriser part only; the rest is adopted) |
| D-042 | Lead endpoint: order of checks, idempotency, reference codes and stored data | adopted |
| D-043 | Failure modes: nothing is lost silently, the visitor can always reach the owner | adopted |
| D-044 | Rate limits, flood breaker, hashing and growth control | adopted |
| D-045 | Owner alert content and the Telegram phone switch | proposed - needs owner approval |
| D-046 | A reply time is promised only when the owner supplies it | adopted |
| D-047 | Turnstile test keys work only with an explicit switch | adopted |
| D-048 | Validation: shared rules, client and server parity | adopted |
| D-049 | Supabase access rules and the M1 private tables | adopted |
| D-050 | Consent evidence tables (migration 0002) | adopted |
| D-051 | Portable PostgreSQL to run the migrations on this PC | proposed - needs owner approval |
| D-052 | Form islands: one generic island, layered loading, disabled until loaded | adopted |
| D-053 | Form content deviations from the spec | adopted |
| D-054 | Filming-permission question on the booking form | proposed - needs owner approval |
| D-055 | Link, canonical and enquiry-link policy: trailing slash through one helper | adopted |
| D-056 | Indexing is opt-in per build | adopted |
| D-057 | Hide-section marker policy and the owner-input rule | adopted |
| D-058 | Package and price text: only what is supplied and only what exists | adopted |
| D-059 | Owner-stated figures are dated, and go stale | proposed - needs owner approval |
| D-060 | Site shell deviations from spec sections 6 and 7 | adopted |
| D-061 | Legal pages are data: lawyer flag per page and feature switches | adopted (drafts; lawyer review gate OT-15) |
| D-062 | Legal wording rules: targets not guarantees, recorded practice only, no compliance claims | adopted (drafts; lawyer review gate OT-15) |
| D-063 | Security headers and CSP: one header policy with build-time hashes | adopted |
| D-064 | The privacy scan and the placeholder gate read decoded text | adopted |
| D-065 | Strict gate and the deploy path | adopted (strict-only deploy); proposed - needs owner approval (separate non-strict noindex preview workflow only) |
| D-066 | First-party JavaScript budget: 80 KB gzip, measured "on view", strict | adopted (definition, check, figures); proposed - needs owner approval (Preact option only) |
| D-067 | Health endpoint and the uptime monitor | adopted (health response and keyword); proposed - needs owner approval (monitor tool only) |
| D-068 | Email path: Cloudflare can now send mail from a Worker | proposed - needs owner approval |
| D-069 | `/go/[slug]` redirect rules and the click-log brake | adopted |
| D-070 | Analytics: first-party events and the Cloudflare beacon | adopted |
| D-071 | Owner helper scripts: secrets loader, Telegram chat-id helper, age key helper | adopted |
| D-072 | Backup workflow details | adopted |
| D-073 | Repository secret hygiene | adopted |
| D-074 | Local development environment, Worker runtime variables and the heavy-job lock | adopted |
| D-075 | No real-browser test in M1 until the Playwright download is approved | proposed - needs owner approval (approved and done 2026-10-22, see D-076, D-096) |
| D-076 | Owner answers of 2026-10-22: unknown-age pages, non-Tamil-Nadu events, tooling downloads | adopted (owner answer, 2026-10-22); pending lawyer confirmation for the unknown-age page |
| D-077 | Archive data provider: fictional seed by default, Supabase provider, strict-gate notice | adopted |
| D-078 | Protected players in the archive: minimal pages and what they may show | adopted (lawyer confirms before launch) |
| D-079 | Slugs are opaque for protected content and are persisted | adopted |
| D-080 | Redirects and removed pages: 301 to a neutral noindex page; a real 410 needs a Worker | adopted (neutral page); proposed - needs owner approval (Worker for real 410s) |
| D-081 | Suppression, tombstones, retired videos and the 30-day purge | adopted |
| D-082 | Parser age-token rules fail closed (and the M2b parser choices) | adopted |
| D-083 | Identity resolution: exact aliases, tiers, no similarity merging | adopted |
| D-084 | Sync store contract, quota ledger, classification and sync state | adopted |
| D-085 | Cron entry and sync workflow: built, parked behind the YouTube-API legal switch | adopted |
| D-086 | Admin auth guard: jose, aal2, owner-only, TOTP enrolment rule | adopted |
| D-087 | Admin API and app shape, and where the admin shell is served | adopted (route, island, tokens); proposed - needs owner approval (Cloudflare Access in front of the admin) |
| D-088 | Database RPC set (migration 0008), views, field-lock fix and error codes | adopted |
| D-089 | Sponsor placements: schedule, beacon, path gate, dedupe, limiter, go links | adopted (match-page banner: proposed - needs owner approval) |
| D-090 | CSV injection hardening | adopted |
| D-091 | Owner phone tasks in the admin: enquiries, prices, mark paid, placements | adopted (screens and rules); proposed - needs owner approval (CA: mark-paid meanings; price RPC) |
| D-092 | QR posters | adopted |
| D-093 | New form kinds, /live, and migration numbering (0003 moved) | adopted |
| D-094 | Legal reality guards: what changed | adopted |
| D-095 | Build chain additions: `_redirects` step, jiti, esbuild | adopted |
| D-096 | Browser tests (Playwright and axe) and local PostgreSQL tooling | adopted |
| D-097 | Hosting: Vercel (supersedes D-001) | adopted (owner decision); Pro purchase proposed - needs owner approval |

---

## D-001 Hosting and deploy target: Cloudflare Workers with static assets (Workers-only adapter)

- **Context.** Spec 12.1 recommends Astro with Cloudflare static assets plus Workers; Phase 0 says "Cloudflare projects". `@astrojs/cloudflare` 14.4.1 targets Workers only (Pages support was removed in v13). Cloudflare's own Pages page says to start new projects on Workers. Vercel Hobby is non-commercial. No Free-plan commercial ban was found in Cloudflare's terms, but section 2.2.1(h) bars processing or collecting card data on a web property receiving Free Services.
- **Decision.** Build one Worker with static assets: Astro 7.x, `@astrojs/cloudflare` 14.x, `wrangler deploy`. Create a Worker project, not a Pages project. Prerender every public content page. Use `prerender = false` only for `/go/*`, form endpoints, the beacon, `/api/*`, live status, Razorpay webhooks (P2) and privileged admin actions. Set the adapter's `imageService` to `passthrough` or `compile` (images are external YouTube thumbnails) and do not use Astro sessions (no KV). Launch on the Free plan. The site never renders its own card or UPI-credential fields.
  - **Prerender in Node by default (G0, verified 2026-10-21).** The project sets `prerenderEnvironment: 'node'` (override with `PS_PRERENDER_ENV=workerd`); the adapter's own default is `workerd`. Measured on the dev PC at 15,000 pages: 97.3 s and 754 MB peak with `node` versus 859.8 s and 1,455 MB with `workerd`, with identical output; at 8,000 pages 89.0 s and 671 MB versus 482.6 s and 1,236 MB. Consequence: prerendered pages must not import `cloudflare:workers`; runtime routes (`prerender = false`) still run in workerd. Full numbers: the "G0 outcome" under D-003 and `docs/G0_RESULT.md`.
- **Consequences.** Free limits apply (D-009). A `*.workers.dev` URL exists as a fallback and is marked noindex (D-023). Before Phase 2 go-live, get Cloudflare's written confirmation that Razorpay-hosted Checkout on a Free-plan zone is acceptable, or budget the paid plan (D-036). G0 found that `session: false` in `astro.config.mjs` stops the adapter from provisioning the SESSION KV (the generated config has `kv_namespaces: []`), so no KV-edit scope is expected on the deploy token; the real deploy test from CI is still pending (OT-02).
- **Status.** adopted.
- **Sources.** VF-A2, VF-A3, VF-A10, VF-A11, VF-A21, VF-A23, VF-A27.
- **Superseded by D-097 (2026-10-22).** hosting moves to Vercel (owner decision). The Cloudflare Workers adapter, `wrangler deploy`, `*.workers.dev` fallback and the 20,000-file Free cap no longer apply. Kept as history.

## D-002 Toolchain pins and supply-chain policy

- **Context.** TypeScript 7 breaks `astro check`; Tailwind 4 replaces the old integration; LHCI bundles an old Lighthouse; recent npm worm campaigns spread through install scripts; secrets are present in CI.
- **Decision.**
  - Node 24 with `.nvmrc`; Astro 7.4.x; `@astrojs/cloudflare` 14.4.x; `@astrojs/react` 7.1.x with React 19; Tailwind 4.3.x through `@tailwindcss/vite`, tokens in a CSS `@theme` block (replaces "map into the Tailwind theme"). These are the latest versions found on 2026-10-20 and are targets, not the installed pins.
  - **Versions rule (M0, verified 2026-10-21).** `.npmrc` `min-release-age=7` beats the "latest" list: npm refuses a version published less than 7 days earlier. Several targets above were that new on 2026-10-20, so the first install took lower versions than the targets (for example astro 7.3.8, `@astrojs/cloudflare` 14.3.4, `@astrojs/react` 7.0.1, react 19.3.0, wrangler 4.150.0, vitest 5.0.4). The installed exact versions are in `VERIFIED_FACTS.md` section 1b. Re-check at the start of each milestone (spec rule 4); after any pin moves, re-run the quick G0 checks (dev, build, `wrangler deploy --dry-run`, `check`, `test`). Only the lead changes dependencies. Packages not used yet (Playwright, Lighthouse tooling, `supabase-js`, `zod`, `jose`, TanStack and others) were not installed at M0 close: pin each exact version when it is first needed.
  - **`@types/node` is required.** `@types/node` 24.19.2 was added as an exact-pinned devDependency (type definitions only) because `astro check` on TypeScript 6.0.3 fails on `process` and `node:` imports without it.
  - **TypeScript pinned to ~6.0.3** and `@astrojs/check` 0.9.11; Dependabot or Renovate ignores TypeScript major 7 until Astro announces support.
  - Vitest with its own config that does not load the Cloudflare plugin; Playwright (browsers are about 500 MB: Claude asks before downloading); Lighthouse: try `@lhci/cli` 0.15.1 on Node 24, otherwise run `lighthouse` 13 directly; record the version that produced the 90/95 scores.
  - `.npmrc` with `ignore-scripts=true` (allow-list only packages that need a build step) and `min-release-age=7` (verify with `npm config get min-release-age`; npm 11.19.0 is installed); `npm ci` with a committed lockfile and exact pins; review lockfile diffs; minimal dependencies (React only where an island needs it). **Allow-list at G0: none needed.** `esbuild`, `workerd` and `sharp` arrive as platform packages and run with install scripts off, so no `npm rebuild` was needed; re-confirm on the Linux CI runner at the first CI run.
  - GitHub Actions: pin third-party actions to commit SHAs, `permissions: contents: read` by default, never `pull_request_target` with secrets, no secrets in PR or preview builds.
  - **Secret scanning (corrected 2026-10-21).** GitHub's own secret scanning alerts and push protection are NOT available on a private repository on the Free plan: they belong to GitHub Secret Protection (paid), free for public repositories only (VF-A30). This record used to say they would be on; that is withdrawn. The replacement is **gitleaks in CI** (the `secret-scan` job, `gitleaks/gitleaks-action` pinned to a commit SHA, config `.gitleaks.toml`; no licence key is needed because the repository belongs to a personal account, VF-A31) **plus a local pre-commit hook**. Downloading the gitleaks binary for the hook needs the owner's approval (CLAUDE.md ask-first list); the CI action does not. Until the hook exists, CI is the net. **Never make the repository public to get GitHub's scanning:** the test fixtures contain real players' names (D-017, D-038). Turning on paid Secret Protection would be a spend (D-036).
  - Self-host fonts through Fontsource (Barlow Condensed static 700 and 800, Inter variable, Noto Sans Tamil static 400 and 600); put Noto Sans Tamil in the heading font stack because Barlow has no Tamil glyphs; keep the OFL licence files in `docs/licenses`; Lucide through `@lucide/astro`; `qrcode` with SVG output; a licence checker in CI; a font budget (about 150 KB on a typical English page).
  - Pin `zod`, `jose`, TanStack and react-hook-form at M0 (no versions are given in the inputs).
- **Consequences.** A bare `npm install typescript` is forbidden. `ignore-scripts` needs no allow-list so far (G0); the Linux CI run re-confirms. Versions are re-checked at build time (spec rule 4), and the installed versions can lag the targets by the `min-release-age` window.
- **Amended by D-073 (2026-10-21).** The gitleaks configuration has four more rules (database URL with a password, bare Telegram token, Turnstile secret shape, Resend key) and `.gitignore` gained secret-file and scratch-file patterns.
- **Status.** adopted.
- **Sources.** VF-A4, VF-A5, VF-A27, VF-A30, VF-A31, VF-F13, VF-F14, pinned versions table (section 1) and installed versions (section 1b), SA-M27, SA-N14 to SA-N19; D-040.
- **Amended by D-097 (2026-10-22).** `@astrojs/cloudflare` and `wrangler` pins are replaced by `@astrojs/vercel` (the pin is set by the lead under the 7-day rule); the `.npmrc` policy is unchanged.
- **Amended 2026-10-30 (Dependabot review, PRs #2 to #6).**
  - `@types/node` follows the Node major the site runs on (`.nvmrc`, 24). Dependabot ignores its majors (PR #5 proposed 26.x and was closed).
  - The Vercel functions are built for the same major: the adapter takes it from the build machine, and every workflow sets Node up from `.nvmrc`. `tests/build/function-runtime.test.ts` fails if a function's runtime or the `@types/node` major ever differs from `.nvmrc`.
  - The locked Vercel CLI (`ci/vercel-cli`) is used only when the installed copy is exactly the pinned version, so a copy left from before a bump is refused, never used silently with real secrets.
  - The preview workflow skips Dependabot's branches, which get no Actions secrets and could only fail.

## D-003 Windows 10 tooling gate (G0) and fallback

- **Context.** Wrangler and workerd officially support macOS 13.5+, Windows 11 and Linux glibc 2.35, not Windows 10. The dev machine is Windows 10 Pro build 19042 with an Intel i3-4030U (2 cores, 4 threads) and 8.1 GB RAM (planned as "7.9 GB and 4 CPUs", corrected from the G0 measurements); the project path contains a space; no Docker. `astro dev`, `astro preview` and prerendering run in workerd by default.
- **Decision.** M0 starts with a 2-4 hour smoke test, a **go/no-go gate (G0)**, before any feature work:
  1. Scaffold Astro 7 with the adapter (test inside the current spaced path first).
  2. `astro dev` and `astro build` with 8,000-15,000 generated pages; record peak RAM and time with `prerenderEnvironment` set to `node` and to `workerd`; set `NODE_OPTIONS=--max-old-space-size=4096` if needed.
  3. `wrangler deploy --dry-run`, then a real hello-world deploy to workers.dev **from GitHub Actions**.
  4. Vitest, `astro check` (TypeScript 6.0.3), Playwright smoke, Lighthouse on Node 24.
  - Pass: dev server starts and stays up, build completes, dry-run works. If it fails, take the fallback ladder in order: (a) `prerenderEnvironment: node` plus preview URLs instead of local workerd; (b) all builds, deploys and heavy suites on Linux in GitHub Actions, the PC only edits code and runs unit tests, Claude verifies through preview URLs; (c) only with the owner's approval, WSL2 (the Windows 10 floor for WSL2 is unverified and the machine has about 8 GB RAM) or a Windows 11 upgrade; (d) otherwise stop and report.
  - Repo hygiene: `.gitattributes` with `* text=auto eol=lf`; `git config core.longpaths true`; Node or `tsx` scripts and `cross-env` only (no POSIX-only shell in npm scripts); move the repo to a path without a space (for example `C:\dev\power-smash`) only if a tool fails because of the space; a Windows Defender exclusion only with the owner's approval.
- **Consequences.** About half a day of M0 is the gate; fallback (b) makes local iteration slower but removes the OS risk. Any outcome is recorded here.
- **Status.** adopted. Outcome: PASS on 2026-10-20 (local checks); see "G0 outcome" below, `docs/G0_RESULT.md` and D-040.
- **Sources.** VF-A6 to VF-A9, VF-A24, VF-A27, VF-A28; SA-C13.

### G0 outcome (2026-10-20)

- **Verdict: PASS (local checks).** Wrangler and workerd run on this Windows 10 build 19042 PC (i3-4030U, 8.1 GB, Node 24.20.0), in the spaced path, with Astro 7.3.8 and `@astrojs/cloudflare` 14.3.4. The fallback ladder was not needed. Full evidence: `docs/G0_RESULT.md`. Still PENDING because they need the owner: the real hello-world deploy from GitHub Actions (OT-02), the Playwright smoke test and Lighthouse (500 MB browser download needs approval), and build timing on a GitHub runner (VF-A24).
- **Measured.** `astro dev` ready in 26-30 s and stayed up 62.5 s with every fetch of the hello page, a generated page and `/api/health` returning 200, for both prerender modes (peak 974-1,200 MB); `astro preview` ready in 12 s. `astro build` (exit 0 each time, `NODE_OPTIONS` never needed): 8,000 pages 482.6 s / 1,236 MB peak with `workerd` and 89.0 s / 671 MB with `node`; 15,000 pages 859.8 s / 1,455 MB with `workerd` and 97.3 s / 754 MB with `node`. Output HTML is identical in both modes. `wrangler deploy --dry-run` (no login) exit 0: 655 KiB bundle, 660 KiB / gzip 172 KiB total upload, no KV; 73 s at 8,000 pages and 153 s at 15,000 pages. `astro check` on TypeScript 6.0.3: 0 errors (48.9 s). Vitest with its own config (no Cloudflare plugin): green.
- **File count (D-009).** One page is one file, so `dist/client` holds pages plus about 10 files: 8,008 uploaded assets at 8,000 pages (40% of the 20,000 Free limit) and 15,008 at 15,000 pages (75%; about 15,025 files in all of `dist/` with the server folder). 15,000 pages therefore exceed the D-009 fail line of 14,000, and the budget is in effect a page budget (about 14,000 pages minus search index, fonts, sitemaps and other assets). The D-009 gate must count regular files in `dist/client` only: wrangler's "Read N files" line also counts folders (30,012 for 15,000 pages) and overstates by about 2x. Expected real page counts are unknown until M2 profiling (about 1,900 videos). If the plan total nears 14,000, trim pages (D-013 tiers) or take Workers Paid (100,000 files, D-036).
- **Install-script allow-list needed: none.** `esbuild`, `workerd` and `sharp` arrive as platform optional dependencies (`@esbuild/win32-x64`, `@cloudflare/workerd-windows-64`, `@img/sharp-win32-x64`) and run with `ignore-scripts=true`; no `npm rebuild` was needed. Re-confirm on the Linux CI runner at the first CI run. One dependency was added: `@types/node` 24.19.2 (devDependency, exact, type definitions only), because `astro check` on TypeScript 6.0.3 fails on `process` and `node:` imports without it.
- **Final adapter config.** `cloudflare({ imageService: 'passthrough', prerenderEnvironment })` with `prerenderEnvironment` defaulting to **`node`** (override: `PS_PRERENDER_ENV=workerd`; reason: 5.4x to 8.8x faster and about half the memory, same output; consequence: prerendered pages must not import `cloudflare:workers`; runtime routes still run in workerd). `session: false` in `astro.config.mjs`, which the Astro 7.3.8 config accepts: without it the adapter adds an auto-provisioned `SESSION` KV binding; with it the generated config has `kv_namespaces: []`, so the D-001 risk of a KV-edit scope on the deploy token goes away. `wrangler.jsonc`: `name` `power-smash`, `main` `@astrojs/cloudflare/entrypoints/server` (Astro docs value; Cloudflare's own Astro guide still shows the older `./dist/_worker.js/index.js` setup), `compatibility_date` `2026-10-01` (the installed workerd is dated 2026-10-06, so the real date would be in its future), `compatibility_flags` `["nodejs_compat"]`. `output` stays the default (static) with `prerender = false` on runtime routes. No `.assetsignore` is hand-written: the adapter generates it.
- **Cron Triggers on Workers Free (official limits page, https://developers.cloudflare.com/workers/platform/limits/).** Available: 5 Cron Triggers per account (Paid 250) and 10 ms CPU per invocation (Paid 30 s under a 1-hour interval, 15 min otherwise). D-008's Worker crons (5-minute dispatcher, 10-15 minute RSS detector) fit within 5. The adapter's default entry exports only `fetch`, so the cron milestone needs a custom entry file (`scheduled` plus `fetch` re-exported from `@astrojs/cloudflare/handler`) or a second small Worker; not tested in G0. Whether cron runs count toward the 100,000 requests a day is unverified.
- **Recommended change to the ladder.** Fallback (a) (`prerenderEnvironment: node`) is adopted as the default now, because it is faster, not because anything failed; the ladder's remaining steps (b) to (d) stay as written for the case where a later Wrangler, workerd or Vite release breaks on Windows 10 (Wrangler officially supports Windows 11 only, so keep production builds and deploys in CI, D-008). Re-run the dev and dry-run checks whenever Astro, the adapter, Wrangler or workerd pins move. Add to the Pass line: the D-009 file count is taken from `dist/client` regular files.
- **Amended by D-097 (2026-10-22).** the wrangler and workerd Windows 10 question is moot for the host (builds run on Vercel or GitHub Linux runners). G0 stays as the record of the local toolchain; whether `vercel build` runs locally on Windows 10 is unverified (VF-V7).

## D-004 Dev, preview and test database approach (no Docker)

- **Context.** Spec 12.3 assumes "Local (Supabase CLI)". `supabase start` needs Docker; none is installed and the machine is too small for the full stack plus tooling. Free Supabase allows two active projects. Region cannot be changed after creation.
- **Decision.**
  - Exactly two Free projects, both in **South Asia (Mumbai, ap-south-1)**: `powersmash-prod` and `powersmash-dev`. At creation leave "Automatically expose new tables" **unchecked**. Run the documented opt-in default-privileges SQL in dev on day 1 so dev behaves like production.
  - Dev holds fictional seed data only (never the real WhatsApp number, the personal Gmail or real titles). Previews (Workers version preview URLs, posted in chat) use dev, send `X-Robots-Tag: noindex`, use Cloudflare's Turnstile test keys and a wildcard Auth redirect pattern.
  - The CLI is a dev dependency (`npx supabase`): `link`, `db push`, `migration list`, `gen types --linked`. Do not plan on `db pull`, `db diff`, `db dump`, `db reset` or `start` locally.
  - RLS and grant tests, migration replay from empty, and the restore drill run in GitHub Actions on Ubuntu (Docker is available there). CI refuses to run migrations against production except from `main`.
  - The sync writes a `sync_runs` row on every run (a real database write) so production never pauses; dev will pause when idle (document "Resume project").
  - Docker is never installed on the owner's PC.
  - **Worker placement hint.** Workers that call the Supabase Mumbai database get a Cloudflare placement hint (`placement.region` in the form `aws:<region>`, or `placement.host` / `placement.hostname` probes) or Smart Placement. Checked against Cloudflare's official Smart Placement docs on 2026-10-20: available on all Workers plans; does not apply to static assets, which are always served nearest the visitor. The docs' region examples do not include `ap-south-1` (they point to the AWS, GCP and Azure region lists), so M0 tests that the hint is accepted and measures the latency before keeping it (SPEC_AUDIT section 6 item 3).
- **Consequences.** The two-project cap leaves no scratch project (see D-011). The owner must have no other Free Supabase projects. Dev is shared by all previews.
- **Amended by D-047 and D-074 (2026-10-21).** Previews and local runs may use Cloudflare's Turnstile test secrets only with `TURNSTILE_ALLOW_TEST_KEYS=true`; the local `.env` holds fake and published-test values only.
- **Status.** adopted.
- **Sources.** VF-A9, VF-A26, VF-B1, VF-B2, VF-B6, VF-B15; SA-C13, SA-M10, SA-N11, SA-N17.
- **Amended by D-097 (2026-10-22).** previews are Vercel preview deployments behind Vercel Authentication, not Workers version preview URLs; the Worker placement hint is replaced by the function region `bom1`.

## D-005 Supabase keys, GRANTs, `api` views and function rules

- **Context.** RLS cannot hide columns. Views bypass RLS by default (lint 0010). The Data API stopped auto-exposing tables (new projects since 2026-05-30; all existing projects 2026-10-30). Function `EXECUTE` is granted to PUBLIC by default and this change does not close it. New projects only have publishable and secret keys. The Data API returns at most 1,000 rows per request.
- **Decision.**
  1. Env names: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` (value `sb_publishable_...`), `SUPABASE_SECRET_KEY` (value `sb_secret_...`); legacy `anon` and `service_role` names are not used (D-027).
  2. Every migration that creates a table, view, function or sequence enables RLS, adds policies and includes explicit GRANTs. `REVOKE ALL` on all base tables from `anon` and `authenticated`; `service_role` gets only what Workers and the sync need; prefer uuid or identity keys (sequence USAGE).
  3. Public data is exposed only through views in a dedicated `api` schema with explicit column lists (no `select *`), filtering `visibility = 'public'`, parse status and age status, and applying protected-player masking inside the SQL. Views are owned by a restricted role without BYPASSRLS; `anon` gets SELECT on these views only. The Supabase lint 0010 warning on these deliberate views is a documented exception; where a view can be `security_invoker = on` with column-level grants without breaking the masking, prefer that. Private contact data lives in separate tables (`tournament_private`, `sponsor_contacts` and similar) that `anon` cannot reach.
  4. Functions live in an unexposed schema (`app`) where possible. Any function in an exposed schema gets `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` and then explicit grants; SECURITY DEFINER only with a fixed `search_path`.
  5. The static build reads the `api` views with the **publishable key**; the build job never holds the secret key.
  6. CI tests: (a) as `anon` through PostgREST, `select *` on every base table fails; (b) each `api` view's columns equal a committed allowlist and no column is named like phone, email or contact; (c) every RPC outside an allowlist is denied to `anon`; (d) `POST /auth/v1/signup` is rejected; (e) from M2, editor-role attempts on `profiles.role`, subscribers, leads and audit rows are denied.
  7. Every list read uses a paginated helper (`.range()` pages of 1,000, stable order) and CI asserts the fetched count equals `count(*)`; a fixture with more than 1,000 rows proves it.
  8. Install `pg_trgm` and `unaccent` in the `extensions` schema and schema-qualify calls; test `similarity()` on three Tamil strings on the real instance (D-017).
- **Consequences.** More migration boilerplate; M0 builds the test harness first so every later table is checked automatically.
- **Amended by D-049 (2026-10-21).** The M1 private tables (leads, events and others) live in schema `public` with RLS, no policies and `service_role`-only grants; `api` stays for public views.
- **Status.** adopted.
- **Sources.** VF-B7 to VF-B9, VF-B11, VF-B16; SA-C04, SA-M51.

## D-006 Auth, MFA and admin architecture

- **Context.** The SPA could call PostgREST directly; sign-ups may be open; the default Auth SMTP cannot invite users; role claims could come from user-editable metadata; MFA is not enforced by Supabase; the Worker's JWT method is unspecified.
- **Decision.**
  - Sign-ups disabled; users are created from the dashboard or Admin API (the owner's M0 login is the owner user created in the Supabase dashboard), or invited after Resend SMTP is configured at M1 go-live (D-022; needs a verified domain). First owner bootstrap plus a TOTP enrolment page in the admin; the owner enrols **two TOTP factors** (phone plus a second device); a RUNBOOK "MFA reset" procedure uses the service role.
  - Role comes only from `profiles.role` through a SECURITY DEFINER function in an unexposed schema (never `user_metadata`). Owner-only tables, RPCs and every Worker endpoint require `aal2`.
  - Workers verify bearer JWTs with `jose` against the project's JWKS (or `getClaims`), check `exp`, `iss` and `aud`, then look up the role; the secret and publishable keys are never used as bearer tokens. CORS allows only the admin origin; bearer-header auth, no cookies.
  - Admin is its own Vite and React SPA with hash routing, emitted under `/admin/`, served from its own hostname `admin.<domain>` (the `/admin/` path on workers.dev until the domain is live). `_headers` and middleware: noindex, no-store, `frame-ancestors 'none'`, strict CSP; no `dangerouslySetInnerHTML` anywhere.
  - Single-table edits go straight under RLS. Multi-table or privileged actions are SECURITY DEFINER RPCs (`merge_players`, `split_player`, `rename_player`, `approve_tournament`, `mark_paid`, `emergency_hide`) that run in one transaction, check role and `aal`, and write the audit entry.
  - Audit through generic AFTER triggers using `auth.uid()`; append-only (REVOKE UPDATE, DELETE, TRUNCATE from app roles); diffs redact phone and email; Telegram alert on role changes, CSV exports and UPI or WhatsApp setting changes.
- **Consequences.** Slightly more database code; admin cannot be bypassed from the browser; a lost phone is recoverable.
- **Amended by D-086 and D-087 (2026-10-22).** the admin API is one same-origin route, TOTP enrolment is gated by `session.enrolCheck`, and the owner turns Supabase TOTP enrolment off after enrolling.
- **Status.** adopted.
- **Sources.** VF-B5, VF-B12, VF-B13; SA-C05, SA-M24, SA-M25.

## D-007 Owner-only admin in Phase 1

- **Context.** Editors could read leads, subscribers and contacts and export CSVs. The permission matrix and RLS tests do not exist yet.
- **Decision.** Define both roles in `profiles.role` but create only `owner` accounts in Phase 1. Enabling `editor` waits for the table-by-role-by-operation matrix and the CI RLS tests to pass. The spec's "Users and audit" area ships as owner management plus the audit viewer. A named deputy for takedowns is handled outside the admin (D-014).
- **Consequences.** No delegated admin at launch; all review work lands on the owner (capacity risk in the plan).
- **Status.** proposed - needs owner approval.
- **Sources.** SA-C05; privacy audit SEC-06.

## D-008 Freshness and rebuild strategy

- **Context.** Spec 12.2 says "at most one build per 10 minutes" but defines no debounce owner, build host or Publish-now authentication. GitHub Free gives 2,000 private minutes a month; scheduled runs can be delayed or dropped; Workers Builds is a second 3,000-minute pool with Deploy Hooks. A 10-minute floor is a ceiling, not a cadence.
- **Decision.**
  - **Production deploys happen only from CI**, never from the laptop. One path: `deploy.yml` with `concurrency: {group: deploy, cancel-in-progress: false}` and a scoped `CLOUDFLARE_API_TOKEN`.
  - **Dirty flag.** `site_state(id=1, dirty_since, last_build_started, last_build_status, last_sync_ok_at, known_video_ids)` and a SQL function `mark_dirty()`. "Public content changed" means a new, removed or hidden video, or an edit to a player, tournament, match or product, or a publish or hide action. Placements, live status, the announcement bar and the sponsor schedule are dynamic and never mark dirty. View-count drift alone marks dirty at most once per 24 hours.
  - **Trigger.** A Cloudflare Worker Cron Trigger runs every 5 minutes; if dirty and at least 10 minutes since the last build start it calls GitHub `workflow_dispatch` (fine-grained token, Actions write on one repo, stored as the Worker secret `REBUILD_DISPATCH_TOKEN`, OT-42). Verified 2026-10-21 (VF-A32): GitHub's "Create a workflow dispatch event" needs only **Actions: write**, whereas "Create a repository dispatch event" needs **Contents: write**, which would also let the token push code. So the trigger is `workflow_dispatch` only and `deploy.yml` has no `repository_dispatch` trigger. The workflow stamps `last_build_started` at start and clears `dirty_since` at the end only if it was not set again during the build.
  - **Publish now** is a Worker endpoint that verifies JWT, role and `aal2` and dispatches immediately (the concurrency group serialises). Hide and takedown actions call it automatically (D-014).
  - **Nightly deploy** at 00:30 IST (`0 19 * * *` UTC) always rebuilds. **Sync** every 6 hours at an off-peak minute (for example `17 */6 * * *`) as the safety net; a sync that changed public content builds and deploys inline.
  - **RSS detector.** A Worker cron every 10-15 minutes fetches the channel RSS, compares video IDs with `known_video_ids` and dispatches sync and deploy on a new ID; it costs no Actions minutes when nothing is new. RSS is best-effort and never fails a sync.
  - **Service-level target (proposed, to be timed with an unlisted upload):** a new public video is live within 45 minutes on 95% of uploads, 7 hours worst case if the detector fails. DoD 3 is reworded to this.
  - **Dead-man switch.** Alert by Telegram and email if there is no successful sync for 8 hours.
  - **Build host.** Default is GitHub Actions. M0 measures real build minutes; if 6-10 builds a day at the measured length would use more than 60% of the 2,000 free minutes, move the production build to Workers Builds (a 3,000-minute pool; the Deploy Hook becomes the single trigger; `.nvmrc` pinned; build variables are not visible at runtime; the secret key never enters the build). The repo stays private.
  - **Rollback and gate.** Roll back with `wrangler versions rollback` or by redeploying the previous commit. Before a new version takes traffic: HTTP 200 on 10 key URLs, the file-count budget (D-009) and the privacy scan; a failing gate keeps the previous deploy live and alerts the owner.
  - **Cron Triggers on Workers Free (checked at G0, verified 2026-10-21, VF-A28).** The Free plan allows **5 Cron Triggers per account** and **10 ms of CPU per invocation** (Paid: 250 triggers; 30 s for a schedule under 1 hour, 15 min otherwise). The two Worker crons above (5-minute dispatcher, 10-15 minute RSS detector) use 2 of the 5 (3 if the dead-man switch also runs as a Worker cron); one cron expression can also serve several jobs if the handler checks the time. The dispatcher and detector must keep parsing tiny (CPU time, not waiting for the network, is what counts; not re-tested). Whether cron runs count toward the 100,000 requests a day is unverified. **Custom Worker entry needed:** the adapter's default entry exports only `fetch`, so the cron milestone (M2a, with the RSS detector) needs a custom entry file that exports `scheduled` and re-exports `fetch` from `@astrojs/cloudflare/handler`, or a second small Worker. This was not tested in G0; decide and test it at M2a. Fallback if crons do not fit: the 6-hourly schedule plus a manual Sync now.
- **Consequences.** A new upload is not instant; minutes are budgeted (D-038); the Worker holds a dispatch token. M0 did not measure build minutes on a GitHub runner (needs the repository and OT-02): the build-host rule above still waits for that measurement.
- **Amended by D-065 (2026-10-21).** `deploy.yml` runs only the strict build, and only from `main`.
- **Amended by D-085 (2026-10-22).** the cron entry is built but parked behind `features.youtubeApiData`.
- **Status.** adopted.
- **Sources.** VF-A15, VF-A16, VF-A18, VF-A25, VF-A28, VF-A32; SA-C11, SA-M04, SA-M08, SA-N22; `docs/G0_RESULT.md` step 7.
- **Amended by D-097 (2026-10-22).** the Worker Cron Trigger (5-minute dirty-flag poll, RSS detector) and `wrangler versions rollback` do not exist on Vercel. Cron is Vercel Cron (Hobby daily only; Pro per minute) or a GitHub Actions `schedule:`; rollback is Vercel Instant Rollback or redeploying a commit. See D-097 and the worker notes in `docs/m3/`.

## D-009 File-count and Workers Free budgets

- **Context.** Workers Free allows 20,000 static files per version and 100,000 requests a day; every form post, `/go` click, beacon and admin call is a billable request; Pagefind adds a file per indexed page; Satori and resvg exceed 10 ms CPU.
- **Decision.**
  - CI counts **regular files in `dist/client`** (the upload set; not folders, not `dist/server`): **warn at 10,000, fail above 14,000** (70% of the cap). Thresholds are unchanged by the G0 findings below. `_redirects` is generated at build with chains collapsed and fails above 1,800 lines (Bulk Redirects beyond); `_headers` stays under 100 rules and middleware sets headers on Worker responses.
  - Posters, creatives, sponsor logos and any P2 OG images come from Supabase Storage (public bucket) or R2, never `dist/`; thumbnails stay on `i.ytimg.com`.
  - P1 uses one branded default OG image. P2 OG images are English-only or rendered at build time in CI and uploaded; they are not rendered per request on Free (about 500 ms CPU measured; Satori's Tamil rendering issue is open); a render test on real Tamil titles comes first.
  - Request budget: one batched beacon per pageview; cache `/api/placements` and live status at the edge; log `/go` clicks with `ctx.waitUntil`; build PDFs in CI or in the browser (print CSS); each endpoint at most 2-3 subrequests; an alert at 70% of the daily quota; Workers Paid is the first paid upgrade (rule in D-036).
  - Build memory: one data snapshot `.cache/snapshot.json` loaded once (no per-page network calls); `NODE_OPTIONS=--max-old-space-size=4096` locally and 6144 in CI. At G0 this was never needed (15,000 pages peaked at 754 MB with `node` prerender and 1,455 MB with `workerd`); keep it as a guard.
  - **Measured file-count facts (G0, verified 2026-10-21; VF-A28, `docs/G0_RESULT.md`).** 15,000 prerendered pages produce 15,010 files in `dist/client` (about 1.0007 files per page): 75% of the Free plan's 20,000-file limit and **above this record's own fail line of 14,000**. 8,000 pages give 8,010 files (40%). Wrangler's "Read N files" line also counts folders (30,012 for the 15,000-page build), about double the real asset count, so it must not be used as the gate. **The file budget is therefore effectively a page budget:** one page is one file, plus about 10 other files, and the one JSON search index (D-010), fonts, `_astro` assets, sitemaps and favicons share what is left below the fail line. The real catalogue is about 1,900 videos and D-012 and D-013 limit player pages to adult-confirmed players, so the expected count is far lower than the 15,000-page stress test; it must still be watched as player and tournament pages are added (M2 profiling gives the first real number). If the planned total nears 14,000, trim pages (the D-013 tiers) or take Workers Paid (100,000 files, D-036). Thresholds unchanged.
- **Consequences.** No per-item images in the bundle; thin endpoints; the page count is the lever that moves the file count.
- **Amended by D-066 (2026-10-21).** The first-party JavaScript budget is defined ("on view", strict, 81,920 bytes gzip) and checked in CI and in the strict build; the file-count thresholds are unchanged and are enforced by the release check (D-065).
- **Status.** adopted.
- **Sources.** VF-A10 to VF-A14, VF-A17, VF-A24, VF-A28; SA-M01, SA-M11, SA-M52.
- **Amended by D-097 (2026-10-22).** the Workers Free 20,000-file cap and 100,000 requests a day are gone. Vercel has no upper limit on build output files; build time (45 minutes) is the constraint. The 10,000 warn / 14,000 fail file budget stays as a soft guard on build time and page count.

## D-010 Search design

- **Context.** Spec 12.1 says Pagefind powers search. Pagefind writes one fragment file per indexed page, its fragment-grouping change is unmerged, and protected players must never be searchable.
- **Decision.** P1 search is one pre-built client-side JSON index (MiniSearch or Fuse, chosen at M2) of public `adult_confirmed` players (display name, `name_normalized`, `latin_key`) and tournaments; its size (the audit estimates 300-500 KB) is unmeasured. Protected and unknown-age players never enter it. `/matches` filters from one JSON of public matches that also excludes protected matches. Pagefind is used only for tournament and match pages **if** the M0 and M2 file counts leave headroom, with a `data-pagefind-body` allow-list and `data-pagefind-ignore="all"` on protected blocks. A CI test loads the built index and asserts that no protected name or slug appears. Zero-result queries are logged under the privacy rules (D-028). Cloudflare Turnstile (D-029) loads on first interaction with a form, not on page load, so no third-party script sits on the page-load path; the JS budget counts first-party JS, measured by a size check (SA-N01).
- **Consequences.** This deviates from spec 12.1 ("Pagefind powers text search") and is recorded under spec rule 3. Tamil queries rely on indexed aliases.
- **Amended by D-066, D-047 and D-052 (2026-10-21).** The JavaScript budget is measured "on view" by `scripts/check-js-budget.ts` (D-066); Turnstile test secrets need an explicit switch (D-047); Turnstile loads on first interaction with a form (D-052).
- **Status.** adopted.
- **Sources.** VF-A12, VF-A13; SA-M01, SA-N01.

## D-011 Backups and restore

- **Context.** Supabase Free has no automatic backups. The direct database host is IPv6-only and GitHub runners are IPv4; the runner ships a PostgreSQL 16 client while new projects are on 17; `supabase db dump` skips `auth` and runs in a container; Storage files are not in backups; dumps contain all personal data.
- **Decision.**
  - `backup.yml` runs weekly (spec), plus an extra dump before every backfill, reparse apply or risky migration. When Supabase Pro starts, its daily backups add a second layer.
  - Plain `pg_dump --format=custom --no-owner` of the whole database including `auth`, through the **session-pooler URI** in `SUPABASE_DB_URL` (port 5432, user `postgres.<project-ref>`), with `postgresql-client-17` installed (confirm the server major under Project Settings > Infrastructure) and a read-only database role where possible.
  - Encrypt with `age` to a public key committed to the repo; the owner keeps the private key offline (sealed copy plus one trusted escrow). Plaintext dumps are never stored.
  - Store as a GitHub artifact with 56-60 days retention in the private repo **and** an off-GitHub copy (the owner's Google Drive; R2 only if the owner accepts adding a card). P1 does not depend on R2.
  - Back up Storage objects separately by listing and downloading through the Storage REST API with the secret key (the S3 route is unverified on Free).
  - Alert on failure and when the newest backup is older than 9 days.
  - **Restore drill (DoD 10), in two parts so the private key never goes online.** (1) **Automated, in CI:** `restore.yml` takes a dump of the **dev** project (made-up data only), encrypted with a separate **drill-only** `age` key pair whose private half is a GitHub secret (it can decrypt made-up data and nothing else), restores it into a Postgres 17 service container, applies `erasure_log`, and asserts row counts, RLS and grants. This proves the restore pipeline on every run. (2) **Manual, once before G3 and after any major schema change:** the owner and Claude restore the **latest real production dump** together at the owner's PC, unlocking it with the owner's offline private key, into a throwaway local PostgreSQL 17 install that Claude asks about first (size and install steps confirmed before asking); the throwaway database and the decrypted file are deleted afterwards and the result is logged. No scratch Supabase project is used (the Free cap is two). The production backups are never decrypted in CI. Supabase-specific restore compatibility (auth and storage role ownership) is untested and kept as a documented residual risk; break-glass is a new project, restore `public`, recreate admin users.
- **Consequences.** The owner must keep the private key safe; restore of `auth` into a Supabase project may need manual steps. DoD 10's "one restore tested" is met by the automated drill (pipeline) plus one manual real-data drill before G3 (data). The manual drill installs software on the owner's PC, so Claude asks first (BUILD_PLAN section e item 9).
- **Amended by D-072 (2026-10-21).** Backup workflow details: the dump is piped into `age` with no plaintext file, and the database password never appears on a command line.
- **Status.** adopted; the manual real-data restore drill needs the owner's approval at M4 (software install on the PC).
- **Sources.** VF-A19, VF-A20, VF-B3, VF-B10, VF-B14; SA-M07.

## D-012 Protected-player (junior) default

- **Context.** DPDP s.9(1) needs verifiable parental consent before processing a child's data and s.9(3) bars tracking and targeted advertising directed at children (binding about 2027-05-13); no exemption fits a sports publisher; legacy children's data is not grandfathered. Spec 15.3's boolean `is_junior` fails open because legacy titles have no age token. The channel's archive makes "unknown age" the majority case. A lawyer's opinion is needed; until then the protective option is the default.
- **Decision.**
  - `players.age_status` is an enum: `adult_confirmed`, `minor_confirmed`, `minor_suspected`, `unknown` (default `unknown`), with `age_signal text[]` recording which rule fired. Signals: age tokens (U-8 to U-19, Sub Junior, Junior, Youth, Cadet, Mini, Under or Below n), BS/GS/BD/GD, tournament level school_college, appearing in a tournament whose categories include an age group, any unmapped age-like word (UNKNOWN_AGE_TOKEN, fail closed). U-21 is not an age signal.
  - **Protected = every status except `adult_confirmed`.** Only an admin review (bulk action) or a verified claim sets `adult_confirmed`; a self-claim alone never lifts a flag. Splits inherit the status; merges take the more restrictive status and are blocked between a minor status and `adult_confirmed` without a logged override.
  - **Protected treatment**, enforced in the `api` view SQL and by a page-level layout flag, with tests: no player profile page; the name appears only as plain text where it occurs; noindex (meta and `X-Robots-Tag`); absent from sitemaps, search and JSON indexes, directory, A-Z, trending, related lists, OG images and every other player's page; no sponsor banner, impression beacon, events, Follow, affiliate link or prefilled share text naming the child; no search-query logging; neutral court graphic instead of the thumbnail on the facade; opaque slugs with no district; matches carrying a **real minor signal** are held in review rather than auto-published.
  - Two settings control protected match pages without code changes: `unknown_match_mode` and `minor_match_mode`, each `noindex_minimal` (page exists, noindex, raw YouTube title, no parsed player links) or `hidden`. **Recommended launch values:** `noindex_minimal` for `unknown`, `hidden` for `minor_suspected` and `minor_confirmed` until a parent opts in (D-015). The owner and the lawyer confirm before the launch gate.
  - M0 reports counts per status so the owner sees the size of the job; the owner's priority adult list (spec input 14) is bulk-confirmed to reduce `unknown`.
  - **Legacy content is not assumed to stay.** The lawyer opines on legacy children's data; plan either a parent-contact and consent backfill or a pre-2027-05-13 policy to blur, unlist or retitle junior-identifiable items; the site cannot recall copies on YouTube, caches or WhatsApp.
  - Owner guide: do not tag or message junior players' own accounts for promotion; any future event registration for juniors comes through a parent (P3).
- **Consequences.** Far fewer player pages and less SEO at launch; owner effort to confirm adults; the "pages indexed" target is re-based (D-013).
- **Amended by D-076 and D-078 (2026-10-22).** the owner confirmed the recommended launch values; an unknown-age player gets a nameless minimal noindex page; the lawyer confirms before launch.
- **Status.** proposed - needs owner approval (owner and lawyer).
- **Sources.** VF-E1 to VF-E5, VF-E19; SA-C01, SA-M21, SA-M31.

## D-013 Player identity tiers and which pages exist

- **Context.** First-name-only names (GANESH, SANTHOSH) identify dozens of people; exact-alias matching would merge them; public pages for thin or wrong identities are SEO and privacy liabilities.
- **Decision.** Implement the tiers of PC-01. A player profile page is generated only when the player is `adult_confirmed` **and** (has a confirmed alias **or** appears in at least 3 matches across at least 2 videos with consistent context) **and** is not provisional. Everyone else appears as plain text on match pages. A tournament page exists when at least 3 matches share a (`series_key`, `edition_year`) or the owner promotes it. Single-match unknown-age players never enter a sitemap. Parser-created entities stay hidden until the parse is clean or approved; an owner toggle "auto-publish clean parses" is on by default. DoD 2 becomes: pages exist for all public parsed content that meets these rules. The target "2,000 pages indexed by Google" is replaced by "at least 90% of submitted sitemap URLs discovered and indexed, noindex pages excluded", tracked in Search Console.
- **Consequences.** The owner pre-confirms priority players; fewer thin pages; Google's behaviour is still not controllable.
- **Amended by D-078 (2026-10-22).** the 3-published-matches threshold is read as 3 matches (each match is its own video).
- **Status.** proposed - needs owner approval.
- **Sources.** VF-C18; SA-M31, PC-01, PC-11; revenue audit REV-12, feasibility F-12, F-32.

## D-014 Takedown: suppression, tombstones, emergency hide

- **Context.** Hiding is not removal: static copies persist, sync re-creates deleted rows, redirects keep old names, YouTube is untouched. IT Rules timelines changed in February 2026.
- **Decision.**
  - A **suppression table** keyed by normalised name, `youtube_id` and `player_id` is checked by sync, reparse, merge and backfill before any insert. Hidden entities are tombstoned, never hard-deleted.
  - **Emergency hide** (one admin action, RPC): (1) set the flag, (2) deploy immediately through Publish now, (3) purge Cloudflare cache for the affected URLs, (4) delete the entity's `slug_redirects` rows and serve 410, (5) show the owner a checklist: set the YouTube video private or unlisted, file a Google Search Console Removals request. An edge kill switch hides the top-visited paths while a rebuild runs. For minors, auto-hide on receipt (reversible), then verify.
  - Timestamps (received, hidden, live copies gone) prove the service level. A named deputy (a trusted person reachable by WhatsApp) covers owner absence.
  - Timelines in the policy: acknowledge within 24 hours; resolve within 7 days; act on a court order or reasoned government notification within 3 hours (the owner's phone must be reachable); minors' hide or removal request target 48 hours (stricter than DPDP's 90-day outer limit). Whether Power Smash is an intermediary for any feature is a legal question; these are adopted as operating targets either way.
  - `/content-removal` says what Power Smash will and will not do (remove from the site, set YouTube videos private; copies outside its control cannot be recalled).
  - No public user-generated content (comments, direct upload, reviews) in Phase 1.
- **Consequences.** More moving parts in the hide path; the owner must keep the phone reachable.
- **Amended by D-062 (2026-10-21).** The response times on the public Content Removal page are stated as targets, not guarantees.
- **Amended by D-080 and D-081 (2026-10-22).** step 4 serves a 301 to a neutral noindex page because `_redirects` has no 410; a Worker for real 410s is proposed.
- **Status.** adopted (the 3-hour and 7-day figures come from third-party summaries of the 2026 amendment; LAWYER confirms).
- **Sources.** VF-E6, VF-E9; SA-C02.
- **Amended by D-097 (2026-10-22).** step (3) "purge Cloudflare cache" no longer applies: the site is served by Vercel. After Publish now, confirm the old address on a phone; how long Vercel keeps cached copies of the previous deployment is unverified (not covered by VF-V1 to VF-V8). Search Console removal still applies.

## D-015 Claim, removal and parental-consent verification

- **Context.** "Verified by phone or WhatsApp" names no record to verify against; Rule 10 illustrates verification with held identity data or a DigiLocker-style token; a phone declaration is not an enumerated method.
- **Decision.**
  - Proof of control by **click-to-chat**: the requester taps a `wa.me` link with a prefilled one-time code and sends it from the phone number on record (free; the owner's inbound message is the proof), or confirms an emailed link.
  - Junior requests: the parent must be named and reachable; lifting a junior flag needs age proof viewed privately in a private bucket and then deleted; no photos of minors by default; claimant-edited fields (bio, Instagram handle, photo) wait in a pending state until the owner approves.
  - Rate limits per player, phone and IP hash; a bulk-request detector pauses the form and alerts the owner above 5 requests in an hour; conflicting claims alert the owner; every decision goes to the audit log.
  - Tournament submissions: the organizer's number is verified by the same click-to-chat proof before any contact is shown; Safe Browsing and domain checks on the registration URL; "Registration is handled by the organizer" shown beside the link.
  - Whether a phone or WhatsApp declaration satisfies Rule 10 is a LAWYER question; the flow is built so a stronger method (OTP plus a recorded declaration, DigiLocker-style token) can be added.
- **Consequences.** More owner steps per request; far less impersonation risk.
- **Status.** proposed - needs owner approval (and lawyer for Rule 10).
- **Sources.** VF-E3; SA-C03, SA-M29.

## D-016 YouTube Developer Policy mitigation

- **Context.** This is the top risk. III.E.4.h bans creating "new or derived data or metrics" from API data; the guide says title and thumbnail must be unmodified; non-authorized statistics cannot be stored beyond 30 days; III.G.1.d limits sponsorship on pages containing API data; III.G.1.c bars ads on or in the player; III.F.3 bars charging to watch. No text says whether parsing titles into player and tournament pages is permitted. Enforcement is quota reduction or termination.
- **Decision.**
  1. **Written clarification.** Claude drafts a short query (`docs/YOUTUBE_POLICY_QUERY_DRAFT.md`): the site is an archive of the owner's own channel; titles are parsed by Power Smash into its own player and tournament records, labelled as Power Smash data; no composite scores; sponsor slots on pages with independent content. **The route (checked 2026-10-20 and 2026-10-21):** the only official linked form found is the "YouTube Data API Services Audit and Quota Extension Form" (https://support.google.com/youtube/contact/yt_api_form), which YouTube's Developer Policies Guide points to for developers unsure about compliance. There is no dedicated "policy question" form and no published response time. The owner submits the query from the channel's Google account, chooses the compliance-audit option, and says in the first line that it is a policy-interpretation question and not a quota request; the reply is stored in `docs/`. The reply may be an audit questionnaire or a general pointer rather than a clean yes or no. The answer is **not assumed**.
  2. **A design that survives "no".** The match, player and tournament records are Power Smash's own curated records keyed by video ID; the API supplies only thumbnail, duration, views, embeddability, live status and title text. Option B to evaluate with YouTube's reply: ingest titles for parsing from an owner-provided YouTube Studio or Takeout export plus RSS for new uploads (not API data), keeping the API for rendering fields.
  3. **Display rules.** Show the raw YouTube title unmodified on every match page (and carry or link it on cards); `VideoObject.name` is the raw title; parsed fields are labelled "Match details by Power Smash" with a sentence on the legal page; per-video views are shown exactly as returned and labelled "YouTube views"; lists sorted by YouTube views are acceptable; no composite score and no per-player aggregate views.
  4. **Trending players** (spec 7.1) is replaced by a non-view-based "Recently added" rail built from the site's own data (D-035); `video_stats_daily` is not built.
  5. **30-day rule: refresh before day 30 or delete the stored value; hiding is not enough.** Policy III.E.4.d lets data fetched with a plain API key be stored "not longer than 30 calendar days", after which it must be refreshed or deleted (VF-C3). So: `api_fetched_at` on every video; alert at 14 days stale; hide API-derived fields from display at 28 days as the visible safety margin; **and** a nightly purge deletes (nulls) any stored API-derived value that has not been refreshed within the window, with its threshold set below 30 days (for example 29) so a nightly run never leaves a value past day 30. Hiding a value that is still stored does not meet the rule. Weekly refresh detects removed or private videos; no statistic (including subscriber count) is kept more than 30 days: `channel_stats` holds at most 30 days and is purged nightly; long-term KPIs come from the owner's monthly entry or Studio export labelled "as of". Whether Power Smash's own parsed records count as stored API data under this clock is asked in the query (draft Part B, question 4); if YouTube says yes, the same refresh-or-delete clock applies to them.
  6. **Sponsors.** Slots sit beside, never over or inside, the player; sponsor slots appear only on pages with substantial site-original content (tournament pages, adult player pages with real content); a match-page banner shows only when the page passes an independent-value rule and is off by default; the paid HD file is the owner's own original footage delivered separately; watching is never gated.
  7. **Embed rules.** Unmodified `i.ytimg.com` thumbnail at least 120x70; one tap starts playback (test on iOS Safari); no overlays; `Referrer-Policy: strict-origin-when-cross-origin` on all pages, never `no-referrer` or `same-origin`, and no `noreferrer` on YouTube links; CSP `frame-src` allows `https://www.youtube-nocookie.com`; store `embeddable`, `madeForKids`, `ytRating` and `regionRestriction` and fall back to "Watch on YouTube".
  8. **Legal text.** The privacy policy states that the site uses YouTube API Services, links the Google Privacy Policy and the YouTube Terms, and says users of video features agree to be bound by the YouTube Terms; no specific cookie behaviour is claimed without a browser test.
  9. **Pre-launch.** Re-read the Developer Policies (updated 2026-10-15) and the API revision history; repeat quarterly.
  10. **Residual risk.** The owner either waits for YouTube's reply or explicitly accepts the residual risk before the public archive launches.
  11. **Content-category inference (risk detail, added 2026-10-21).** YouTube's Developer Policies Guide lists inferring or estimating a video's content type or category as something not to do (VF-C4). D-033 classifies every video as match, short, live or other from title patterns, duration and playlist membership, which is that kind of inference, and D-016 item 1's query is therefore also asked about it (draft Part B, question 1). It is not cleared and must not be treated as cleared: when YouTube replies, the owner and Claude decide whether the classification stays as built or changes (the draft's Part D lists the consequences of each answer).
- **Consequences.** Trending is removed; match banners are conditional; fewer derived statistics; the launch gate depends on the owner's decision. The nightly purge in item 5 is a build item (M2), not a display setting.
- **Amended by D-059 (proposed) and D-061 (2026-10-21).** Item 5's 30-day clock is applied to API data, and owner-stated "as of" figures are shown with a date and a staleness check (D-059); the legal wording of items 3 and 8 is held back until the features exist (D-061).
- **Amended by D-081 (2026-10-22).** statistics are nulled at 28 days and rows retired at 29 days, to leave margin before day 30.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-C3 to VF-C9, VF-C25, VF-C26; SA-C12, SA-M05, SA-M48; `docs/YOUTUBE_POLICY_QUERY_DRAFT.md`.

## D-017 Parser redesign, test-first plan and fixtures

- **Context.** Appendix A fails its own fixtures (SA-C14, PC-01 to PC-30). The first research sample of legacy titles was biased, so the real conformity of the ~1.9K titles is unknown. The 14 of the 30 newest long-form titles have text before side A and some doubles have no slash.
- **Decision.**
  - One parser module imported by the tests, the admin **Title check** and the sync. Implement PC-01 to PC-30. Parse pipeline: classify content first (title, duration, playlist), then non-match gates, then segment parse, then resolution only if publishable, one transaction per video.
  - **Test-first.** M0 commits, with red tests before any implementation: (a) `tests/fixtures/titles.proposed.json` (76 fixtures; 3 real, 73 synthetic, labels preserved); (b) `tests/fixtures/real-titles.raw.json` (70 titles confirmed byte-exact by two independent captures); (c) a gold set of 150-200 real titles stratified by year and by whether they use the double pipe, with expected JSON per title (Claude proposes labels, the owner spot-checks on the phone through a simple form). `tests/fixtures/real-titles.unconfirmed.json` keeps the 4 not-byte-exact titles and 15 single-capture titles until they are re-captured from the API or RSS at backfill.
  - **Dry-run first.** M0 parses all ~1.9K titles in a dry run and publishes a profiling report (pattern clusters, share with category, age, round, tournament and year, protected counts, tournament candidates) so review capacity is sized from data.
  - **DoD 1 rewritten:** on the gold set, at least 90% of match-style titles have no hard flag **and** at least 95% of auto-accepted fields are correct (precision at least 98% on players, category and round for auto-accepted titles); thresholds are finalised after profiling.
  - **Legacy mode.** Do not guess partner splits unless a doubles token is present and each side has exactly two tokens; otherwise `format = unknown` and `needs_review`. Publish legacy matches with players unlinked rather than blocking them. Review capacity: the top 100-200 titles by views; the rest stay unlinked.
  - Store the raw title byte-exact for display and a normalised copy for matching (trim, collapse whitespace, normalise U+2019, strip U+FE0F for comparison only, decode entities); key everything on the video ID, never the title.
  - Title convention v2 (to be approved by the owner): always the double pipe between players and meta, at most one " - " before the tournament and none inside it, category and round tokens present, initial plus surname or full names, year last. Title check ships in Phase 1.
  - Fixtures contain real players' names from public YouTube titles, possibly minors: they live only in the private repo and never in seed data or previews.
  - **Parser open items (M0 findings, 2026-10-21).** Building the red tests showed that two audit expectations, PF-022 and PF-062, conflict with the legacy-format rule above: title convention v2 is for FUTURE uploads, while legacy mode must still parse legacy titles, so those two expectations are to be reconciled with this rule rather than implemented as written. The remaining open items (other wrong or conflicting audit expectations, items waiting on the D-012 protected-mode decision, and pending decisions) are listed in `docs/PARSER_OPEN_ITEMS.md`. The 70 real titles carry PROPOSED first-guess gold-seed labels in `tests/fixtures/gold-seed.real70.json`; the owner spot-checks them (OT-35).
- **Consequences.** M0 and M2 carry more parser work; the owner reviews a gold sample.
- **Amended by D-082 (2026-10-22).** the parser is implemented and the former red tests are green.
- **Status.** adopted (the owner approves title convention v2 as a question in the plan).
- **Sources.** VF-C18 to VF-C21, VF-F15; SA-C14, SA-C16, PC-01 to PC-30.

## D-018 Content scope: non-Tamil-Nadu, international, team ties

- **Context.** About 22 of the 30 newest long-form uploads are non-Tamil-Nadu domestic events (All India Nationals and National Ranking, mostly Bangalore; V2S Open Bangalore); 2 are international-style; about 6 are Tamil Nadu events. The spec's positioning is Tamil Nadu and it hides international footage.
- **Decision.** A tri-state per tournament or video: `hidden`, `listed_no_player_pages`, `public`. Defaults: international broadcast titles (non-IND country codes or known BWF and Olympic events) = `hidden` with no player or tournament rows; India-only coded titles raise INDIA_ONLY_CODE and wait for the owner's policy; national and non-Tamil-Nadu domestic events: **recommended `listed_no_player_pages`** (tournament and match pages with the raw title, no player pages unless `adult_confirmed`, labelled "All India"); team ties and compilations are ignored; international Shorts stay out of the Shorts rail by default. The home framing stays configurable and the tagline remains the owner's choice.
- **Consequences.** The archive shows what the channel actually publishes without implying it is only Tamil Nadu.
- **Amended by D-076 (2026-10-22).** the owner chose `listed_no_player_pages` for non-Tamil-Nadu events.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-C19; SA-C16.

## D-019 Rights model: organizer permission and licences (BAI)

- **Context.** The BAI Competition Regulations (an undated edition; status unknown) put commercial, television, internet, webcasting and film rights at BAI-sanctioned events with BAI, and currently grant them to the promoting Affiliated Unit; the Affiliated Unit must obtain legally required player consent and "the user of photographs or other such images of player(s) assumes sole legal liability". Under Copyright Act s.17(b) an organizer who pays for coverage may be first owner of the footage unless the contract says otherwise. The spec's rights checkbox does not cover ownership, minors in the video, third-party footage or licence scope. The synthesiser also read cl. 13.11 in the extracted text: virtual imaging or advertising on the TV signal at BAI-sanctioned events needs prior written BAI approval (not in the skeptic's report; whether stream overlays count is a lawyer question).
- **Decision.**
  - **Tournament record** gets `filming_permission`: status (`unknown`, `requested`, `granted`, `refused`, `not_required`), granted by (name and role), date, scope (filming; YouTube publishing and monetisation; live stream; sponsor overlays; an exclusive media partner present yes or no) and a document reference (a stored WhatsApp or email screenshot or a signed licence in private storage). Monetised coverage, a live stream or a "Covered by Power Smash" badge needs `granted` for that event; the admin warns and shows the gap.
  - **Coverage agreement**, written per event, template reviewed by a lawyer, commercial terms supplied by the owner: the promoting association or organizer grants filming and monetisation permission; the agreement states who owns the footage and the licence Power Smash holds to publish and monetise on YouTube and the site; sponsor overlay rights; responsibility for player-image consent (especially under 18).
  - **Submit-video flow (7.12)** adds: "Who owns the footage?" (I filmed it myself as a spectator; I was hired or asked by the organizer; the organizer owns it; other); organizer name and written permission when hired or organizer; "identifiable players under 18 appear" (yes, no, unsure) which routes to stricter review and a parent confirmation; "no broadcast or third-party footage, no copyrighted music"; explicit licence wording (non-exclusive, worldwide, for the life of the video on the channel, publish and monetise on YouTube and the site, removal on valid request, the default credit "Video: {name}") stored as versioned text; an OTP or emailed acceptance record in addition to the ticked box, because a ticked box may not be a "signed writing" for a copyright licence (untested); editorial rules (reject injury, misconduct, abuse or dispute footage; never copy allegations from notes into titles); the owner downloads a copy with a hash at approval.
  - **Existing content is not assumed to stay.** Backfilled tournaments start with `filming_permission = unknown`. The owner states what written or WhatsApp permissions already exist; the lawyer opines on BAI, state and district rules, legacy monetisation and legacy children's data. If an association or organizer objects, D-014 applies.
- **Consequences.** One permission message per event slows the first coverage sale slightly and protects the relationship.
- **Status.** proposed - needs owner approval and a lawyer's review of the templates.
- **Sources.** VF-E15, VF-E16; SA-C15, SA-M20.

## D-020 Payments sequencing

- **Context.** All prices are the owner's; Razorpay Payment Links need no website; KYC has no published activation time; UPI rules and fees are moving.
- **Decision.**
  1. **Phase 1 money path:** Razorpay Dashboard **Payment Links** (fixed amount, one-time). Razorpay has no WhatsApp sending, so the admin creates the link with notify off and `reference_id` set to the lead reference (at most 40 characters), then builds the `wa.me` message with the short URL. Fallback so a sale is never blocked: manual UPI or bank transfer recorded with "Mark paid" (reference or UTR).
  2. **KYC on day 1** (P0, not P2). Check for an existing CKYC record (it can make activation take minutes). Plan one working week for manual KYC plus a buffer; no fixed approval date. Activate close to when the owner is ready to take money because the 0% window (90 days or Rs 5,00,000, activations on or after 2026-07-01) starts at activation.
  3. **Entity decision, owner with the CA in week 1:** personal PAN individual, sole proprietorship or company. PAN, bank-account name, domain registrant, Razorpay entity and invoices must match.
  4. **No personal-UPI collection for business. Needs owner approval: this holds back spec 8.2's static UPI QR on `/pricing`, recorded as D-035 row 16.** Do not publish the owner's personal UPI ID or QR on `/pricing` or in sponsor material until the bank confirms in writing and the CA agrees. Prefer a merchant or business UPI QR from the bank or Razorpay (the UPI QR product is listed at 0.99% per transaction; confirm in the dashboard). A P1 QR is limited to token "support" amounts and its VPA lives in `site_settings`. Amounts above the default UPI person-to-merchant limit (Rs 1 lakh; sports coverage is not in the higher-limit categories) go by Payment Link, netbanking, NEFT or IMPS, or split payments.
  5. **No hardcoded fees or tax rates.** Gateway fee, GST and TDS values are settings and per-payment records (D-021). UPI MDR (0.4% above Rs 2,000) was announced and deferred; do not rely on "zero MDR". UPI Collect is gone from live Checkout since 2026-02-28.
  6. **Phase 2 rules.** Razorpay Standard Checkout only (no custom UPI-ID form); raw `fetch` plus Web Crypto behind `PaymentProvider`; verify `X-Razorpay-Signature` over the raw body; dedupe on event id; answer within 5 seconds and work via `waitUntil`; order-independent state transitions; alert if the webhook is disabled; tests for all three signature variants; a live Rs 1-100 smoke test on desktop and Android; Cloudflare's written confirmation (or the paid plan) before go-live; Cashfree is the documented backup; Power Smash Open entry fees need Razorpay's written confirmation first.
  7. The owner is told the cost: 2% platform fee plus 18% GST on that fee (about 2.36%) per successful payment; refunds do not return the fee; settlements are planned at T+2 and never promised to customers.
- **Consequences.** The first sale can happen before the website exists.
- **Status.** adopted (the entity decision is an owner and CA question listed in the plan). Item 4 is a Phase 1 scope change and needs owner approval through D-035 row 16; until the owner decides, Claude builds `/pricing` with Payment Link or bank transfer and no static QR.
- **Sources.** VF-D1 to VF-D14, VF-D19 to VF-D21; SA-C09, SA-M35.

## D-021 Payment and tax record fields (GST, TDS, invoices)

- **Context.** Once registered, a tax invoice, a receipt voucher on advances and credit notes apply; sponsorship by a non-corporate supplier to a company or firm can be on reverse charge; TDS now sits in Section 393; sponsors may remit less than the invoice. All of this is a CA question; the build only stores facts.
- **Decision.** Phase 1 includes `orders` and `payments` tables (the spec had orders in P2 but "Mark paid" needs them) with: gross amount (paise), gateway fee, GST on fee, net settled, TDS deducted, net received, `tds_certificate_received` with date, `document_type` (invoice, receipt_voucher, credit_note), a document number from its own sequential series per financial year (for example `PS-2627-0001`, pending the CA; a gapless allocator for documents; leads use random-suffix references instead), GSTIN, SAC, place of supply, tax split, and a `reverse_charge` flag. GST settings: registered yes or no, GSTIN, rate (no default rate). While unregistered, issue plain payment receipts with no GST line. "Mark paid" accepts net-of-TDS amounts without closing the invoice wrongly. A sample invoice PDF or PNG is generated for Razorpay's website review. A turnover-to-date widget with a warning at 80% of Rs 20 lakh is a P2 candidate. The CA question list is in `OWNER_TODO.md`.
- **Consequences.** More columns now, fewer rewrites later.
- **Amended by D-091 (2026-10-22).** `payment_receipt` is added to the document types; the CA confirms the mark-paid field meanings.
- **Status.** adopted (CA to confirm every tax treatment).
- **Sources.** VF-D15 to VF-D18; SA-M36.

## D-022 Email design

- **Context.** Google's help page says Gmail will stop supporting "Send as" for third-party email addresses from January 2027 (the page names addresses such as `@yahoo.com` and `@outlook.com`; secondary sources say custom-domain addresses on consumer Gmail are included too, VF-F4); the plan does not depend on Send-as either way, because replies go out through the admin. Cloudflare Email Routing is receive-only; Resend's free quota counts received mail; Supabase's built-in Auth sender only serves team members (2 emails an hour), so it cannot invite other users. Resend needs a verified sending domain, so it depends on the domain (D-023, OT-07).
- **Decision.**
  - Inbound: Cloudflare Email Routing (needs Cloudflare nameservers) forwards `hello@`, `privacy@` and the grievance address to the owner's Gmail; the owner verifies the destination.
  - Outbound: Resend through `fetch` with an `Idempotency-Key` (the lead reference), a sending subdomain (for example `mail.<domain>`) with DKIM, SPF and return-path records, DMARC `p=none` then tightened, region ap-northeast-1 (Tokyo).
  - **Do not plan replies around Gmail "Send as".** Build an in-admin **"Reply as hello@"** action that sends through Resend (or Brevo) with From and Reply-To `hello@`, and logs the reply on the lead. A real mailbox (Zoho Mail Free is webmail-only with India data-centre and mobile availability unverified; Google Workspace; Fastmail) is an optional owner choice and non-blocking.
  - Resend free: 100 emails a day, 3,000 a month, received mail counts, each recipient counts; alert at 80 sends a day; do not enable Resend inbound on Free. Double opt-in confirmations are transactional. The alerts list uses Resend's Free Marketing plan (1,000 contacts, unlimited sends); beyond that the owner decides (Pro marketing is USD 40 a month for 5,000 contacts; Brevo's free tier allows 300 emails a day with SMTP).
  - **Timing: Resend is not in M0.** In M0 the owner logs in with the owner user created from the Supabase dashboard; the built-in Auth sender (team members only, 2 emails an hour) is enough for one owner. Resend starts at M1 go-live (G1) and only once the sending domain is verified (OT-07, OT-40). Before the domain is verified there is no customer auto-acknowledgement email: new leads alert the owner by Telegram and the confirmation screen shows a WhatsApp link instead. After verification the auto-acknowledgement is switched on and Supabase Auth custom SMTP is pointed at Resend for production auth mail.
  - Once Resend is live, email becomes a mandatory second alert channel for leads (until then Telegram is the only push alert and the admin lead list is the record); one confirmation mail per address per 24 hours; auto-acknowledgement carries only the reference and a sanitised first name.
- **Consequences.** Replies go through the admin rather than the Gmail app. Until the domain is verified customers receive no acknowledgement email; the WhatsApp link on the confirmation screen is their receipt. The domain-dependent steps (Email Routing, Resend verification, the auto-acknowledgement) are listed in the G1 gate.
- **Amended by owner input (2026-10-25).** Until the domain is verified, the public email shown in the footer and on the contact and legal pages is the channel's business Gmail (the address spec 13.2 already publishes), the owner's choice given in chat; the domain address `hello@` replaces it per this decision once OT-07 and OT-40 are done. It is never the owner's personal Gmail.
- **Amended by D-068 (proposed), D-046 and D-045 (proposed) (2026-10-21).** Cloudflare Email Service can now send mail from a Worker, so "Cloudflare Email Routing is receive-only" is out of date for sending (D-068); no acknowledgement promises a reply time unless the owner supplies one (D-046); the owner email carries the same content, and the same phone-link switch, as the Telegram alert (D-045).
- **Status.** adopted.
- **Sources.** VF-F1 to VF-F5, VF-A22; SA-M34.

## D-023 Domain purchase path

- **Amended by D-106 (2026-10-30).** The website domain is `www.elitetournaments.in`, already connected to the Vercel project; `powersmash.in` is not bought.

- **Context.** `powersmash.in` and `powersmash.co.in` were unregistered at the registry on 2026-10-20; `powersmash.com` is parked for sale. .IN needs mandatory NIXI KYC; non-compliant domains go to ServerHold (site and email vanish); registrar notices say only Indian registrants are supported; Cloudflare Registrar cannot sell .in.
- **Decision.** Buy `powersmash.in` at an Indian NIXI-accredited registrar. The owner chooses after seeing the checkout total including GST and the year-2 and year-3 prices; verified list prices on 2026-10-20: Domain India Rs 575 first year and Rs 625 renewal plus 18% GST (free WHOIS privacy); Hostinger Rs 1 first year only with a 3-year term, then Rs 899 a year; GoDaddy India Rs 1 with a 3-year purchase or Rs 99 for new customers, renewal Rs 899. Decline bundled add-ons. Registrant: the owner's real legal name and address matching ID and the Razorpay entity; registrant email: the owner's Gmail (never `hello@`); complete DigiLocker e-KYC in the same sitting; wait for "verified" before moving nameservers to Cloudflare; choose a registrar that states its WHOIS-redaction policy in writing. Do not buy `powersmash.com`. Keep `*.workers.dev` as the fallback with noindex on every non-canonical host, keep Telegram alerts independent of the domain, and record the KYC date, registry contact and renewal date in the RUNBOOK. Buying is a spend: Claude asks first (spec rule 8).
- **Consequences.** The site can be built and shown on workers.dev before the domain is ready; Email Routing, Resend verification and Razorpay website review wait for a verified domain.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-F7 to VF-F10; SA-M37.
- **Amended by D-097 (2026-10-22).** the "show it on workers.dev until the domain is ready" path becomes a `*.vercel.app` preview URL behind Deployment Protection; the domain is connected in Vercel (DNS records at the registrar, or Cloudflare DNS if the owner chooses it). Email Routing still needs the domain on Cloudflare nameservers.

## D-024 Sponsor packages and inventory

- **Context.** The site will have little traffic at launch; the real inventory is the 88K-subscriber channel, descriptions, pinned comments, the WhatsApp Channel and Instagram; YouTube policy limits banners on thin pages; sponsors want results in their own terms; the first sponsor is the hardest. No price is proposed here.
- **Decision.**
  - Lead the sponsor offer with YouTube, WhatsApp and Instagram deliverables (a spoken mention and on-screen logo in uploads that month, a link in descriptions through `/go`, a pinned comment, a WhatsApp Channel post, a "presented by" title). Website partner strips and banners are a bonus line until traffic data exist.
  - Sell two or three products first: tournament promotion (Appendix C.3, no build needed), finals-day coverage (Essential), a sponsor starter (Rally Partner). Show Pro, Broadcast, Court and Title as "also available". Add a sponsor-funded coverage option (the revenue split is the owner's).
  - Offer the first one or two sponsors a founding-partner pilot (short term, deliverables checklist, make-good if a deliverable is missed; all terms the owner's). Each sponsor gets a promo code or WhatsApp keyword and a one-page monthly proof pack (screenshots with video links, views of those videos, link clicks, redemptions the shop reports).
  - Honest media kit: API facts rounded ("88K+") plus dated Studio screenshots; no claim without a number or a link; drop "across the state" and "players, parents and coaches" from templates unless Studio supports them; check what geography Studio actually shows.
  - Price discovery is a worksheet (cost floor, local anchors from 5 organizers and 5 shops, value anchor, 2-3 tiers, quote tests, founding price, advance and cancellation rules). Targets are re-set after four weeks of measured funnel data; first-90-day streams capped at two or three. Add the prospect list, a three-message WhatsApp sequence and a post-event "next edition" message to the Appendix D set. Health, nutrition and supplement sponsors fall under ASCI's qualification rule.
  - Repeat-business levers: a "Book the next edition" link on past tournament pages and in the post-event WhatsApp message (sent within 48 hours of each filmed event); recorded as Phase 2 candidates with terms left to the owner: academy lead referral, academy monthly listings and a parent season pack.
  - Affiliate (P2): YouTube Shopping tagging first (Amazon is now live in India); `/gear` uses direct tagged links with a `sendBeacon` click log unless Amazon or Flipkart confirm own-domain redirects in writing; apply to Amazon Associates only after launch.
- **Consequences.** Appendix C.4 changes content (not prices) with the owner's approval.
- **Amended by D-058 (2026-10-21).** Public inclusion text hides lines that need features that do not exist yet; the re-led offer and the "also available" grouping are not applied.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-C5, VF-C24, VF-E12, VF-E13, VF-F12; SA-C10, SA-M39, SA-M40, SA-M43.

## D-025 Lead funnel: WhatsApp-first and short forms

- **Context.** Indian small-business buyers prefer to message; the spec's forms are long and show the WhatsApp link only after submission.
- **Decision.** A sticky WhatsApp button on every page (a header button on mobile) with a prefilled message per page type carrying the page, package and reference; step 1 of `/book`, `/partner` and `/tournaments/submit` has four fields (name, phone, what, event date) and the rest follows on step 2 or on WhatsApp (the three-step form of the spec is kept); a "call me back" option; `whatsapp_click` logged with page context and counted as a lead signal; three audience tiles on the home page (Players, Organizers, Sponsors); the WhatsApp Business app (profile, catalogue, quick replies, labels) is the owner's day-1 CRM and the admin is the record for web leads; one unit-tested `waLink()` helper (leading zero, +91, spaces, ten-digit numbers, Tamil text, ampersands, newlines); lead references are `PS-YYYY-` plus a random suffix; Telegram alerts carry minimal text plus a deep link (D-029).
- **Consequences.** Slightly more owner time in WhatsApp; fewer lost leads.
- **Amended by D-045 (proposed), D-053 and D-055 (2026-10-21).** The Telegram "deep link" is a Supabase Studio pointer by default, not the customer's phone link (D-045); three of the forms are multi-step and `startDate` is required in the form (D-053); enquiry links take the forms in D-055.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-F11; SA-M38, SA-M45, SA-M46.

## D-026 Alerts list: channel and consent

- **Context.** A WhatsApp Channel cannot message a CSV of numbers; Business-app broadcast lists reach only contacts who saved the number (256 per list); the paid WhatsApp Business Platform is outside the plan.
- **Decision.** The WhatsApp Channel (created by the owner in the Updates tab; its link goes in `site_settings`) is the primary alert call to action. Email with double opt-in is the owned list. A phone number is collected only with click-to-chat proof ("JOIN code" sent from the person's own number) and is stored as `unverified` until then; unverified numbers are never exported and there is no phone CSV export in Phase 1. The 18+ line reads "If you are under 18, ask a parent to sign up" and no contact is collected from someone who says they are under 18. One-tap unsubscribe; suppression list so withdrawn contacts are never re-added; consent events are logged (D-028). No Follow-a-player for protected players (P2). The owner decides the broadcast channel before the form fields are built (M3); the OWNER_GUIDE explains the limits and the cost step to the paid platform.
- **Consequences.** The "1,000 subscribers" target means confirmed email subscribers plus Channel followers.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-F1, VF-F11; SA-M15.

## D-027 Secrets and environment-variable model

- **Context.** The spec lists names only. The service-role key bypasses everything; the owner works from a phone; `PUBLIC_` variables are inlined into the browser bundle.
- **Decision.** The key matrix (also written to `docs/SECRETS.md`; `.env.example` replaces spec 13.1):

| Variable | Kind | Lives in |
|---|---|---|
| `PUBLIC_SITE_URL`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, `PUBLIC_WHATSAPP_NUMBER` | build variables (not secret) | deploy workflow, local `.env` (dev values) |
| `SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `OWNER_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `HMAC_KEY`, `YOUTUBE_API_KEY` | Worker secrets | `wrangler secret put` |
| `REBUILD_DISPATCH_TOKEN` (fine-grained: Actions write, one repo; GitHub secret names cannot start with `GITHUB_`) or the Workers Builds deploy-hook URL | Worker secret | `wrangler secret put` |
| `AGE_DRILL_KEY` (private half of the drill-only `age` key; decrypts made-up dev data only, see D-011) | restore-drill workflow only | GitHub secret |
| `AGE_DRILL_PUBLIC_KEY` (public half of the drill-only key) | restore-drill workflow; not secret | GitHub repository variable |
| `SUPABASE_SECRET_KEY`, `YOUTUBE_API_KEY`, `YOUTUBE_CHANNEL_ID`, Telegram, Resend | sync workflow only | GitHub secrets |
| `CLOUDFLARE_API_TOKEN` (Workers edit on one account), `CLOUDFLARE_ACCOUNT_ID` | deploy workflow only | GitHub secrets |
| `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF` | migrate workflow only | GitHub secrets |
| `SUPABASE_DB_URL` (session pooler, read-only role) | backup workflow only | GitHub secret |
| `AGE_PUBLIC_KEY` (public; encrypts the production backups) | backup workflow; not secret | GitHub repository variable (or a committed file, D-011) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Worker secrets (Phase 2) | `wrangler secret put` |
| age private key | owner only, offline | never in any system |

  - `IP_HASH_SALT` becomes `HMAC_KEY` (a random 32-byte key with a key id; Worker-only). `REBUILD_HOOK_URL` is replaced as above.
  - **Never:** the secret key in the build job or any `PUBLIC_` variable; a secret pasted into chat.
  - **Who enters secret values (corrected 2026-10-21).** The **owner** enters every secret value: either directly into the vendor's web secret screen (GitHub, Cloudflare or Supabase; works from a phone), or by running, at the PC, a loader script over a local untracked `.secrets.local` file (`docs/SECRETS.md`, "Entering secrets from files"). **Claude writes the loader script and the checklist but never sees, types, pastes, reads or pipes a secret value** into any field or command, and never opens `.secrets.local` (Claude's own safety rules forbid it). The earlier wording that Claude Code pipes the file into `gh secret set` or `wrangler secret put` is withdrawn. Claude Code works locally with dev-project values only.
  - **Names of the key-related variables.** `AGE_PUBLIC_KEY` (public; a repository variable, or a committed file) for the production backups; `AGE_DRILL_PUBLIC_KEY` (public; a repository variable) and `AGE_DRILL_KEY` (secret; GitHub secret for the restore workflow only) for the drill-only key (D-011); `REBUILD_DISPATCH_TOKEN` (Worker secret, not a GitHub secret). The private half of the production `age` key is never stored in any system. The two public-key names are listed in `.env.example`; `AGE_DRILL_PUBLIC_KEY` is inferred from D-011 and is confirmed when `restore.yml` is built.
  - First commit is `.gitignore` (`.env*`, `.dev.vars`, `*.pem`, `supabase/.temp`, `.secrets.local`). **Scanning (corrected 2026-10-21):** GitHub's secret scanning and push protection are not available on a private Free repository (VF-A30), so the layers are gitleaks in CI (the `secret-scan` job, no licence key needed for a personal-account repository, VF-A31) and a local gitleaks pre-commit hook. Downloading the gitleaks binary needs the owner's approval; the CI action does not. Never make the repository public to get scanning (the fixtures contain real players' names). After every build a `dist/` scan for `sb_secret_`, the legacy service-role JWT pattern, the Telegram token pattern and the Resend key pattern fails the build on a hit; Telegram URLs are redacted in logs.
  - The YouTube key is restricted to the YouTube Data API v3 only (IP restriction is impractical) with a Google Cloud daily quota cap (a cap of 3,000 units is the audit's suggestion) and a quota alert; one Google Cloud project, no audit. Rotate all keys at launch and quarterly. A repo-local git identity is set before the first commit (D-038).
- **Consequences.** The owner must be at the PC at least once for the secrets step, or use the web secret screens from the phone; Claude supplies the exact names and the loader script. `docs/SECRETS.md` describes the same split.
- **Amended by D-071 and D-074 (2026-10-21).** The loader, the Telegram chat-id helper and the age key helper exist with their refusal rules (D-071); new variable names are listed in D-074.
- **Status.** adopted.
- **Sources.** VF-B9, VF-C16, VF-A30, VF-A31, VF-A32; SA-C06.
- **Amended by D-097 (2026-10-22).** "Worker secrets" and `wrangler secret put` become Vercel environment variables set by the owner in the Vercel dashboard (Production and Preview scopes); `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are replaced by the Vercel deploy credentials if the workflow uses them. See `docs/SECRETS.md`.

## D-028 Privacy, consent, retention, logs and breach architecture

- **Context.** The spec says "design to the principles of DPDP". DPDP duties bind about 2027-05-13 but the SPDI Rules and IT Act s.43A apply now and the CERT-In directions bind today.
- **Decision.**
  - A notice on every form; `notice_versions(id, kind, language, full_text, sha256, effective_from)`; an append-only `consent_events` table (subject, purpose, notice version, given or withdrawn, time, ip hash, channel); consent per purpose; a suppression list of hashed emails and phones; the Tamil notice reviewed by a native speaker.
  - The privacy policy is live at launch (SPDI Rules), names every processor and country (Cloudflare, Supabase, Resend, Telegram, Razorpay, YouTube and Google, GitHub), a named data contact, the grievance officer, and a 90-day maximum response commitment. It states that data collected before 2027-05-13 is in scope when the duties start (re-check the Gazette).
  - **Retention schedule** (also in RUNBOOK): closed leads anonymised after 24 months; tax and accounting records as the CA confirms; `payment_events` keeps only signature-valid payloads and redacts contact fields after 90 days; raw `events` and `outbound_clicks` 90 days then daily aggregates; `profile_requests` until resolution plus 12 months with details redacted afterwards; audit diffs redact PII from the start; the backup retention window is stated; event documents 30 days after the event (P3). An `erasure_log` (hashed identifier and date) is re-applied after any restore.
  - **Logs:** keep 180 days of access and admin-action logs with a copy held in India (CERT-In) and plan one 12-month policy that also covers the DPDP one-year floor; sync clocks to NTP; which Cloudflare or Supabase logs count is a lawyer or security-adviser question.
  - **Breach runbook:** what counts as a breach; first-hour steps (rotate keys, revoke sessions, disable forms, preserve logs); the CERT-In 6-hour report; from 2027-05-13 the same-day notice to affected people and the 72-hour report to the Board; contacts; English and Tamil templates; Telegram alerts on role changes, CSV exports, UPI or WhatsApp setting changes and failed-MFA bursts.
  - Search queries are normalised and truncated to 40 characters with digit runs of 6 or more and email-like strings dropped, and are not logged on protected pages; analytics events are schema-validated. Cloudflare Web Analytics needs no banner; no Google Analytics or Meta pixel without a banner and a policy update. Avoid collecting sensitive data (passwords for public users, health or injury details, card data).
  - **Video facade notice.** The click-to-load video facade shows a visible one-line notice, "This loads YouTube", before the iframe loads (SA-N09); the privacy policy also names the YouTube iframe, `i.ytimg.com` and Turnstile.
- **Consequences.** More tables now; evidence of consent exists when the duties start.
- **Amended by D-050 and D-044 (2026-10-21).** The consent tables exist (migration 0002) but the suppression list, `erasure_log` and withdrawal flow are not built yet (D-050); the retention job is not built and must run before the first record reaches the stated age (D-044, D-061).
- **Status.** adopted (legal texts reviewed by a lawyer before launch).
- **Sources.** VF-E1, VF-E6 to VF-E8, VF-E17; SA-M22, SA-M23, SA-M26, SA-M28, SA-N09.

## D-029 Security baseline

- **Context.** The spec names controls without mechanisms; Worker responses are not covered by `_headers`.
- **Decision.**
  - **Headers and CSP** through `_headers` plus Astro middleware: a CSP with `default-src 'self'`, script hashes, `frame-src https://www.youtube-nocookie.com https://challenges.cloudflare.com`, `img-src 'self' data: https://i.ytimg.com`, `connect-src` for the Supabase URL; HSTS (preload after testing); `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; a restrictive Permissions-Policy; `frame-ancestors 'none'` on the admin; `X-Robots-Tag: noindex` on the admin, `/api`, `/go` and non-canonical hosts. Sponsor creatives are static images only.
  - **Forms:** Turnstile `siteverify` with hostname and action checks; the Workers Rate Limiting binding plus a database counter per email and phone; a 20 KB body cap; honeypot and minimum fill time; one confirmation mail per address per 24 hours with 128-bit tokens that expire in 24 hours; a client idempotency key with a UNIQUE constraint; auto-acknowledgement carrying only the reference and a sanitised first name; CR and LF stripped from header values; identical responses for new and existing subscribers; generic errors with a correlation id and a WhatsApp fallback.
  - **Input:** https-only URLs with the host checked, strict handle patterns, length caps, control characters stripped; a safe JSON-LD serialiser (escape less-than, greater-than, ampersand, U+2028, U+2029); no raw HTML (lint ban on `dangerouslySetInnerHTML` and `set:html`); external user links get `rel="noopener noreferrer nofollow ugc"`.
  - **YouTube descriptions** are never rendered raw: a templated or at most 200-character redacted text with phones, emails and URLs stripped.
  - **Uploads:** magic-byte typing (JPEG, PNG, WebP only), re-encode to strip EXIF, 5 MB enforced in the Worker, UUID names, a private pending bucket copied to the public bucket on approval, no anonymous list policy, an alert at 70% of storage.
  - **Hashing:** HMAC-SHA-256 with a Worker-only key and key id, a random daily secret with a 48-hour TTL for session hashes, output truncated, documented as pseudonymous.
  - **Exports and files:** CSV cells starting with `=`, `+`, `-`, `@`, tab or CR get a leading quote; exports are owner-only with `aal2`, audit-logged, announced on Telegram and limited to needed columns; `.ics` fields are escaped and folded per RFC 5545.
  - **Alerts:** Telegram text is plain (no parse mode), contains type, reference, first name or initials, district and a deep link only, and goes to a private 1:1 chat; junior-related requests send "new profile request {ref}" only.
  - **Privacy scan:** redaction first, scan second; scan HTML, JSON, `.ics` and decoded search output with explicit patterns and an allowlist of official contact values (all formats) and per-page consented contacts; on a hit the previous deploy stays live, Telegram alerts and an "exclude the page and deploy" path exists. Organizer contacts appear only through a click-to-reveal edge endpoint, never in static HTML.
  - **Logs:** redacted structured logs only (reference, status, no bodies, no phone or email, no tokens), short retention, lint against logging request objects.
- **Consequences.** More work in M1, but it is the foundation for every form.
- **Amended by D-045 (proposed), D-044, D-063 and D-064 (2026-10-21).** The default alert has no district and no link containing the customer's phone (D-045); limits and a global flood breaker (D-044); the CSP is built from build-time hashes into a generated `_headers` (D-063); the privacy scan reads decoded text (D-064).
- **Status.** adopted.
- **Sources.** VF-A14, VF-C7; SA-M06, SA-M12 to SA-M14, SA-M16 to SA-M18, SA-N07, SA-N08.
- **Amended by D-097 (2026-10-22).** the Workers Rate Limiting binding does not exist; the database counter and global caps (D-044) carry the limits, optionally with Vercel WAF rules. Headers come from `vercel.json` plus middleware, not `_headers`. Turnstile is unchanged.

## D-030 Dates, time zone and time-dependent content

- **Context.** Builds and GitHub run on UTC; the audience is IST; GitHub cron is UTC; static pages cannot know "now".
- **Decision.** Store instants as `timestamptz` (UTC); store event dates as `date` interpreted in Asia/Kolkata; format everything through one `lib/dates.ts` using `Intl.DateTimeFormat('en-IN', {timeZone: 'Asia/Kolkata'})`; set `TZ=Asia/Kolkata` in CI; a unit test for a video uploaded at 2026-10-19T20:30:00Z (02:00 IST on 2026-10-20) must show 20 October 2026 while the ISO instant stays UTC. Document crons in both zones (nightly deploy 00:30 IST = 19:00 UTC; morning digest 08:00 IST = 02:30 UTC). Placement and featured windows compare IST calendar dates.

| Content | Source | Maximum staleness |
|---|---|---|
| Match, player and tournament pages | deploy | until the next deploy (about 45 minutes after a change, nightly at worst) |
| Upcoming versus past tournaments, featured expiry | nightly deploy plus an in-page IST date window | hidden or shown the same day |
| Placements and sponsor schedule | `/api/placements` (cached 300 s) | 5-15 minutes |
| Announcement bar, live strip | edge endpoints (cached 120 s) | 2 minutes |
| Live status | one shared row, single-flight refresh | 2 minutes |
| Views and likes | nightly deploy (at most once a day) | 24 hours; API data older than 28 days is hidden and, if not refreshed, deleted before day 30 (D-016 item 5) |
| Hide and takedown | Publish now plus the runtime kill switch | minutes |

- **Consequences.** Dates are correct for Tamil Nadu readers; stale "Upcoming" labels are avoided.
- **Status.** adopted.
- **Sources.** SA-M03, SA-M09.

## D-031 Sponsor placement delivery and tracking integrity

- **Context.** Baking a schedule into pages contradicts "no rebuild lag"; counts are easy to inflate; sponsor trust is the revenue.
- **Decision.** No placements in the HTML. Each page has a reserved-size slot and a script of about 1 KB that reads `/api/placements` (one global JSON; Worker plus Cache API, `s-maxage=300, stale-while-revalidate=600`; the admin edit purges it). Slots as in spec 8.3 with the guardrails (one banner above the fold at most, never inside the player, no pop-ups); paid slots are labelled "Sponsored" or "Ad" and the home and footer strip "Partners" with context. `/go/[slug]` resolves slugs from the database only; unknown, expired or paused slugs return 404 or go to `/partner`; the target must be https on the sponsor's registered domains; UTMs are appended correctly to URLs with queries or fragments; robots disallow `/go/`; links carry `rel="sponsored nofollow"`. Bots are flagged at ingest (user-agent list plus a missing JS signal) and stored as `is_bot`; impressions are deduplicated per ip hash per window; an impression means the slot is at least 50% visible for 1 second (IntersectionObserver), sent in one batched beacon on pagehide, signed with a per-build token and rate-capped, with `page_path` checked against the route allowlist; counters use an atomic `bump_stat(placement_id, date, impressions, clicks)` upsert; raw rows are kept 90 days; the partner report (CSV in Phase 1) notes that ad blockers cause under-counting. Protected pages carry no placement and no beacon. A match-page banner appears only when the page passes the independent-value rule (D-016). If M3 slips, the fallback is Cloudflare Web Analytics page counts plus the server click log (D-035).
- **Consequences.** Sponsor numbers are defensible.
- **Amended by D-089 (2026-10-22).** path gate, user-agent-free dedupe, fail-closed limiter and go-link host check.
- **Status.** adopted.
- **Sources.** SA-M02, SA-M19.

## D-032 Data-model deltas

- **Context.** The spec's tables cannot support the corrected parser, privacy, payments and operations designs.
- **Decision.** Add or change, in migrations M1 (business and safety tables) and M2 (content and parser tables):
  - **players:** `age_status`, `age_signal[]`, `name_key`, `latin_key`, `provisional`, `source_tournament_id`, `consent_status` (unknown, parent_verified, withdrawn), `academy_id` as a plain nullable uuid with no foreign key until P2.
  - **player_aliases** (id, alias_normalized, player_id, status, scope_tournament_id, scope_district, created_by, created_at) with UNIQUE (alias_normalized, player_id) and a non-unique index on the alias; `player_dup_dismissed`.
  - **tournaments:** `series_key`, `edition_year`, `edition_no`, `season_label`, `edition_year_source`, `filming_permission` fields, `scope`, nullable `start_date`; `tournament_private` (organizer phone and email); `tournament_aliases` (alias_normalized, series_key, edition_year) UNIQUE NULLS NOT DISTINCT; UNIQUE (series_key, edition_year, city) NULLS NOT DISTINCT where status is not rejected; a candidates list.
  - **videos:** `parse_result` jsonb, `parse_issues`, `review_reasons`, `override_stale`, `deleted_at`, `api_fetched_at`, `embeddable`, `made_for_kids`, `yt_rating`, `region_restriction`, `was_live`; `video_title_history`.
  - **matches:** `match_key`, `duplicate_of`, `winner_side`, `score_text`, `games`, `published_on`, nullable `played_on`. **match_participants** (id, match_id, side, position, raw_name, player_id NULL, resolution, junior_context) UNIQUE (match_id, side, position).
  - **suppression**; **slug_redirects** with `redirect_type`, `created_at`, chain flattening on write and a loop-rejecting trigger; **districts**; **country_codes** (IOC with ISO aliases); keyword and deny lists as data tables.
  - **leads:** random-suffix `ref_code`, `idempotency_key` UNIQUE, `lead_events`; internal `ref_sequences`; **orders** and **payments** with the D-021 fields; a document-numbering table.
  - **site_state**; `sync_runs` with a quota ledger; `site_settings.is_public` per key (public view returns only public keys) and versioned values; `notice_versions`, `consent_events`, `erasure_log`; append-only `audit_log`; `events` and `outbound_clicks` with `is_bot` and no raw IP; `subscribers` with a 128-bit `confirm_token`, per-purpose consent and `wa_verified_at`; `profiles`.
  - **Indexes:** UNIQUE on `players.slug`, `tournaments.slug`, `matches.video_id`; partial indexes on `visibility = 'public'`; a partial index on `videos(parse_status)` for needs-review; trigram GIN on `players.latin_key` and `tournaments.series_key`.
  - NULL means unknown for category, round, format and age group; one `toDb()` mapper. No `video_stats_daily` (D-016); `channel_stats` holds at most 30 days.
- **Consequences.** A larger first migration, fewer later rewrites (spec rule 2).
- **Status.** adopted.
- **Sources.** SA-M33, PC-02, PC-11, PC-18 to PC-23, PC-30.

## D-033 YouTube sync design details

- **Context.** The spec's classification and quota assumptions were partly wrong (VF-C1, VF-C10, VF-C11).
- **Decision.**
  - One Google Cloud project; API key restricted to YouTube Data API v3 only; no `search.list`; `videos.batchGetStats` not used in v1.
  - A quota ledger per run (units computed from call counts) with a fail-closed threshold: above 3,000 units in a day serve cached data. Backfill is about 75-110 units; steady state about 20 units a day.
  - Content type comes from title, duration and playlist membership. M0 smoke-tests `playlistItems.list` on the UUSH (Shorts), UULF (long-form) and UULV (live) playlists; if it fails, fall back to the title rule. The RSS `/shorts/` link is a second signal for the 15 newest. Shorts: duration up to 180 seconds **and** (hashtag #shorts, UUSH membership or no "vs"); otherwise review.
  - Live: `snippet.liveBroadcastContent` of `live` or `upcoming` drives `/live`; completed streams are classified by title like any video and keep a `was_live` flag; the owner can pin a live or upcoming video ID in the admin. M0 includes a test with an owner-scheduled unlisted stream (non-blocking), and with a Premiere, to learn how upcoming streams appear in the API.
  - `/live` reads one shared status row (single-flight refresh) behind the edge cache; RSS is best-effort; embed flags and removal or private detection run weekly.
  - Subscriber counts display as "88K+" and are hidden when `hiddenSubscriberCount` is true; views are labelled "YouTube views"; thumbnails come from `i.ytimg.com` unmodified with a fallback to `hqdefault`.
  - **Cross-reference (added 2026-10-21).** Classifying videos as match, short, live or other (the content-type bullet above) is content-category inference, which YouTube's Developer Policies Guide lists as something not to do (VF-C4). It is a policy risk that is not cleared: see D-016 item 11. The query to YouTube asks about it (`docs/YOUTUBE_POLICY_QUERY_DRAFT.md`, Part B, question 1); the design stays as written until the reply, and changes only if YouTube objects.
- **Consequences.** More robust classification; the quota stays far under 10,000 a day.
- **Amended by D-081 and D-084 (2026-10-22).** 28 and 29 day margins; sync state kept in `sync_runs.counts`.
- **Status.** adopted.
- **Sources.** VF-C1, VF-C2, VF-C4, VF-C10 to VF-C17; SA-M49, SA-M50.

## D-034 Phase 1 re-sequencing and Definition-of-Done split

- **Context.** The spec's 2-3 weeks cannot hold Phase 1 as written; the feasibility audit estimates 5-6 weeks before the verified additions; the revenue audit shows the money pages do not depend on the parser. Several DoD items depend on people outside the build.
- **Decision.** Replace "Phase 0 days 1-2, Phase 1 2-3 weeks" with milestones **M0 to M4** (`BUILD_PLAN_PHASE1.md`): M0 setup, smoke-test gate and parser fixtures; M1 the earn-first slice (money pages and lead funnel); M2 the archive engine; M3 admin completeness, sponsor placements and QR posters; M4 hardening and launch gates. Planning estimate: 40 working days of Claude Code work plus a 30% contingency cushion (12 working days) = 52 working days, about 10-11 weeks. Counted on weekdays from Monday 26 October 2026 with holidays not modelled, the 40 days end on Friday 18 December 2026 and the cushion runs to about Tuesday 5 January 2027. The money pages (M0 plus M1) can be READY about ten working days after the Part A inputs arrive, but G1 (public go-live) ALSO needs the legal pages reviewed, a verified domain, real prices (or approved "on quote") and a tested Payment Link, and it waits for them if they are late. Split the DoD into **Engineering complete** (every item proven by a named CI or E2E test) and **Launch gate** (owner inputs, legal review, real prices, domain, Search Console). The owner runs Track O (outreach, KYC, pricing, WhatsApp Business, description block) in parallel and can sell before the site exists. Phase 2 does not start until Phase 1 passes; no Phase 1 scope item is dropped without D-035.
  - **Placeholder gate at G1 (spec section 0 rule 5).** The fail-closed production check `scripts/check-placeholders.ts` is built in M1, not M4. At G1 no `TODO(owner)` may appear on any public page. Instead, any section that depends on a missing owner input is hidden automatically at build time: the WhatsApp Channel link and button, hero photos (fall back to the brand pattern), testimonials, the partners strip, Tamil lines (English only) and sponsor logos; `/support` hides the Channel button until OT-09 is supplied. So the Channel link (OT-09), photos (OT-25) and the Tamil review (OT-32) no longer block G1; they block only the display of those sections. M4 re-runs the same check as a final gate.
- **Consequences.** The headline promise changes from 2-3 weeks to a staged plan; the first rupee can come earlier than the archive.
- **Amended by D-065 and D-057 (2026-10-21).** The placeholder gate is enforced by making the deploy workflow strict-only (plain `npm run build` and CI run it non-strict) (D-065); hidden sections leave named markers that the gate lists (D-057).
- **Status.** proposed - needs owner approval.
- **Sources.** SA-C07, SA-C08.

## D-035 Phase 1 scope substitutions and re-timings

Each row below changes what spec section 17 lists for Phase 1. None is silent; each needs the owner's approval.

| # | Spec item | Change | Why | Fallback if the owner says no |
|---|---|---|---|---|
| 1 | 7.1 Trending players (most viewed in 30 days) | Replace with a "Recently added" rail built from site data | Derived YouTube metric and 30-day storage rule (D-016) | Build it only if YouTube's written reply allows |
| 2 | 8.3 match-page banner | Shows only on pages that pass an independent-value rule; off by default | YouTube III.G.1.d | Banners everywhere, accepting policy risk |
| 3 | 12.1 / 7.2 Pagefind search | JSON index for players and tournaments; Pagefind only if file count allows (D-010) | 20,000-file cap | Pagefind everywhere and Workers Paid |
| 4 | 7.7 public organizer contact | Click-to-reveal edge endpoint, never in HTML | Privacy scan and consent withdrawal | Static contact, accepting leak risk |
| 5 | 7.8 poster upload | Hardened upload pipeline in M3; if it slips the owner attaches the poster in the admin after approval | Upload abuse | Defer poster upload to P2 |
| 6 | 8.3 impression beacon | Kept, sequenced last in M3 with integrity controls; fallback page counts plus click log (D-031) | Beacon integrity | Defer the beacon to P2 |
| 7 | 8.7 / 14 subscribers CSV | Confirmed-email export only; phone numbers never exported in P1 | Unverified numbers | Full export, accepting consent risk |
| 8 | 14 editor role | Owner-only in P1 (D-007) | No permission matrix yet | Editors from day one with the matrix built first |
| 9 | 14 kanban board | Column view with move-to buttons and a table with status filter; no drag and drop | Time; revenue audit says a table is enough | Full drag and drop |
| 10 | 17 DoD 1, 2, 3 | Rewritten (D-017, D-013, D-008) | Untestable as written | Keep the spec wording and accept it is unmeasurable |
| 11 | 2.2 target "2,000 pages indexed" | Re-based on sitemap discovery excluding noindex pages (D-013) | Not controllable | Keep the number as an aspiration only |
| 12 | 10.8 / 14 Title check | Pulled from P2 into P1 (addition, about half a day) | Cheapest lever for parse quality | Keep in P2 |
| 13 | 9.5 description helper | Copy-only version (no OAuth) pulled into P1 (addition, about half a day) | The YouTube-to-site loop is the best traffic source | Keep in P2 |
| 14 | Results and draws pages | Not built in P1; recorded as a P2 candidate | Not in the spec | n/a |
| 15 | 14 admin hostname | Admin on `admin.<domain>` | XSS isolation | Same hostname |
| 16 | 8.2 static UPI QR on `/pricing` | HELD until the bank and the CA confirm that using a personal UPI ID for business collection is acceptable; meanwhile `/pricing` offers a Razorpay Payment Link or bank transfer (D-020 item 4) | Bank terms and tax treatment of personal-UPI business collection are unconfirmed | Publish the static QR as in spec 8.2, accepting the bank and tax risk |

The table has 16 rows. Row 16 was first recorded only inside D-020 item 4; it is listed here so the scope change is not silent.

- **Status.** proposed - needs owner approval.
- **Sources.** SA-C09, SA-M05, SA-M06, SA-M18, SA-M30, SA-M35, SA-M42, SA-M44, SA-N04.

## D-036 Spend triggers and professional help

- **Context.** Spec rule 8 requires asking before spending. The owner is on free tiers and wants to earn first.
- **Decision.** Nothing is bought without a message showing the exact amount and the trigger metric. The owner approves the TRIGGER in this record; each purchase is still confirmed with the exact amount before it is made (spec section 0 rule 8). Approving this record never pre-authorises a purchase:

| Item | Trigger | Verified amount |
|---|---|---|
| Workers Paid | first paid upgrade: 70% of the 100,000 requests/day on 3 days, or a need for more than 20,000 files or CPU (P2) | USD 5 a month minimum (VF-A10); the rupee amount is whatever the checkout shows on the day |
| Supabase Pro | first signed sponsor, first paid order, or database about 300 MB, whichever is first | from USD 25 a month; the owner's USD payment method is unverified; PITR (USD 100 or more a month) not justified at launch |
| Resend | 100 a day or 1,000 marketing contacts reached | Pro transactional USD 20 a month for 50,000; Pro marketing USD 40 a month for 5,000 contacts; Brevo free tier 300 a day is the alternative |
| GitHub minutes | free 2,000 minutes exhausted | Linux USD 0.006 a minute; try Workers Builds first (D-008) |
| R2 | not in Phase 1; needs a card | free tier 10 GB |
| Domain | D-023 | see D-023 |
| Razorpay | fees only; Rs 199 KYC fee may apply | see D-020 |
| Lawyer and CA | one-time review before launch (junior policy, privacy policy, submit-video licence, coverage agreement, takedown policy, e-commerce rules; entity, GST, TDS, reverse charge) | **no price is known; the owner sets the budget**; this is the one item the build cannot replace |
| Cloudflare paid plan | only if Cloudflare says Razorpay Checkout on a Free zone is not allowed | not verified |
| Mailbox (Zoho, Workspace, Fastmail) | optional | Workspace price not verified |
| WhatsApp Business Platform | only if the owner commits to list broadcasts | not verified |

- **Status.** proposed - needs owner approval.
- **Sources.** VF-A10, VF-A16, VF-A20, VF-B1, VF-F1; SA-M11.

## D-037 Compliance additions (e-commerce, IT Rules, SPDI, DPDP dates, CERT-In)

- **Context.** The Consumer Protection (E-Commerce) (Amendment) Rules 2026 take effect 2027-01-01, around launch; IT Rules timelines changed in February 2026; SPDI Rules and CERT-In directions apply now. All of this is from third-party summaries; the lawyer reads the Gazette.
- **Decision.** Build and QA items:
  - Legal name, address, customer-care and grievance officer (name, email, phone; acknowledged within 48 hours, resolved within one month); the complainant receives a copy of the recorded complaint.
  - A National Consumer Helpline registration step on the owner checklist; **LAWYER or CA** confirms whether a sole proprietor selling its own services and digital files must register and publish the self-audit certificate.
  - A one-page dark-pattern self-audit with a dated certificate shown in the footer or policies page, repeated yearly; QA rules: no countdown timers, no pre-ticked add-ons, no hidden fees, no auto-renewing membership without clear cancellation, no was-and-now pricing unless the lowest price of the previous 30 days is shown (keep Appendix C prices stable), "Sponsored", "Ad" and "Affiliate link" labels, express and affirmative consent wording.
  - IT Rules: acknowledge within 24 hours, resolve within 7 days, act within 3 hours on a court or government order; a quarterly user notice if any intermediary feature exists; no user-generated public content in Phase 1.
  - A one-page ASCI and DoCA checklist in the OWNER_GUIDE (YouTube paid-promotion tick; on-screen label for the stated durations; spoken disclosure; live streams carry a continuous on-screen label for the whole stream and an announcement at the start and end; first-line caption label; same language as the video; gifted gear counts as a material connection); no health, injury-recovery or supplement claims unless the speaker holds and states the qualification.
  - Privacy policy and grievance contact at launch under the SPDI Rules; DPDP duties from about 2027-05-13; CERT-In 6-hour reporting and 180-day logs.
  - A pre-launch legal QA step: check MeitY and the Gazette for DPDP and IT Rules amendments, and YouTube policy changes.
- **Consequences.** Compliance pages and a checklist are part of M1 and M4.
- **Status.** adopted (lawyer confirms applicability).
- **Sources.** VF-E7 to VF-E14, VF-E18; SA-M47.

## D-038 Repository, git identity and CI minutes

- **Context.** `git` has no user configured; the repo will hold PII-bearing fixtures; public repos auto-disable schedules after 60 days of inactivity; GitHub Free gives 2,000 private minutes a month.
- **Decision.** A **private** GitHub repository under the owner's account. A repo-local git identity (a name and an email the owner chooses, for example a GitHub noreply address) is set before the first commit; the first commit is `.gitignore` (D-027). Linux runners only. Minutes budget: sync about 4 runs a day at 1-2 minutes (120-240 minutes a month), backup under 10 minutes a week, PR CI 5-10 minutes each, builds per D-008; cache npm and Playwright; run Lighthouse and the full Playwright suite on pull requests to `main`, not on content publishes. If the minutes run out, pay the overage (1,000 extra minutes is about USD 6 at USD 0.006) or move builds to Workers Builds. Claude Code merges pull requests only after the owner says yes in chat; no GitHub UI is needed.
- **Consequences.** Free minutes are tight but sufficient for a measured plan.
- **Status.** proposed - needs owner approval.
- **Sources.** VF-A16, VF-A18; SA-C06.

## D-039 Uptime monitor for the home page and the lead endpoint

- **Context.** Spec 12.7 asks for an uptime check on the home page and the form endpoint. The dead-man switch in D-008 covers only the sync, so a silent outage of the lead form would lose enquiries (revenue) without anyone noticing. Free-tier terms of any monitoring tool change and have not been verified here.
- **Decision.**
  - **M1 deliverable.** An external free-tier uptime monitor watches two URLs: the home page, and `GET /api/health` on the lead endpoint's Worker. The health path does no database write and returns only a minimal status (no secrets, no version detail); it is noindex and not cached (D-029). Alerts go to Telegram and to email (the owner's address), so a Telegram failure alone does not hide an outage. Until the custom domain is live the monitor watches the `*.workers.dev` URL, and it is pointed at the production hostname at G1 (D-023).
  - **The tool is an owner-approved choice.** Candidates: UptimeRobot, Better Stack, Cloudflare health checks. At M1 start Claude verifies the current free-tier terms of each (check interval, number of monitors, Telegram and email alert options, any commercial-use restriction) and recommends one; the owner approves and signs up (OT-44). No limit is quoted in this record. The monitor interval is chosen so the pings stay well inside the request budget in D-009.
  - **Fallback if no free tier fits.** A Worker Cron Trigger or scheduled workflow that calls the same two URLs and alerts through the same channels. This is weaker because it shares fate with the platform it watches, so it is a stop-gap only.
  - **Test (M1).** The health path returns 200 and writes nothing; a deliberate outage (the monitored URL made to fail) produces both a Telegram alert and an email alert before G1.
- **Consequences.** One more owner sign-up (OT-44) that blocks M1 go-live; a small, constant number of extra requests each day.
- **Amended by D-067 (monitor choice proposed) (2026-10-21).** The candidates were re-checked (Cloudflare Health Checks are not on the Free plan, UptimeRobot Free has no Telegram, HetrixTools added and recommended), the health response and the keyword `"lead":"ready"` are fixed, and limits are now quoted with their date in `docs/UPTIME_MONITOR_OPTIONS.md`.
- **Status.** proposed - needs owner approval.
- **Sources.** Spec 12.7; SA-M08; D-008, D-023, D-029.
- **Amended by D-097 (2026-10-22).** "the lead endpoint's Worker" is a Vercel function; the monitored URLs are unchanged.

## D-040 M0 outcomes and toolchain facts

- **Context.** Milestone M0 was built by four workstreams (the G0 smoke test, the parser skeleton with red tests, the brand kit, and repo hygiene with CI). They found facts that differ from the plan; all were verified on 2026-10-21. This record keeps the toolchain outcomes in one place. It does not repeat the numbers: the G0 measurements are in the "G0 outcome" under D-003 and in `docs/G0_RESULT.md`; the brand findings are in D-041 and `docs/BRAND.md`; the parser findings are under D-017.
- **Decision.**
  1. **G0 verdict: PASS (local checks) on this Windows 10 PC.** Wrangler and workerd run on Windows 10 build 19042 despite Cloudflare listing only Windows 11; `astro dev`, `astro preview`, `astro build` (including 15,000 pages), `wrangler deploy --dry-run`, `astro check` and Vitest all work in the spaced project path. The fallback ladder was not needed. No install-script allow-list is needed (D-002). Evidence and numbers: D-003 "G0 outcome" and `docs/G0_RESULT.md`. **Still PENDING** (they need the owner): the real hello-world deploy from GitHub Actions (OT-02), the Playwright smoke test and Lighthouse (about a 500 MB browser download needs approval), and build timing on a GitHub runner (VF-A24). Production builds and deploys stay in CI because Wrangler officially supports Windows 11 only (D-008).
  2. **Versions rule.** The `.npmrc` `min-release-age=7` rule beats the "latest" list: the versions installed on 2026-10-20 are what that rule allowed (a version published less than 7 days earlier is refused), so several are lower than the targets in `VERIFIED_FACTS.md` section 1 (for example astro 7.3.8 against 7.4.1). The installed list is `VERIFIED_FACTS.md` section 1b; the rule and the `@types/node` addition are in D-002. Re-check at each milestone start; re-run the quick G0 checks when a pin moves.
  3. **Test split.** `npm test` runs only tests that must be GREEN (599 pass at M0 close). The parser's intentional RED test-first files, `tests/parser/fixtures.red.test.ts` and `tests/parser/real-titles.smoke.test.ts` (147 tests, all failing only with "parseTitle returned NOT_IMPLEMENTED"), are excluded from `npm test` and run through `npm run test:red` (`vitest.red.config.ts`). **At M2b, when the parser is implemented, delete the exclude and the red config** so every parser test runs in `npm test`. One test is skipped on purpose (PF-041, Tamil vocabulary). `npm run check` (`astro check`) reports 0 errors and `npm run build` succeeds. This settles the open point in `docs/G0_RESULT.md` step 5 about how the default `npm test` should treat RED tests.
  4. **Machine facts.** The dev PC is an Intel i3-4030U (2 cores, 4 threads) with 8.1 GB RAM, Node 24.20.0 and npm 11.19.0: fine for the build but slow, and slower still when shared with other tools (the G0 times are indicative, not lab figures). `git init` has been run; there are **no commits and no git identity yet**: the identity is the owner's choice (D-038) and the first commit is `.gitignore` (D-027).
  5. **Brand kit.** Delivered as a draft for the owner's approval (OT-23); its spec deviations are in D-041.
- **Consequences.** The plan's machine figures and version lists are corrected rather than silently drifting; the owner-dependent G0 items stay visible as pending, not as failures; the RED-test split keeps `npm test` and CI green during M0 to M2a without hiding the parser work still to do.
- **Status.** adopted.
- **Sources.** `docs/G0_RESULT.md`; VF-A27, VF-A28, VF-A29; D-002, D-003, D-008, D-009, D-017, D-038.
- **Amended by D-097 (2026-10-22).** the wrangler, workerd and Cloudflare Workers facts here describe the retired host; they stay as the G0 record.

## D-041 Brand token deviations from the spec

- **Context.** The M0 brand kit (`docs/BRAND.md`, `src/styles/tokens.css`) uses the spec 5.3 hex values exactly and checks every colour pair against WCAG 2.2 AA with `scripts/brand-contrast.mjs` (48 pairs on 2026-10-21: 37 pass, 0 fail, 9 banned on purpose, 2 decorative). No pair the spec asks for fails AA, but the spec is silent on dark sections and on control edges, and a few of its figures and assumptions are off. These are recorded here under spec rule 3. The owner approves the logo and tagline under OT-23 using `docs/brand-preview.html`, which shows three tagline options and picks none.
- **Decision.**
  1. **Spec correction (reference ratio).** Slate on feather is **5.20:1**, not about 5.1:1 as spec 5.3 says; it still passes AA. The other spec reference ratios match (white on court 6.25, ink on volt 14.55, white on live 5.59).
  2. **Derived `mist` text colour for dark sections.** On the ink background the spec's slate (3.35:1), live red (3.33:1) and court green (2.98:1) all fail text contrast. A derived lighter token, `--ps-mist` `#A7B6BA` (8.92:1 on ink), is the secondary text colour on dark sections. Red on a dark section is a LIVE fill with white text, never red text; court green is not used for text, icons or focus rings on ink (volt is used there). Four more derived tokens close smaller gaps (`ink-soft`, `court-tint`, `live-tint`, `border-on-dark`); all five are listed in `docs/BRAND.md` and are not in the spec.
  3. **Control-border token.** `--ps-border` `#DDE3E1` is only 1.21:1 on feather (1.30:1 on white), below the 3:1 that WCAG 1.4.11 needs for the edge of a form control. It is for decorative dividers only. Inputs and outline buttons use a stronger `--ps-line-strong` (slate, 5.20:1).
  4. **Rupee glyph fallback.** The rupee sign (U+20B9) is missing from the Latin font subsets of Barlow Condensed and Inter (it sits in `latin-ext`), so prices render through Noto Sans Tamil, which is in every font stack and has the glyph (about 15 KB). `latin-ext` is deliberately not loaded. If the owner dislikes the mixed rupee glyph, the alternatives are Barlow Condensed `latin-ext` 700 and 800 (about 14.6 kB each, headings only) or Inter `latin-ext` (about 85 kB, avoid).
  5. **Open Graph PNG and icon rasters need a rasteriser: owner approval.** The default Open Graph image and the favicon set (`og-default.png` 1200 x 630, `favicon.ico`, 192 and 512 px PNGs, `apple-touch-icon` 180 px, a 1024 px avatar) need PNG or ICO files, and `docs/BRAND.md` reports that WhatsApp, Facebook and X link previews do not render an SVG `og:image` (not re-tested; test before relying on it). The SVGs are the masters. **No image rasteriser is installed, and installing one needs the owner's approval** (CLAUDE.md ask-first list). Candidate routes, none tried: a one-off Node script with an approved package (for example `@resvg/resvg-js` or `sharp`), or the Microsoft Edge that ships with Windows 10 run headless, which installs nothing but still needs the lead's okay. Until approved, the site ships with the SVGs only and the PNG set is a G1 blocker for link previews and installable-app icons.
  6. **Other brand findings that affect the plan.** (a) The Tamil H1 in the spec's Appendix B does not translate its English H1: it matches tagline C ("Where Tamil Nadu badminton lives"), not tagline A, so whichever tagline the owner picks, a native speaker rewrites the Tamil line (OT-32). (b) Lucide ships an extra MIT notice for Feather-derived icons: keep both licence texts in `docs/licenses/` (a small correction to VF-F14). (c) `public/brand/og-default.svg` carries a `TODO(owner)` XML comment for the tagline zone, so the M1 placeholder gate (`scripts/check-placeholders.ts`, D-034) must either skip `public/brand/*.svg` or run after the owner has picked the tagline; the file must not ship to production before the pick. (d) The spec's "8 px grid" is kept as even steps on Tailwind's 4 px unit.
- **Consequences.** Dark sections and form controls meet AA without changing any spec colour; the owner has five derived colours and one stronger border rule to approve; the Open Graph and icon rasters wait for one owner decision about a tool.
- **Amended by D-064 (2026-10-21).** The placeholder gate excuses only a `TODO(owner)` inside an XML comment of `brand/og-default.svg`; a marker in its visible text still fails.
- **Status.** proposed - needs owner approval for the rasteriser (item 5 only). Items 1 to 4 and 6 are technical, cost nothing and are adopted; the owner still signs off the visual set (logo, tagline, derived colours) under OT-23.
- **Sources.** `docs/BRAND.md`; spec 5.2, 5.3, 5.4; VF-F13, VF-F14; D-002, D-034.

## D-042 Lead endpoint: order of checks, idempotency, reference codes and stored data

- **Context.** Milestone M1 built `POST /api/lead` (spec 7.x, 8.1, 11.2; D-025 random `PS-YYYY-` references; D-029 form rules). A Turnstile token works once (a replay returns `timeout-or-duplicate`, TP-A2.2), so a retry cannot re-verify it. The three M1 reviews (security S-, correctness B-, conformance C-) changed the order and added limits; this record is the merged result. Field-level rules are in D-048, failure handling in D-043, limits in D-044, alert content in D-045.
- **Decision.**
  - **Order of checks:** method, same-origin `Origin`, content type (415), body cap of 20 KB read as a stream and cut at the cap (413), JSON (a top-level value that is not an object is a plain 400, B-3), validation (422), honeypot and fill time, configuration check, per-connection limit, **idempotency lookup**, global flood breaker, Turnstile (fail closed), per-phone and per-email limits, insert, owner alert, response. `POST /api/event` reads its body the same way (S-3).
  - **Idempotency before Turnstile.** The same `idempotencyKey` with the same contact returns the same `ref` (HTTP 200, `replay: true`) without a new siteverify call, row or alert; the same key with a different contact is `duplicate` (409); two identical requests racing are settled by the `leads_idempotency_key_uq` constraint.
  - **Reference code** `PS-<IST year>-<6 characters>`: 30 random bits from `crypto.getRandomValues`, Crockford base32 without I, L, O, U, never sequential; a collision on `leads_ref_code_uq` retries with a new suffix (up to 4 times).
  - **Stored:** the contract fields in `leads`, kind-specific fields in `payload` jsonb, consent id, version and time, a pseudonymous connection hash (D-044), `alert_state`. Never the raw IP, the Turnstile token or the request body. A trigger writes the `created` row of `lead_events`. Logs are JSON lines with only outcome, error code, kind, reference, correlation id and HTTP status; a test spies on every `console` method and asserts no personal value appears.
  - **A tournament listing with the coverage box ticked** also creates a linked coverage lead (own reference, deterministic idempotency key, `parent_lead_id`); the owner is alerted once for both. `leads.type` accepts `tournament_submission` (not in spec 11.2) until the M3 tournament queue exists.
  - **Consent version** is stored as the form supplies it if it matches `^[A-Za-z0-9._-]{1,40}$` and the id is `lead-notice`: a tab opened before a wording change must not lose a lead.
  - **Honeypot** field `website`: a hit returns a normal success with the WhatsApp link and stores nothing (browser autofill can fill a hidden field; a real person still gets a way to reach us).
  - **Fill time:** the client-reported `elapsedMs` below `MIN_FILL_MS` (1,000 ms) answers `rate_limited` (a retry works); an absent value means no check; the server clamps the value (D-048).
  - **Coverage `startDate` is optional in the contract** (loosening a contract later breaks callers, tightening does not) while the forms require it (D-025, D-053).
  - Every API response is `no-store` and `noindex`. The Telegram text is plain with no parse mode (D-029). Telegram is retried once on a network error or a 5xx; a 429 is not retried (one chat, lead volume, the email channel covers it, and a wait would add latency inside the visitor's request).
- **Consequences.** `docs/m1/leads-api.md` is the reference for the form code; contract changes are additive only. CPU time against the Workers Free limit of 10 ms is **not measured**: a stored lead makes about 18 subrequests (counters 2, lookup 1, global 1, siteverify 1, contact counters 4, insert 1, evidence and hit writes 5, alert 1, alert state 2; about 22 with email on, about 25 for a tournament listing with the coverage box and email); the limit is 50. Measure CPU in Workers Logs on the first preview deploy; if it is tight, drop the database connection counter and rely on the Rate Limiting binding (D-044).
- **Status.** adopted.
- **Sources.** `docs/m1/leadbackend-notes.md` sections 2 and 3 (deviations 5 to 12); `docs/m1/leads-api.md`; `docs/m1/fix-backend-notes.md` (S-3, S-6, B-3, B-4, section 7); TP-A2.2 and TP-A7 in `docs/m1/third-party-integration-facts.md`.

## D-043 Failure modes: nothing is lost silently, the visitor can always reach the owner

- **Context.** Spec 12.7 and D-029 ask for no silent loss and a WhatsApp fallback. Cloudflare's Turnstile can be unreachable; the database or Telegram can fail.
- **Decision.**
  1. **The database cannot store the lead** (insert fails, database down, secret missing): HTTP 503 `degraded` with the WhatsApp link, a provisional reference quoted in the WhatsApp text and a correlation id. The owner is alerted (Telegram, and email if on) with `LEAD NOT SAVED (database problem)`, only after Turnstile passed so a spammer cannot trigger it; content per D-045. If Telegram is also down a `degraded_unalerted` log line records it. Not a fake success: the visitor must not believe a stored enquiry exists.
  2. **The database is fine but the alerts fail:** the lead is saved and the visitor sees success; the row gets `alert_state = 'failed'` (indexed) and a `lead_events` row `alert_failed`; email is an independent second channel, so a lead is `failed` only if every configured channel failed. A job that re-sends alerts for rows with `alert_state <> 'sent'` is **not built** (M2a); until then the owner finds failed alerts in Supabase Studio.
  3. **Rate-limit counters unavailable:** fail open (a lead is not blocked); the insert then shows whether the database is really down.
  4. **Turnstile unreachable, wrong, missing secret, hostname or action mismatch:** fail closed (`turnstile` code, WhatsApp link included); nothing stored, nobody alerted.
  5. **Unconfigured endpoint** (no Supabase URL, Turnstile secret or `HMAC_KEY`, or a refused value): `degraded` with the WhatsApp link, no alert; `/api/health` reports not ready (D-067).
  6. **Forms:** a build without `PUBLIC_TURNSTILE_SITE_KEY` renders no form (the page shows "This form is not switched on yet" and the WhatsApp button, and prints a `TODO(owner)` so the strict gate fails); a development build shows a dev-only notice and the server decides. A form never silently skips the check.
  7. **Retry rule in the browser:** only "no answer at all" (network error, timeout) is retried automatically, once, with the same body and key (safe because the server reads the key before the token). Any answer, `degraded` included, is final for that attempt: the widget is reset, the visitor sees the real message with the WhatsApp fallback and sends again with a fresh token and the same key (B-5).
- **Consequences.** The owner may receive an alert for a lead that is not in the database and must reply on WhatsApp; the "not saved" alert is not de-duplicated against a retry that later succeeds (the reference differs). Keeping the typed data on every failure is part of the contract.
- **Status.** adopted.
- **Sources.** `docs/m1/leadbackend-notes.md` P1 and section 2; `docs/m1/research-notes.md` proposal 3; `docs/m1/forms-notes.md` P4; `docs/m1/fix-forms-notes.md` B-5; `docs/m1/fix-backend-notes.md` P-F2.

## D-044 Rate limits, flood breaker, hashing and growth control

- **Context.** D-029 asks for the Workers Rate Limiting binding plus a database counter. Review S-6 showed that per-IP, per-phone and per-email limits do not stop a distributed flood or plus-aliased addresses; B-6 showed that failed attempts used up a visitor's allowance; S-7 showed unbounded table growth. India's carrier NAT puts many people behind one IP, so the IP limit is generous.
- **Decision.**
  - **Limits (engineering defaults, not business facts; constants in `src/lib/security/ratelimit.ts`):** per connection (HMAC of the IPv4 address or the IPv6 /64) 20 an hour in the database counter, plus the optional Workers Rate Limiting bindings `LEAD_RATE_LIMITER` and `EVENT_RATE_LIMITER`; per phone 3 an hour and 8 a day; per email 3 an hour and 8 a day; one acknowledgement mail per address per 24 hours; counter rows older than 2 days purged opportunistically. `POST /api/event` has no Turnstile: 60 a minute per connection hash per isolate plus the binding.
  - **Global circuit breaker:** at most `LEAD_GLOBAL_HOURLY_CAP` (default 40) accepted enquiries an hour across all visitors; checked after the idempotency lookup and before Turnstile (a flood costs no siteverify calls, a replay of a stored enquiry still works); counted only when a lead was stored. When it trips: 429 `rate_limited` with the WhatsApp link and one "FLOOD PROTECTION IS ON" notice to the owner per hour (no visitor data).
  - **Email key** folds `+tag` everywhere and dots for gmail.com and googlemail.com; used for the per-email limit and the once-a-day acknowledgement.
  - **Accounting:** the phone, email and global hits are recorded only after the lead row was stored, so three degraded failures no longer lock a visitor out; the connection hit is per attempt. `retryAfterSec` is the real wait.
  - **Hashing:** HMAC-SHA-256 with `HMAC_KEY` = `<key id>:<random secret of at least 32 characters>`, output `kid.<32 hex>` (128 bits), documented as pseudonymous (D-029).
- **Consequences.** A real rush above the cap is sent to WhatsApp for the rest of the hour (the owner is told); tune the numbers after real traffic. Not done: an acknowledgement limit per IP, an email-ownership check. **Growth control (S-7) is documented, not built, and is a G1 item:** (1) add the two `ratelimits` bindings to `wrangler.jsonc` (lead-owned; syntax checked 2026-10-21, Wrangler 4.36 or later, `period` 10 or 60, "permissive, eventually consistent"; `wrangler.jsonc` has none yet, so only the database counter runs); (2) build the retention job (a Worker cron in M2a or a scheduled workflow: delete `events` and `outbound_clicks` older than 90 days, `rate_limit_hits` and `daily_salts` older than 2 days, aggregating first if the numbers matter); (3) the planned storage alert at 70 percent. Without them a patient attacker, bounded by the 100,000 requests a day of Workers Free, could fill the 500 MB Supabase Free database and make every lead degrade to WhatsApp.
- **Status.** adopted.
- **Sources.** `docs/m1/leadbackend-notes.md` P2; `docs/m1/fix-backend-notes.md` P-F3, S-6, S-7, B-6, C-19 and section 7; TP-A7.

## D-045 Owner alert content and the Telegram phone switch

- **Context.** D-029 says the Telegram alert holds type, reference, first name or initials, district and "a deep link only", and D-025 says "minimal text plus a deep link". The first build took the deep link to be the customer's `wa.me` reply link, which puts the unverified customer's phone number inside every Telegram message and every owner email, outside D-029 and the processors story in D-028 (review S-5 and C-4, major). The Privacy page must say only what is true.
- **Decision.**
  - **Default (variable unset):** the alert (Telegram and the owner email, which is the same alert) holds exactly: the kind, the reference, the first name (letters only) or an initial, `Page: <path>`, and the pointer "Open the lead in Supabase Studio (leads table, reference <ref>)" until the M3 admin exists. **No phone, no `wa.me` link, no email address, no district, no free text.** The "not saved" alert (D-043) holds no contact details by default and tells the owner to watch WhatsApp for a message quoting the reference. Plain text, no parse mode.
  - **Switch:** the Worker variable `TELEGRAM_ALERT_PHONE_LINK` exactly `true` adds the district and the customer's WhatsApp reply link (which contains the phone). The owner email follows the same switch. No other value switches it on.
  - **Turning it on is a decision for the owner and the lawyer** and is done in ONE change: the Worker variable, `features.telegramPhoneLink` in `src/content/legal/status.ts`, a re-read of the `lead-notice` consent text (it does not say the phone goes to Telegram; a change needs a new version and a new pin), Resend added to the privacy sentence for the email, and a note in D-029.
  - A guard test calls `buildAlertText()` and fails if the default alert (normal or "not saved") holds a phone, a `wa.me` link, an at-sign or a district.
- **Consequences.** Until the M3 admin exists the owner opens Supabase Studio to reply (slower from a phone); the district is dropped from the default alert. The Privacy page default sentence and the code agree.
- **Status.** proposed - needs owner approval (the default is OFF and is the safe behaviour; whether to switch the phone link on is the owner's and the lawyer's call).
- **Sources.** `docs/m1/leadbackend-notes.md` deviation 2 and open question 1; `docs/m1/fix-backend-notes.md` P-F2 (S-5, C-4); `docs/m1/fix-legal-notes.md` P-L3; `docs/legal/LAWYER_BRIEFING.md` sections 2 and 8; shared rule R-TELEGRAM-PHONE in the fix-wave brief.

## D-046 A reply time is promised only when the owner supplies it

- **Context.** The Appendix D template says "within 24 hours". The first build defaulted the acknowledgement email to "24 hours" and never passed the owner's setting (review B-9, C-7): an invented promise. No reply-time promise is a decision Claude may make.
- **Decision.** The acknowledgement email and the confirmation screen promise a reply time only when `site.replyTimePromise` (owner-supplied, `null` today) is set and passed in as `replyWindow`; otherwise they say "We will get back to you as soon as we can." No default time exists anywhere. A guard test in `tests/legal/wording.test.ts` fails on any sentence that promises a reply, answer or "get back to you" within a time unless it concerns a complaint, request, notice or order (the 24 hours, 48 hours, 7 days and 3 hours on the legal pages are for those). The confirmation screen never says an email was sent (no acknowledgement mail exists until the domain is verified, D-022).
- **Consequences.** The owner supplies `site.replyTimePromise` (for example a number of hours in the owner's own words) to turn the promise on; the acknowledgement mail also needs `EMAIL_ENABLED` exactly `true`.
- **Status.** adopted.
- **Sources.** `docs/m1/fix-backend-notes.md` B-9, C-7; `docs/m1/fix-legal-notes.md` B-9, C-7; `docs/m1/forms-notes.md` sections 1 and 8; shared rule R-ACK-PROMISE.

## D-047 Turnstile test keys work only with an explicit switch

- **Context.** Cloudflare's published Turnstile TEST secrets accept ONLY the public dummy token (`XXXX.DUMMY.TOKEN.XXXX`) and reject real tokens (Cloudflare's testing page, read 2026-10-21). On a live site that is bad in two ways: real visitors' tokens would be rejected (the forms would fail for everyone), and anyone who knows the public dummy token could skip the widget and pass the spam check. The first build detected test secrets from their shape and skipped the hostname and action checks, so a copied example or a pasted dev value could silently weaken the spam check in production (review S-1, major). Correction to the first wording of this record, which said the test secrets accept any token: they accept only the dummy token, which is public.
- **Decision.** A published test secret is accepted ONLY when the Worker variable `TURNSTILE_ALLOW_TEST_KEYS` is exactly `true` (dev and preview only). Without it, a test secret makes `/api/health` report `ready:false` with `reason: "turnstile_test_key"` and `/api/lead` answer 503 `degraded`, with no siteverify, database or Telegram call. Hostname and action (`lead`) checks are never skipped in non-test mode; there is no auto-detection from the key's shape. While the variable is on, `/api/health` also shows `testMode:true`, so production can be watched for it. `.env.example` seeds no test secret (a dev machine puts one in `.dev.vars` together with the variable). The secrets loader refuses a Turnstile test secret as the real secret; the release check refuses a Turnstile TEST site key when indexing is on and warns on one otherwise.
- **Consequences.** A dev machine needs two lines in `.dev.vars`. `TURNSTILE_ALLOW_TEST_KEYS` must never be set on the production Worker. Requested of Infra, not built: a release-time fetch of the target's `/api/health` that fails on `testMode:true` or `ready:false`.
- **Status.** adopted.
- **Sources.** `docs/m1/fix-backend-notes.md` P-F1, S-1, section 8; `docs/m1/fix-infra-notes.md` (loader and release check); TP-A2.3 and TP-A2.2; shared rule R-TURNSTILE-TEST.
- **Amended by D-097 (2026-10-22).** "Worker variable" means a Vercel environment variable; `.dev.vars` becomes the local env file named in `docs/SECRETS.md`. The rule (never set on Production) is unchanged.

## D-048 Validation: shared rules, client and server parity

- **Context.** The zod contract adds about 30 KB gzip to each form page, which React already leaves little room for (D-066). Reviewers found real input rejected (B-1 pasted phone numbers, B-2 common characters in event names), a date window missing (B-18), `elapsedMs` rejecting whole requests (B-4) and client and server disagreeing (B-13).
- **Decision.**
  - **The server is the authority and validates with zod** (`src/lib/contracts/lead.ts`). The browser does not ship zod: it validates with `src/lib/forms/rules.ts` over zero-dependency shared primitives in `src/lib/contracts/lead-constants.ts` (character patterns, limits, `normalisePhone`, the date window, the elapsed clamp). `tests/forms/parity.test.ts` compares client and server on about 350 good and bad inputs plus a seeded fuzz corpus (20,870 candidate values) across every field of every form, and asserts outcomes, so a rule change that is not copied fails. The rule sets (`NAME_RULES`, `SHORT_RULES` and the others) are still copied in `rules.ts`; the better fix is a zod-free rule module imported by both (request R1, open).
  - **R-PHONE:** before validating a phone number, remove U+00A0, U+2007, U+2009, U+202F, U+200B, U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069 and U+FEFF; then apply the separator and digit rules. A number pasted from WhatsApp or Contacts is accepted.
  - **R-TEXT:** single-line free-text fields (event, venue, budget, fee, organisation, company) additionally allow the rupee sign, en dash, em dash, curly single and double quotes, `%`, `!`, `?` and the middle dot. Control characters, CR and LF, angle brackets, braces, square brackets, backslash, pipe, backtick, `;`, `*`, `_` and a leading `=` stay refused. A person's name (`NAME_CHARS_RE`) is deliberately unchanged.
  - **R-DATE:** a coverage or tournament start date must be a real calendar date from yesterday (IST) to 1,095 days after today (IST); code `date_out_of_range`, message "Please check the date: it should be from yesterday up to three years ahead." The clock is injectable on both sides. End dates and `startMonth` keep the plain rule (real date, 2000 to 2100, end not before start).
  - **R-ELAPSED:** the server clamps `elapsedMs` into 0 to 86,400,000 (a non-integer counts as 0) and never rejects for it; the client clamps, restarts its timer after every send, and a retry without an edit sends no timer (a quick "Try again" must not look like a bot, because under 1,000 ms is `rate_limited`).
  - **Trimmed value:** the client checks the same trimmed value `buildPayload` sends (B-13).
  - **Paths and UTM:** `source.path` and event paths need one leading slash (`//x`, `/\x`, `/a//b` and `..` are refused); UTM values allow letters, marks, digits, space and `_ . -`, never a leading `= + - @` (S-14).
  - **Text sanitiser:** the URL-detection pattern was made linear-time (S-4: 1,500 hyphens-then-Tamil characters 0.16 ms against 139 ms before); the client uses the same module.
  - No public text carries an example phone number (the `invalid_phone` message was reworded without digits), so the privacy scan has no exception for one.
- **Consequences.** Two places to change a rule; the parity test is the net. Tests that call `validateLeadRequest(payload)` without `{ now }` use the real clock. `endDate` and `startMonth` are not bounded above or below by a window; if the owner wants that, it is a one-line rule on each side.
- **Status.** adopted.
- **Sources.** `docs/m1/forms-notes.md` P1 and deviation 1; `docs/m1/fix-forms-notes.md` sections 1, 3 (B-1, B-2, B-4, B-13, B-18); `docs/m1/fix-backend-notes.md` B-1 to B-4, B-18, S-4, S-14; shared rules R-PHONE, R-TEXT, R-DATE, R-ELAPSED; `docs/m1/infra-notes.md` R3.

## D-049 Supabase access rules and the M1 private tables

- **Context.** D-005 puts public data in `api` views. The M1 lead funnel needs private tables that only a Worker with the secret key reaches. Reviews found a gap in default privileges (S-16), an unconstrained destination for the secret key (S-17) and that the SQL has never run (C-6).
- **Decision.**
  - **Private M1 tables** (`leads`, `lead_events`, `events`, `outbound_clicks`, `daily_salts`, the rate-limit counters) live in schema `public` with RLS enabled, no policies, all privileges revoked from `public`, `anon` and `authenticated`, and explicit grants to `service_role` only (`leads`: select, insert, update; no delete, retention anonymises). `api` stays for public views. The project's exposed-schema setting must keep `public` (otherwise `Content-Profile` headers are needed). `status`, `type` and `alert_state` are `text` with CHECK constraints, not enums (additive changes need no `ALTER TYPE`).
  - **Default privileges:** migration 0001 runs `alter default privileges for role postgres in schema public` to revoke all on future tables and sequences from `anon` and `authenticated`, and execute on future functions from `public`, `anon` and `authenticated`, before the first table; `supabase/checks/0001_assertions.sql` checks EVERY table, view and foreign table in `public` (RLS on, no table or column privilege for the API roles, no API-role policy) and `pg_default_acl`.
  - **The secret key** goes on the `apikey` header only, never `Authorization` (the keys are not JWTs, TP-A4); inserts use `Prefer: return=minimal`; errors are reduced to status, code and constraint name (a PostgREST 409 echoes the values). The key is sent only to `https://<ref>.supabase.co` (one label, no user info, no port, no path); anything else throws `supabase_url_refused` before any request and the endpoint is not ready. `SUPABASE_ALLOW_LOCAL_URL` exactly `true` allows loopback for local development.
  - **Files:** `supabase/migrations/0001_lead_funnel.sql` and `0002_consent_records.sql` (numbered, not timestamped; rename before the first push if timestamps are preferred), one `supabase/checks/000N_assertions.sql` each. `tests/supabase/migrations-structure.test.ts` parses every migration and fails on a table without RLS or revoke, a grant to a role other than `service_role`, an API-role policy or an unsafe function, and is run against deliberately broken samples. `scripts/anon-harness.mjs` refuses any key that is not `sb_publishable_...`; every future table is added to the harness manifest and the assertions.
  - **Verification gap (C-6, still open):** nothing has run `0001` or `0002` on a real Postgres. Before any form goes live (G1): apply both to the DEV project once OT-03 exists, run both assertion scripts and the harness, then send one lead from a preview Worker with Cloudflare test keys and `TURNSTILE_ALLOW_TEST_KEYS=true` on the preview only. Two statements need eyes at that first run: the `notice_versions_sha256_matches` check constraint and `alter default privileges for role postgres` as the SQL-editor role. D-051 proposes a local run before that.
- **Consequences.** A custom Supabase domain would need a code change and a decision. Every future table is closed by default. How the Supabase CLI binary is allowed under `.npmrc` `ignore-scripts=true` is not decided (the dashboard SQL editor needs no install; the CLI needs an explicit `npm rebuild` and a note, per the `.npmrc` policy).
- **Status.** adopted.
- **Sources.** `docs/m1/leadbackend-notes.md` P3, deviations 3, 4, 6; `docs/m1/fix-backend-notes.md` P-F6, S-16, S-17, C-6, section 6; TP-A4; `supabase/README.md`.

## D-050 Consent evidence tables (migration 0002)

- **Context.** D-028 (adopted) asks for `notice_versions` (full text and sha256) and an append-only `consent_events`; review C-10 found neither in `0001_lead_funnel.sql`.
- **Decision.** `supabase/migrations/0002_consent_records.sql` adds `notice_versions (id, version, sha256, text, created_at)` (primary key id and version; the database recomputes the hash with a check constraint; immutable) and the append-only `consent_events (id, lead_id, notice_id, notice_version, notice_sha256, given, channel, ip_hash, created_at)`. RLS on, no policies, `service_role` select and insert only, triggers refuse update, delete and truncate even for the owner role. After the lead is stored the handler records the lead notice (`given: true`), the tournament public-contact box (`given` as ticked) and one for the linked coverage lead; the text and hash are upserted once per version; an unknown old version is stored as supplied with `notice_sha256` null; a failure never fails the visitor (a `consent_unrecorded` log line, no personal data). On the wording side the eight consent ids are pinned in `tests/legal/consent.test.ts`, versions are pinned by SHA-256 (an edit without a version bump fails), and keys for later forms (`alertsSignup`, `adultConfirmation`, `videoRights`, `videoLicence`, `videoRemoval`, `requestNotice`) are defined now, none pre-ticked.
- **Consequences.** The database holds the exact notice text and its hash per version and consent rows are never edited. **Not built (M3 or Phase 2):** D-028's suppression list, the `erasure_log` and the withdrawal flow; while `erasure_log` does not exist `features.erasureLog` stays off and the Privacy page says nothing about it. A visitor on a very old open tab gets a consent row without a hash.
- **Status.** adopted.
- **Sources.** `docs/m1/fix-backend-notes.md` C-10, P-F4; `docs/m1/fix-legal-notes.md` C-10; `docs/m1/legal-notes.md` P-3.

## D-051 Portable PostgreSQL to run the migrations on this PC

- **Context.** No Postgres is available here (no Docker, D-004), so the lead-funnel SQL has only been checked by static tests (D-049, C-6). A real run on the dev project needs OT-03 (the dev Supabase project). Downloading large things is on the ask-first list.
- **Decision.** Proposed: download a portable PostgreSQL (the EnterpriseDB binary zip, no installer, no administrator rights) into a folder outside the repository, and add `supabase/checks/local_bootstrap.sql` (creates the roles `anon`, `authenticated` and `service_role` and a stand-in for the `postgres` default grants), so both migrations and the assertion scripts run locally. Claude states the exact file, source and size before downloading.
- **Consequences.** It would catch syntax and logic errors today (trigger functions, the `sha256` check). It does not replace the run on the dev project, because Supabase's own roles and defaults are what matter; that run stays a G1 blocker either way. Without approval, C-6 stays open until OT-03.
- **Amended by D-076 and D-096 (2026-10-22).** the owner approved the download; done, with the sizes and licence recorded.
- **Status.** proposed - needs owner approval.
- **Sources.** `docs/m1/fix-backend-notes.md` section 6, C-6.

## D-052 Form islands: one generic island, layered loading, disabled until loaded

- **Context.** Spec 12.5 (80 KB of first-party JavaScript, D-066) and D-010 (nothing heavy on the page-load path); reviews B-10 (a form submitted before it loaded navigated away with the data in the address bar), B-14 and C-1.
- **Decision.**
  - **One generic React island** `LeadForm`, hydrated with `client:visible`. Each page builds its `FormDef` at build time in the Astro frontmatter (`src/lib/forms/defs/*.ts`, never bundled for the browser) and passes it as JSON props; `FormDef.initial` carries the starting values. The four per-page island entries were removed.
  - **Four layers:** on view, React plus the first screen; on the first focus, tap or key press, the engine (Next, Back, Send, validation, reducer, payload, events) and, on multi-step forms, the choice boxes; on the last step, the spam-check logic (Cloudflare's `api.js` is injected from JavaScript on first interaction with `?render=explicit`, `size: flexible`, reset after every failed send and on expiry, token single use and valid 300 seconds); on Send, the thank-you screen or the failure panel. `tests/forms/bundle-guard.test.ts` fixes the first-load graph to an exact file list.
  - **Disabled until loaded:** the server HTML has the whole form in a `fieldset disabled` and a "Loading the form..." line; hydration enables it; a `<noscript>` block explains and offers WhatsApp. The server-rendered `<form method="post" novalidate>` can never put typed data into the address bar. The "spam check is still finishing" message clears when the widget reports solved.
  - **Idempotency key** is one UUID per form session, reused when the same data is sent again, replaced when the data changed or after a `duplicate` answer or a success. The failure screen keeps the typed data, offers "Try again" and a WhatsApp button with a prefilled summary scrubbed of emails, links and long digit runs and never containing name, phone, email, organisation, company or organizer.
- **Consequences.** JavaScript on view fell by 1.4 to 2 KB and HTML grew by 0.7 to 1.9 KB gzip; one island chunk is shared across the four pages; a new form needs a `defs/` file and a page, no island file. A visitor who sends loads about 15 KB more than one who only looks (D-066). Not browser-tested (D-075).
- **Status.** adopted.
- **Sources.** `docs/m1/forms-notes.md` P2 and section 1; `docs/m1/fix-forms-notes.md` P-F1 to P-F4, B-10, B-14; TP-A2.1.

## D-053 Form content deviations from the spec

- **Context.** The Forms worker recorded where the built forms differ from spec 7.8, 7.10, 7.11, Appendix B or D, or from the first brief.
- **Decision.**
  1. `/book`, `/partner` and `/tournaments/submit` are multi-step (3, 2 and 3 steps); `/contact` is one step. Step 1 asks four things (D-025). The client does not reuse the zod schemas (D-048).
  2. `startDate` is required by the `/book` form although optional in the contract (D-025).
  3. Budget is a free-text "Your budget" (a label up to 60 characters, no run of more than 6 digits); no budget bands were invented.
  4. `whatsappOk` is derived (true only if the visitor chooses WhatsApp as the way to reach them); `contactPreference` is an optional radio; no box is pre-ticked.
  5. The Partner page does not repeat "players, parents, coaches and organizers across Tamil Nadu" (D-024); it says "Reach Tamil Nadu's badminton community." and shows the owner-stated channel figures with their date (D-059).
  6. `form_error` is not sent (the forms send `form_start`, `form_submit` and `whatsapp_click`, D-070); the confirmation screen has no fixed "within 24 hours" (D-046; this departs from the Appendix B success line).
  7. The tournament poster is a link, not a file upload in M1 (D-035); featured listing records a request only and says "you do not pay on this page" (owner confirmation still wanted).
  8. `/partner` shows a media-kit download only when `site.mediaKitPdfPath` is set; `/contact` shows opening hours only when `site.contactHours` is set (both hidden otherwise, D-057); `/contact` renders the seller and grievance-officer block with each detail a `<Todo>` until supplied (OT-19).
- **Consequences.** Each is a safe default that the owner can change by data, not code; the filming-permission question is recorded separately (D-054).
- **Status.** adopted.
- **Sources.** `docs/m1/forms-notes.md` sections 1, 4, 5, 8; `docs/m1/fix-forms-notes.md` section 1.

## D-054 Filming-permission question on the booking form

- **Context.** D-019 and plan item 6 ask `/book` to capture whether written filming and monetisation permission has been agreed with the organizer. The first wording asked only whether filming and publishing had been agreed (review C-18). D-019 itself is still proposed and a lawyer reads its wording (briefing section 4B, question 2: is a WhatsApp or email enough?).
- **Decision.** Proposed wording: "Do you have written permission or agreement from the organizer or association for us to film the matches, publish them and earn money from them?" Options Yes, Not yet, Not sure (stored values `yes`, `no`, `unsure`). Hint: a WhatsApp message or an email counts as written; if it is not agreed yet choose "Not yet" or "Not sure" and we can help ask. The question is required and "Not sure" is a complete answer. The side-column text on `/book` says the same.
- **Consequences.** A booking can proceed with "Not yet" or "Not sure"; nothing here assumes permission was granted (D-019). The wording changes by editing `src/lib/forms/defs/coverage.ts`.
- **Status.** proposed - needs owner approval.
- **Sources.** `docs/m1/fix-forms-notes.md` C-18, section 3.8; `docs/m1/forms-notes.md` deviation 3 and open question 2; `docs/legal/LAWYER_BRIEFING.md` section 4B.

## D-055 Link, canonical and enquiry-link policy: trailing slash through one helper

- **Context.** Pages build to `x/index.html`. The first build canonicalised with a trailing slash but linked without one (559 slashless internal links, reviews B-15 and C-21). Cloudflare's default HTML handling (`auto-trailing-slash`, official page read 2026-10-21) serves `/about/` directly and redirects `/about` with a 307. Review B-11 found every product enquiry linked to `/book`, whose package list holds only the coverage packages.
- **Decision.**
  - **One URL form: internal pages end with a slash** (`/about/`). Every internal link, breadcrumb, canonical, `og:url`, JSON-LD url and sitemap-style reference is written through the one helper module `src/lib/urls.ts` (`path()`, `absoluteUrl()`, `isInternalPath()`, `ROUTES`, `PLAYERS_SECTION`). `/api/*`, `/go/*`, `/cdn-cgi/*` and files with an extension never get a slash. `withTrailingSlash` in `seo.ts` is an alias. Tests: `tests/site/urls.test.ts`, `tests/site/links.test.ts` (including a source scan for literal internal hrefs) and `tests/build/links.test.ts` (every internal href in `dist/client` resolves, ends with a slash and never needs a redirect; canonical and `og:url` equal the page's own URL; every JSON-LD url is in slash form).
  - **Enquiry links** come from `enquiryHref()` in `src/content/products.ts`: coverage packages `/book/?package=<key>`, sponsor packages `/partner/?package=<key>`, every other product (add-ons, player products, promotion) `/contact/?topic=<key>`; the key is URL-encoded.
  - **Forms read these links only through allow-lists.** `/contact?topic=<key>` pre-fills "I would like to know more about: <product name>" only when `<key>` matches a key in `src/content/products.ts` or `sponsor-packages.ts`, and the text comes from the list, never from the address bar; `?package=` preselects a package only if it is one of the offered options. Unknown keys, free text, markup, `__proto__`, case and spacing tricks give nothing.
- **Consequences.** No redirect per click. Supersedes the Shell worker's deviation 9 and request 1 (the earlier `/book?package=` for every product). `/tournaments/[slug]` must never generate the slug `submit` (the static route would clash).
- **Status.** adopted.
- **Sources.** `docs/m1/shell-notes.md` deviation 9, P-6; `docs/m1/fix-shell-notes.md` B-15, C-21, B-11, P-7; `docs/m1/fix-forms-notes.md` section 3.9; shared rules R-LINKS and R-TOPIC.

## D-056 Indexing is opt-in per build

- **Context.** Hard rule 9: nothing is indexable before G1. D-023 already asks for noindex on every non-canonical host.
- **Decision.** `env.allowIndexing` is true only when `PUBLIC_ALLOW_INDEXING` is exactly `true`. Otherwise `BaseLayout` adds `<meta name="robots" content="noindex">` (a page can only add noindex, never remove it; `/404` and `/500` are always noindex), `robots.txt` is `Disallow: /`, and every static page gets `X-Robots-Tag: noindex, nofollow` from the generated `_headers` (D-063). With the flag on, `robots.txt` allows all, keeps `/api/` and `/go/` out, lists a sitemap only when one is passed (none in M1), the global header rule disappears and the `*.workers.dev` noindex rule stays. The release check refuses the flag on a `workers.dev` canonical or with a Turnstile test site key, verifies every page is noindex when the flag is off and the home page is indexable when it is on, and that `robots.txt` agrees.
- **Consequences.** Set the variable only in the G1 deploy; the header is the second layer. A build with the flag on still needs the strict gate (D-065).
- **Status.** adopted.
- **Sources.** `docs/m1/shell-notes.md` P-1; `docs/m1/infra-notes.md` section 1 (check-release, headers).

## D-057 Hide-section marker policy and the owner-input rule

- **Context.** D-034 hides optional sections that wait for an owner input and lets required inputs show as placeholders until G1. Reviews found that a hidden section left no trace for the gate to list (B-8, C-3), and that the legal pages treated similar inputs inconsistently (C-14).
- **Decision.**
  - **Required owner input is a `<Todo what="...">`** (prints `TODO(owner): ...` and fails the strict gate). **Optional content is hidden by `<OwnerSection when=... name="...">`.** `TODO(owner)` is never hand-typed into a public page except through `<Todo>`.
  - **Every `OwnerSection` call site, and the wrapper components `SponsorStrip` and `FaqList`, passes a unique kebab-case name** (at most 40 characters). A hidden section leaves `<template data-owner-hidden="name"></template>`. "Not supplied" means a blank or whitespace-only string, an empty array, `null`, `undefined`, `false`, `0` or `NaN` (the logic is `src/components/site/owner-section.ts`). An invalid name throws at build time; a missing name leaves an unnamed marker that the gate lists as "(unnamed)" and the build test rejects. `scripts/check-placeholders.ts` lists the hidden names (`npm run check:placeholders`). A WhatsApp button hidden for want of `PUBLIC_WHATSAPP_NUMBER` leaves no marker (a build variable, not owner content).
  - **Legal pages hide at section, block and table-row level** (`showWhen`, `showWhenAny`, `rowShowWhen`) for optional facts: the travel policy, what a live stream needs at the venue, the target time for rights disputes, the dark-pattern self-audit date (markers `legal-travel-policy`, `legal-live-stream-venue-needs`, `legal-rights-dispute-target`, `legal-dark-pattern-self-audit-date`). Todos stay only where a page cannot honestly do without: legal name, address, phone, email, grievance officer (OT-19), the advance and refund rules (OT-21), delivery times and the time to report a problem (OT-20, OT-21), the court city and the lawyer review.
  - **Proof:** `tests/build/hidden-sections.test.ts` (reads `dist/client`: the expected marker is present for every missing input and absent for every supplied one), `tests/site/owner-section.test.ts`, and the manual real-render check `tests/build/verify-supplied.mjs`. CI runs the build tests after the build with `PS_REQUIRE_DIST=1` (a missing `dist/client` fails instead of skipping).
- **Consequences.** Adding a section means adding a name. `public/brand/og-default.svg` carries a `TODO(owner)` XML comment for the tagline (D-041 item 6c); the gate excuses a marker in that comment only (D-064), so a G1 build can still pass with the tagline unchosen unless the lead makes that entry fail in strict mode (review C-13, not done).
- **Status.** adopted.
- **Sources.** `docs/m1/fix-shell-notes.md` B-8, C-3, P-8, section 3; `docs/m1/fix-legal-notes.md` C-14, P-L2; `docs/m1/legal-notes.md` P-4; `docs/m1/shell-notes.md` section 7 (request 3).

## D-058 Package and price text: only what is supplied and only what exists

- **Context.** No price, fee, tax rate or time is invented (CLAUDE.md "Never fabricate"). Public package text copied from Appendix C promised banners on player and match pages (a feature from M2 that D-016 item 6 limits) and "Power Smash Open naming rights" (a Phase 3 event), which do not exist (review C-23).
- **Decision.**
  - **Prices:** `priceDisplay()` returns an amount only for a positive integer of paise ("Starting from" for `starting_from`; GST wording only if `gstInclusive` is not `null`); "On quote - message us on WhatsApp" only for a `quote` product with no amount AND `quoteWordingApproved` true; anything else renders `<Todo what="price for ...">`. Every price in `products.ts` and `sponsor-packages.ts` is `null` today.
  - **Draft inclusions** are shown with ONE page-level Todo (`needsInclusionApproval`) so the owner can read the suggestions on a phone and approve them; the strict build fails until `inclusionsApproved` is true.
  - **Deferred claims (R-ALLOWED-CLAIMS):** an inclusion that needs a feature that does not exist carries `availableFrom` and is never shown; pages read inclusions only through `publicInclusions()` (a test scans `src` for a direct `.inclusions` read). Marked today: "Banners on player and match pages" (`'M2'`, and subject to D-016) and "Power Smash Open naming rights" (`'Phase 3'`). The Court Partner summary no longer says "plus banners"; the Tournament promotion summary names the WhatsApp Channel only when `site.whatsappChannelUrl` is supplied. A marker is removed only when the feature exists and the owner agrees.
  - **Suggested lead products** (`suggestedLead`): Essential, Tournament promotion, Rally Partner, per D-024; the Home teaser shows these three until the owner chooses (OT-20). The featured academy (Appendix C.3) is not listed (it needs the academy directory, Phase 2, D-024).
  - **Payment wording belongs to the owner:** no page says when payment details are sent unless `site.paymentNote` is set; the line "We send payment details with your quote" was hidden because D-020 and Appendix D keep the quote and the payment link as separate messages. Copy about a Razorpay Payment Link must follow the verified facts: the link arrives by SMS or email (Razorpay has no WhatsApp integration for links), the customer types their contact details again, and the owner sends the link by hand (TP section C).
- **Consequences.** The final packages, their wording and D-024's re-led offer and "also available" grouping remain the owner's decisions (OT-20, OT-22) and are not applied; the inclusion-approval Todo gates all of it at G1.
- **Status.** adopted.
- **Sources.** `docs/m1/shell-notes.md` P-2, P-3, P-5, deviation 3; `docs/m1/fix-shell-notes.md` C-23, P-9, P-10; `docs/m1/third-party-integration-facts.md` section C; shared rule R-ALLOWED-CLAIMS.

## D-059 Owner-stated figures are dated, and go stale

- **Context.** D-016 item 5 allows no stored statistic (subscriber count included) to be kept more than 30 days and says long-term KPIs come from the owner's monthly entry labelled "as of". The Shell worker shows "about 88K subscribers and 1.9K videos as of October 2026" (owner-stated, rounded, confirmed on the public channel page on 2026-10-20, spec 1 and VF-C14) and argued the clock does not apply to owner-stated figures, but never recorded it (reviews C-17, C-8). The Partner page also needs room for the owner's dated YouTube Studio audience figures (OT-12, a G1 input).
- **Decision (as built; the principle needs the owner's yes).**
  - The 30-day clock applies to API data. Owner-stated figures are allowed with a visible "as of" and an ISO `asOfDate` (`site.channel`, `site.audience`); they switch to synced numbers in M2.
  - `site.audience` (monthly views, top locations, age groups, gender split, average view duration; all empty today) is shown only by `<AudienceFigures />`: an undated figure is never shown; no figure at all is one `<Todo>`; figures without a date are a `<Todo>` asking for the date and nothing is shown; dated figures show only the fields the owner filled, as "Figures from YouTube Studio, reported by Power Smash, as of {date}". Values are the owner's own text; nothing is computed.
  - `scripts/check-release.ts` reads each `asOfDate` as text: older than `FIGURES_MAX_AGE_DAYS` (90) is a warning in a normal build and an error in the strict build; an unreadable or future date is always an error. `channel.asOfDate` is 2026-10-20, so it turns stale on 2027-01-19 unless the owner restates the figures (OT-12).
  - The Shell worker proposed warning after about 35 days (a monthly restatement); the Infra worker built 90 as "the lead's call". The constant is one line.
- **Consequences.** If the owner does not agree, hide the counters after 30 days instead (a one-line change plus the same check).
- **Status.** proposed - needs owner approval.
- **Sources.** `docs/m1/fix-shell-notes.md` P-11, P-12, C-8, C-17; `docs/m1/shell-notes.md` P-4; `docs/m1/fix-infra-notes.md` C-17, PD-D.

## D-060 Site shell deviations from spec sections 6 and 7

- **Context.** The Site-shell worker and the conformance review (C-9) listed deviations that existed only in worker notes. Spec rule 3 asks for each to be recorded.
- **Decision.**
  1. `src/lib/dates.ts` is the one date module (D-030, CLAUDE.md); none existed, so the Shell worker created it; `daysBetween()` was added for the release check.
  2. The tournament record carries no organizer phone or email: only `contact.name` and a public https `registrationUrl`, shown only when `showContact` is `true` (D-029: contacts never reach static HTML; the click-to-reveal endpoint is M3).
  3. The header and footer are labelled by audience: "Organizers" (`/services`), "Sponsors" (`/partner`), "Players & parents" (`/services#players`), Tournaments, a "Book coverage" button (large screens and the mobile menu) and a WhatsApp button; spec 6.2's Matches, Players and Search entries are left out until those pages exist (M2).
  4. No search box on Home, `/404` or `/500` (spec 7.17) until the archive; no separate "Deliverables" section on `/services` (the package cards list the suggested inclusions) until the owner fixes the inclusions (OT-20); no Toast component (nothing in M1 needs one).
  5. `/support` shows the channel URL as copyable text; `waShareLink(text)` now exists in `src/lib/whatsapp.ts` but the page does not use it yet.
  6. The Home H1 "Tamil Nadu badminton, on camera." is interim, used only while `site.tagline` is `null`; it replaces Appendix B's "on record" line and is deliberately not tagline A; the owner's chosen tagline (OT-23) replaces it.
  7. `set:html` appears in exactly one file, `src/components/ui/JsonLd.astro`, fed only by `safeJsonLd()`; the D-029 lint ban must allow that one file.
  8. The six legal pages have no breadcrumbs and their titles carry no " | Power Smash" suffix (for example "Privacy Policy"); their H2s are sentence case and smaller than the brand's uppercase display H2, and their H1 uses the H2 size (scoped to `.ps-legal`; revert in one style block if the owner wants strict brand headings).
- **Consequences.** Each item is revisited when the dependency (M2 pages, OT-20, OT-23) arrives; items 5 and 8 are one-line fixes the lead may choose to make instead.
- **Status.** adopted.
- **Sources.** `docs/m1/shell-notes.md` section 2 (deviations 1 to 10); `docs/m1/legal-notes.md` deviation 1; review C-9; `docs/m1/fix-shell-notes.md` C-13.

## D-061 Legal pages are data: lawyer flag per page and feature switches

- **Context.** Tests must read every legal sentence and a draft legal page must never ship by accident. The first drafts also described features that do not exist at G1 (a one-time code, the YouTube player and API Services, player pages, sponsor banners, event documents, payment records, an erasure log) and practices the owner has not confirmed (review C-11): a legal page that describes something that is not live is a false statement to the public and, for YouTube, a mismatch with the API terms.
- **Decision.**
  - **Wording lives in `src/content/legal/*.ts`** (one file per page plus `model.ts`, `view.ts`, `routes.ts`, `facts.ts`, `meta.ts`, `status.ts`) and is rendered by one component, `LegalDocument.astro`. Wording edits happen in `.ts` files; a lawyer's mark-up maps one-to-one to a file; tests guard numbers, links and claims.
  - **`status.ts` holds `reviewedByLawyer` and `reviewedOn` per page.** While false, the draft notice is `<Todo what="lawyer review of this page (OT-15)">`, which fails the strict gate. A test refuses `true` without a valid date. Only the lead flips it, after the lawyer has seen the final wording; `lastUpdated` in `meta.ts` moves with any wording change.
  - **Feature switches:** wording for later features or unconfirmed practices is written but held in `futureWording` blocks (`privacyFuture`, `termsFuture`, `disclosuresFuture`, `contentRemovalFuture`) and rendered only when the matching `features.<name>` switch in `status.ts` is true (17 switches, all false except `cloudflareWebAnalytics`, which follows the build token). The lead flips a switch with the feature or with the owner's recorded yes. Tests prove the off state, each on state and that code and switch agree (`tests/legal/features.test.ts`, `reality.test.ts`). The re-read list is `docs/legal/G1_REREAD_CHECKLIST.md`.
  - **Retention rows are stated as policy** (leads anonymised 24 months after closing, request records redacted 12 months after resolution, taps and form events 90 days then daily totals, and the rest of D-028) although no retention job exists. **The M4 retention job must be running before the first record reaches the stated age** (about 90 days after G1 for events).
  - **Spec 15.4 "event documents deleted 30 days after the event" is held back** behind `eventDocuments`: read to cover a permission letter it would delete our proof of rights (D-019). The lawyer is asked (briefing 4F item 4).
  - Internal links and the removal-form path use `path()` (D-055); `legalFacts.removalFormPath` is `null` until the M2d form exists, so the Content Removal page offers WhatsApp, email and an urgent-order phone line, each hidden when missing.
- **Consequences.** When a feature ships, three things change in one commit: the code, the switch and the "last updated" date; the lawyer re-reads the added wording. The G1 gate gains the line "re-read the six legal pages against `docs/legal/G1_REREAD_CHECKLIST.md`; every switch matches what is live". Practices the owner has not said yes to (a booking confirmed by a WhatsApp message, a receipt for every payment, a complaint copy sent, "hide first" for a minor, the pricing and no-dark-pattern statements) stay in the text because they follow the spec or adopted decisions, and are listed for the owner to confirm in chat before G1.
- **Status.** adopted (drafts only: the lawyer review gate, OT-15, applies to all wording).
- **Sources.** `docs/m1/legal-notes.md` P-1, P-3, deviations 2 and 4; `docs/m1/fix-legal-notes.md` P-L1, C-11, sections 4 and 5; `docs/legal/G1_REREAD_CHECKLIST.md`; `docs/legal/LAWYER_BRIEFING.md` section 3.

## D-062 Legal wording rules: targets not guarantees, recorded practice only, no compliance claims

- **Context.** The India-law timelines come from third-party summaries (the Gazette texts for the DPDP Rules, the IT Rules 2026 and the E-Commerce Amendment Rules 2026 were not read); whether Power Smash is an intermediary is a lawyer question; the Disclosures draft first presented our paraphrase of the ASCI and Department of Consumer Affairs points as the owner's own practice (review C-11).
- **Decision.**
  - **Response targets** in the Content Removal Policy (D-014: acknowledge in 24 hours, decide in 7 days, court order or reasoned government notice 3 hours, minors 48 hours) are stated as operating targets: "These are our targets. They are not a guarantee, and a legal order can set a different time." The lawyer may tighten or relax them without a code change.
  - **Disclosures** states only spec 15.5 (a paid or other material connection is disclosed in the video or live stream itself, out loud and on screen, with YouTube's paid-promotion setting) and links the ASCI guidelines; the label-length figures and the gifted-gear claim are not restated; the health and supplement claims rule is held back until the owner confirms it as his own practice.
  - **Security-log retention** says "kept by our hosting and database providers for the period their service sets" (the free plans keep logs for much less than 180 days); whether a CERT-In style 180-day log is needed is a lawyer question and D-028's 180 days versus 12 months stays open (briefing 4F item 4).
  - **Processor regions:** Supabase and Resend regions appear only when `facts.supabaseRegion` and `facts.resendRegion` are set (after OT-27 and OT-40); otherwise "Chosen when we set up the account"; for Cloudflare, Telegram, Razorpay, Google and GitHub the provider chooses.
  - **No page claims compliance, certification or approval.** Timelines are our operating targets, never "the law requires X". The Telegram sentence follows D-045. The dark-pattern self-audit section is hidden until a date is supplied (D-057); whether a certificate is needed is a lawyer or CA question.
- **Consequences.** The lawyer reviews all wording (OT-15); D-014 is refined, not changed.
- **Status.** adopted (drafts only: the lawyer review gate, OT-15, applies to all wording).
- **Sources.** `docs/m1/legal-notes.md` P-2, deviation 3, section 7; `docs/m1/fix-legal-notes.md` P-L4, P-L5, C-11; `docs/legal/LAWYER_BRIEFING.md` sections 4E, 4F, 4H, 6.

## D-063 Security headers and CSP: one header policy with build-time hashes

- **Context.** D-029 wants a CSP with script hashes. Prerendered pages are static assets, so Astro middleware does not run for them and per-request nonces are impossible; `_headers` allows 100 rules and 2,000 characters per line and is not applied to Worker responses; the Cloudflare adapter 14.3.4 writes no CSP; Astro's own `security.csp` emits a `<meta>` tag only (no `frame-ancestors`).
- **Decision.**
  - **One CSP header** built by `src/lib/infra/headers.ts` (pure): `default-src 'self'`; `script-src 'self'` plus the SHA-256 of every unique inline script block, `https://challenges.cloudflare.com` and (only with an analytics token) `https://static.cloudflareinsights.com/beacon.min.js`; `style-src 'self'` plus hashes; `style-src-attr 'unsafe-inline'` (a `style` attribute cannot run code); `script-src-attr 'none'` (no inline event handlers); `connect-src 'self'` plus `https://cloudflareinsights.com` (with a token) and the Supabase origin (only when set); `frame-src` the YouTube privacy domain and Turnstile; no `unsafe-eval`, no `unsafe-inline` for scripts or style blocks. Worker responses get a hash-less policy. Fixed headers: `Referrer-Policy: strict-origin-when-cross-origin` (never `no-referrer`: the analytics beacon needs a Referer or Origin), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a restrictive Permissions-Policy, and HSTS only when `PUBLIC_HSTS_MAX_AGE` is set (set it after the real domain is live, start short; no `includeSubDomains` or `preload`).
  - **Static pages:** `public/_headers` is generated (a test fails if it drifts from the generator) and the committed file is the fail-safe version with no inline code allowed. After every build `scripts/finalize-headers.ts` rewrites `dist/client/_headers` (the adapter's immutable `/_astro/*` rule first, then ours): hashes added, `X-Robots-Tag: noindex, nofollow` on every page unless indexing is on (D-056); it fails the build on an inline event handler or a line over 2,000 characters. No `Cache-Control` goes in a `/*` rule (it would stop the adapter adding the immutable block).
  - **Worker responses** (`/api/*`, `/go/*`, error pages): `src/middleware.ts` applies the headers and never overwrites a header a route set.
  - **Finalisation is a step inside `npm run build`** (`scripts/build.mjs`): `.npmrc` `ignore-scripts=true` makes npm skip pre- and post-hooks, so a `postbuild` entry never runs (observed). A direct `astro build` leaves `_headers` unfinalised; the strict release check catches it.
- **Consequences.** About 30 distinct inline blocks fit in the line limit; above that the build fails (then switch to Astro's `security.csp` meta policy plus a smaller header). Tightening `style-src-attr` needs `build.inlineStylesheets: 'never'` in `astro.config.mjs` (lead's file, optional) and no `style=` attributes in components. The policy has not yet been trialled with `Content-Security-Policy-Report-Only` on a live host; do that at the first preview deploy.
- **Status.** adopted.
- **Sources.** `docs/m1/infra-notes.md` PD-1, PD-2, deviations 1 to 3, R7; `docs/m1/research-notes.md` proposal 4 and item 8; TP-A1.3, TP-A2.4, TP-A3.
- **Amended by D-097 (2026-10-22).** the generated Cloudflare `_headers` file is replaced by Vercel header configuration (`docs/m3/port-B-notes.md`); the policy and the build-time hashes are unchanged.

## D-064 The privacy scan and the placeholder gate read decoded text

- **Context.** D-029 says the privacy scan reads "decoded output". The first scan matched raw text only: ten of the reviewer's disguises (HTML entities, `98765.43210`, markup inside a number, Tamil digits, percent-encoding and others) all missed (review S-2, major). The placeholder gate matched the literal `TODO(owner)` only (B-17).
- **Decision.**
  - **Severities:** `critical` (secret shapes, and the values of private variables found in the environment) fails EVERY build (D-027); everything else (phone numbers, emails, private field and variable names, localhost URLs) is a summary in a normal build and fails the strict build (a normal build legitimately has `http://localhost:4321` canonicals).
  - **Every file in `dist/client` is read raw, decoded and, for HTML and SVG, tag-stripped** (entities, percent-encoding, JS and JSON escapes, other-script digits, zero-width and bidi characters, full-width forms, markup inside a number; base64 blobs of 24 or more characters are decoded for secrets); for each rule and line the reading with the most hits wins. Phone numbers are matched in any grouping with `.`, `-`, space and brackets, with `+91`, `91` or `0` prefixes and as landlines; `[at]` and `[dot]` emails; bare 10-digit literals in scripts and SVG are reported. Secret shapes: Supabase, JWT, Telegram, Resend, GitHub, Google API key, `age` private key, PEM, database URL with a password, Turnstile secret.
  - **The allowlist is exactly the official contacts** (`PUBLIC_WHATSAPP_NUMBER` and the string literals `phone`, `publicEmail`, `grievanceEmail` in `src/content/site.ts`, read as text; `null` allows nothing) plus an exact file-and-number `CODE_NUMBER_ALLOWLIST` that ships EMPTY. There is no example-number or example-domain exception.
  - **Placeholder gate:** the marker is `TODO\s*\(\s*owner\s*\)`, case-insensitive, read raw, decoded and decoded with markup removed (escapes, entities, percent-encoding, full-width letters and brackets, zero-width characters, markup inside the marker); a line counts as many times as the most revealing reading finds it. The one allowlist entry is a marker inside an XML comment of `brand/og-default.svg` (a marker in its visible text, or a comment elsewhere, still fails); PDF and font files are skipped.
  - CI runs the scans non-strict after the build (a secret-shaped value still fails); `build:strict` runs them strict (D-065).
- **Consequences.** A template that writes a contact detail in any usual disguise fails the strict build; an unusual false positive needs a one-line allowlist entry with a reason. These are heuristics, so a miss proves nothing: words ("owner at gmail dot com"), named entities outside a table of about 70, and a number split by arbitrary text are not matched.
- **Status.** adopted.
- **Sources.** `docs/m1/infra-notes.md` PD-4, deviation 5, R3; `docs/m1/fix-infra-notes.md` S-2, B-17, PD-C.

## D-065 Strict gate and the deploy path

- **Context.** D-034 says the placeholder gate fails closed. The first infra design (PD-3) ran it strict only when `PS_STRICT` was `1` or indexing was on, so a deploy with the variable unset would have published red `TODO(owner)` badges: a placeholder on a public page is on the ask-first list (CLAUDE.md, BUILD_PLAN section e) (review C-5, major). A deploy could also start from any branch (S-10).
- **Decision.**
  - **Production builds are strict only.** `.github/workflows/deploy.yml` has one build step, `npm run build:strict` (`PS_STRICT=1`, also set by `scripts/build-strict.mjs` for every child step), and its job runs only when `vars.DEPLOY_ENABLED == 'true'` and `github.ref == 'refs/heads/main'`. There is no non-strict deploy path and no `vars.PS_STRICT`. This supersedes the first infra note's PD-3 "two deploy modes".
  - **`build:strict` runs seven steps:** the release check on variables only (the six required public variables, `PUBLIC_SITE_URL` an https origin that is not localhost, `PUBLIC_ALLOW_INDEXING` exactly `true` or `false`, the WhatsApp number through the same normaliser the buttons use with plain-English reasons, no secret-looking `PUBLIC_` name or value, dated figures), `astro build`, header finalisation, the placeholder gate, the privacy scan, the release check on the output (canonicals on the site origin, noindex on every page unless indexing is on, `robots.txt` agreement, file budget warn at 10,000 and fail above 14,000 per D-009, `_headers` and `_redirects` limits, stale figures per D-059) and the JavaScript budget (D-066). The four gates (placeholders, privacy scan, release check on the output, JavaScript budget) all run even when an earlier one failed, so one run shows every problem.
  - **`npm run build` is the developer and CI build:** it prints a non-strict notice as its first and last line; `ci.yml` runs the gates non-strict after the build (secret shapes and the JavaScript budget still fail).
  - **Today** the strict build fails only on the placeholder gate, with 127 `TODO(owner)` markers in 18 files (130 before the fix wave), every one a legitimate owner or lawyer input.
- **Consequences.** Nothing deploys until every `TODO(owner)` input is supplied or its section is hidden. The pre-G1 phone review on a `*.workers.dev` host that shows the badges can no longer be served by this workflow.
- **Proposed (needs owner approval):** add a separate, explicitly approved, non-strict preview workflow: dispatched by hand, `*.workers.dev` host only, never the custom domain or the `main` deploy path, always noindex, deliberately showing the placeholders so the owner can review the site on a phone before G1 (D-023 already expects the site to be shown on workers.dev before the domain is ready). Until approved, no such preview is deployed.
- **Status.** adopted (strict-only deploy); proposed - needs owner approval (the separate non-strict noindex preview workflow only).
- **Sources.** `docs/m1/fix-infra-notes.md` C-5, S-10, PD-A; `docs/m1/infra-notes.md` PD-3 (superseded), section 1; review C-5.
- **Amended by D-097 (2026-10-22).** the strict gate still guards deploys; `wrangler deploy` becomes the Vercel deploy step, and the proposed preview workflow publishes to a Vercel preview URL (Deployment Protection on), not `workers.dev`.

## D-066 First-party JavaScript budget: 80 KB gzip, measured "on view", strict

- **Context.** Spec 12.5 and D-010 set 80 KB of first-party JavaScript per public page but say nothing about how to measure it. The first measurement (78.3 to 79.2 KB) left out the 0.9 KB site-wide scripts; measured strictly the four form pages were 80.3 KiB, over (review C-1, major). React DOM is about 65.7 KB of every form page.
- **Decision.**
  - **Definition:** 80 KB is read as 80 KiB = 81,920 bytes of gzip (level 9) per public page "on view": every module script, every island entry (`component-url`, `renderer-url`, `before-hydration-url`), the static-import closure of those (each file once), plus every inline executable script (Astro's island and `client:visible` scripts, 2,181 B). JSON-LD and other data blocks are excluded; other-origin scripts (Turnstile, the beacon) are listed, not counted; files reached only through `import()` (fetched after the first touch or on Send) are reported as "lazy" and not counted. `scripts/check-js-budget.ts` (`npm run check:js-budget`) enforces it, is wired into `ci.yml` (fails the run) and is step 7 of `build:strict` (D-065), and prints the heaviest pages and, when one is over, its biggest files.
  - **Measured (2026-10-21, locked build after the Forms trim):** each of the four form pages 77,494 to 77,495 B (75.7 KiB), headroom about 4.4 KB; every other page 717 B; lazy chunks about 15.4 KB in total, so a visitor who fills in and sends a form loads about 92.9 KB. Before the trim: `/book` 82,269 B, `/tournaments/submit` 82,210, `/partner` 81,747, `/contact` 81,295 (two pages over by 349 and 290 B); the checker reproduced the reviewer's figure exactly. React DOM and its Astro glue, `react`, and Astro's two inline scripts are about 71 KB of the 77.5 KB, so with React the forms cannot go below about 76.5 KB. A Vite config switch to remove the preload helper (852 B plus about 280 B) was tried and changed nothing.
  - The first-pass figures in `docs/m1/forms-notes.md` section 2 are superseded.
- **Consequences.** A stricter reading ("everything the page can ever load") would put the form pages about 11 KB over; the lazy figure is printed so the lead can see it.
- **Proposed (needs owner approval; a lead-only dependency change):** alias React to Preact through `@astrojs/preact` and `preact` (about 4 KB gzip against React DOM's 64 to 66 KB; not installed), or write the forms in plain TypeScript. Recommendation: do not switch now (the budget is met on view with about 4.4 KB of headroom); switch to Preact if more islands are added to the same pages, if the headroom is used up, or if the owner wants the "ever loaded" reading.
- **Status.** adopted (the definition, the check and the figures); proposed - needs owner approval (the Preact option only).
- **Sources.** `docs/m1/fix-infra-notes.md` C-1, PD-E; `docs/m1/fix-forms-notes.md` sections 2, 5 (P-F2), 8 (R-1, R-3); `docs/m1/forms-notes.md` P3; `docs/m1/infra-notes.md` deviation 7; review C-1.

## D-067 Health endpoint and the uptime monitor

- **Context.** D-039 asks for an external free-tier monitor on the home page and on `GET /api/health`, with alerts to Telegram and email, and left the tool open. The Research worker re-checked the candidates on 2026-10-21 from each company's own pages (`docs/UPTIME_MONITOR_OPTIONS.md`, TP-B1 to TP-B4). After the fix wave the health body also reports readiness.
- **Decision.**
  - **Health response (adopted).** `GET` and `HEAD /api/health` make no outbound call and no database access, not even a read. HTTP 200 always (the Worker is up even when the form is not). Body `{ok, service, lead, ready, reason?, testMode?}`: `lead` is `ready` or `unconfigured`; when `ready` is false, `reason` is one of `missing_secrets`, `supabase_url`, `turnstile_test_key`; `testMode:true` appears only while test Turnstile keys are deliberately allowed (D-047). `no-store`, noindex. **The monitor keyword is the exact text `"lead":"ready"`** (with the quotes; `"ready":true` also works). The bare word `ready` is also present in `"ready":false`, so a plain `ready` keyword would stay green during a failure. `docs/UPTIME_RUNBOOK_DRAFT.md` already uses `"lead":"ready"`. The home-page monitor needs one word that must appear on the page (chosen later).
  - **Candidates (facts as read 2026-10-21):** *Cloudflare Health Checks* are not available on the Free plan (0 checks): dropped as a free candidate. *UptimeRobot Free:* 50 monitors, 5-minute checks, email and phone-app alerts, **no Telegram** (it needs a paid plan); its Terms allow "any use, including commercial and business use" while its pricing page calls Free "for hobby and non-profit projects", so OT-44 must not imply business use is banned. *Better Stack Free:* 10 monitors shared with heartbeats, 3-minute checks, Slack and email, no native Telegram, "free for personal projects", terms silent. *HetrixTools Free:* 15 monitors, 1-minute checks from 4 of 12 locations, Telegram and email on Free, keyword check, 15-day activity log; conditions: log in at least once every 90 days, terms silent on business use, card requirement not stated; Telegram goes through HetrixTools' own bot (`hetrixtools_bot`), so the token of the owner's alert bot is never shared.
  - **Recommended: HetrixTools Free** (the only option with Telegram and email on a free plan, as D-039 requires); fallback UptimeRobot Free with email and phone-app push (fails the Telegram-and-email rule); Better Stack third; the Worker cron or scheduled workflow stays the weakest stop-gap because it shares fate with the platform it watches.
  - **Request cost:** only `/api/health` counts against the 100,000 requests a day (the home page is a static file). One check a minute from one place is 1,440 a day; HetrixTools may check from up to 4 places, worst case 5,760 a day (about 5.8%). Choose a 5-minute interval if offered.
  - **Drill before G1:** make the health URL fail once on purpose (the keyword route needs no code change) and confirm that both the Telegram message and the email arrive.
- **Consequences.** One owner sign-up (OT-44) blocks M1 go-live; a small, constant number of extra requests. Until the owner chooses, D-039 stays proposed. The health endpoint's `ready` field depends on D-043 and D-047.
- **Status.** adopted (the health response and the keyword); proposed - needs owner approval (the choice of monitor tool only).
- **Sources.** `docs/m1/leadbackend-notes.md` section 2; `docs/m1/fix-backend-notes.md` section 0, P-F5; `docs/m1/research-notes.md` items 5 to 7 and proposal 1; `docs/UPTIME_MONITOR_OPTIONS.md`; TP-B1 to TP-B4 in `docs/m1/third-party-integration-facts.md`; `docs/UPTIME_RUNBOOK_DRAFT.md`.
- **Amended by D-097 (2026-10-22).** "the Worker is up" means the Vercel function is up; the keyword `"lead":"ready"` is unchanged.

## D-068 Email path: Cloudflare can now send mail from a Worker

- **Context.** D-022 and VF-A22 say Cloudflare Email Routing is receive-only. The Research worker found that Cloudflare Email Service (docs updated 2026-10-15) has outbound "Email Sending" (Beta) through a Workers `send_email` binding, a REST API or SMTP. On Workers Free it cannot send to arbitrary visitors, but "sending to verified destination addresses in your account is free on all plans", is not counted against the quotas, and can only come from the account's routing domains (TP-A6b). Whether a binding without a destination restriction accepts any verified address on Free, and its deliverability while in Beta, are `unknown`. Resend needs a verified sending domain (D-022, OT-07, OT-40) and its Free plan is 3,000 emails a month and 100 a day.
- **Decision.** Proposed: once the domain is on Cloudflare with Email Routing and the owner's address is verified there, send the **owner alert email** through `send_email` (free, no quota use) and keep Resend only for visitor-facing mail (the acknowledgement and, later, the alerts list). The notify code keeps the owner alert behind one function (`notifyNewLead`), so only `src/lib/notify/alerts.ts` changes. Until then the built path stays: Resend behind the Worker variable `EMAIL_ENABLED` (exactly `true`; off until the domain is verified); before the domain exists, Resend's test sender `onboarding@resend.dev` can send only to the Resend account's own address, enough for a first alert test. The owner email carries the same content as the Telegram alert and follows the same phone-link switch (D-045). Nothing is adopted and `wrangler.jsonc` has no `send_email` binding.
- **Consequences.** D-022's sentence "Cloudflare Email Routing is receive-only" is out of date for sending (Routing itself is still inbound) and VF-A22 needs a note (lead). Verify the binding's Free behaviour once the domain exists, before relying on it.
- **Status.** proposed - needs owner approval.
- **Sources.** `docs/m1/research-notes.md` item 2, proposal 2; `docs/m1/leadbackend-notes.md` P4 and open question 3; `docs/m1/infra-notes.md` "Email plan"; TP-A6a and TP-A6b.
- **Amended by D-097 (2026-10-22).** `send_email` from a Worker is no longer reachable from the site (no Worker). Resend as built is the path; Email Routing (inbound) is unchanged.

## D-069 `/go/[slug]` redirect rules and the click-log brake

- **Context.** D-031 and D-029 want counted outbound links without storing personal data. The brief left several details open and reviews found a dot-segment bypass of the internal-link guard (B-7), a non-uuid id written to a uuid column (B-16) and an unthrottled click log (S-15).
- **Decision.**
  - **`/go/[slug]`** is an on-demand route (`src/pages/go/[slug].ts` thin, logic in `src/lib/infra/go.ts` and `go-handler.ts`); the typed link map and the allowed host list live in `src/content/go-links.ts` and are both EMPTY. It answers 302 with UTM, and 404 (not a redirect to `/partner`) for unknown, malformed or expired slugs and for unsafe targets. UTM never overrides a parameter the target already has; `partner` links use `utm_medium=sponsor`; internal links carry no UTM; a date-only expiry lasts through the end of that day in India. Bots, prefetch and HEAD requests are redirected but not counted. The click row has no raw IP and no raw user agent (`ua_hash`), is written with `waitUntil`, and stores `target_id` only when it is a uuid (otherwise it is dropped with one warning per link).
  - **Internal target guard:** the normalised path is re-checked after dot-segment removal: a result starting `//` or `/\` is rejected and the origin is re-verified (`/..//evil.example`).
  - **Brake (per isolate, in memory, best effort, not a security boundary):** the same slug and user agent within 5 seconds is written once (a refused duplicate does not extend the window); at most 120 rows per slug per 60 seconds whatever the user agents; at most 2,000 remembered pairs, user agent cut to 256 characters and never stored. A limited request still redirects; it just writes no row.
- **Consequences.** Counts are slightly conservative under heavy bursts and abuse is bounded, not impossible. **Owner task before any sponsor link exists:** a Cloudflare rate-limiting rule on `/go/*` (dashboard). Sponsor links currently go straight to the sponsor (`SponsorStrip`); when that changes to `/go/<slug>` the lead switches `features.sponsorLinkTracking` (D-061; a test fails if `go-links.ts` gets a sponsored or partner link while the switch is off). The `outbound_clicks` table exists with `service_role` insert only.
- **Status.** adopted.
- **Sources.** `docs/m1/infra-notes.md` section 1, deviation 6, R4; `docs/m1/fix-infra-notes.md` S-15, B-7, B-16, PD-B; `docs/m1/leadbackend-notes.md` section 9.
- **Amended by D-097 (2026-10-22).** the proposed Cloudflare rate-limiting rule on `/go/*` becomes an optional Vercel WAF rule; the in-code click-log brake is unchanged.

## D-070 Analytics: first-party events and the Cloudflare beacon

- **Context.** D-028 asks for schema-validated analytics events and says Cloudflare Web Analytics needs no banner; D-029 sets the session-hash rule.
- **Decision.**
  - **First-party events, `POST /api/event`:** six allow-listed names (`whatsapp_click`, `share_click`, `form_start`, `form_submit`, `form_error`, `outbound_click`); the forms send three (`form_start`, `form_submit`, `whatsapp_click`). Per-event allow-listed props with slug-like values only (a phone, email, name or run of 6 or more digits cannot ride along), bare paths only (D-048), an `is_bot` flag, a per-connection limit (D-044), a session hash from a random daily salt kept 48 hours in `daily_salts` (D-029), 204 on success, `text/plain` accepted for `sendBeacon`. Every WhatsApp button carries `data-wa-click` and `data-wa-source`, and a small site-wide script sends `whatsapp_click`.
  - **Cloudflare Web Analytics beacon** (`src/components/site/Analytics.astro`) renders only when `PUBLIC_CF_ANALYTICS_TOKEN` is set (16 to 64 letters or digits), as `<script type="module" defer ... data-cf-beacon>` (the vendor's snippet is `type="module"`; the tag also has `defer`); the CSP allows exactly the beacon file (D-063); `Referrer-Policy` is never `no-referrer`. Cloudflare states that the beacon stores nothing in the browser and discards the client IP; the pages say so only as Cloudflare's statement, and `features.cloudflareWebAnalytics` (D-061) follows the token.
- **Consequences.** The token is a public identifier created by the owner in the Cloudflare dashboard (an account action: ask first). `unknown` until tried: whether a `*.workers.dev` hostname can be registered as a Web Analytics site (it may only work on the final domain) and whether the manual snippet excludes EU visitors.
- **Status.** adopted.
- **Sources.** `docs/m1/leadbackend-notes.md` section 2; `docs/m1/infra-notes.md` section 1 (Analytics), deviation 1, section 7; `docs/m1/forms-notes.md` section 7; TP-A3.
- **Amended by D-097 (2026-10-22).** the Cloudflare Web Analytics beacon works on any host once the site is registered in Cloudflare (needs the real domain; behaviour on `vercel.app` is unverified). Vercel Web Analytics is an alternative that would need a CSP and privacy-text change; not adopted.

## D-071 Owner helper scripts: secrets loader, Telegram chat-id helper, age key helper

- **Context.** D-027 says the owner enters every secret value and Claude never sees one; it promised a loader and checklists. Review S-8 (a tracked-file refusal bypass through a junction) and S-9 (the chat-id helper let the owner pick a stranger's chat) hardened them.
- **Decision.**
  - **`scripts/load-secrets.mjs`** (`npm run secrets:load`): an allow-list manifest mirrors the key matrix in `docs/SECRETS.md`; the whole run is refused for an unknown name, a wrong value shape (a secret key in a public variable, a private `age` key in `AGE_PUBLIC_KEY`, a Cloudflare Turnstile TEST secret as the real secret), a switch name (`DEPLOY_ENABLED`, `BACKUP_ENABLED`, `PS_STRICT`, `BACKUP_TELEGRAM_ALERTS` are set by hand), or a file that git tracks or does not ignore. It sends only through `gh secret set`, `gh variable set` and `wrangler secret put` with the value on standard input, prints names only and redacts the vendors' output. Tracked and ignored status come from `git ls-files --error-unmatch` and `git check-ignore -q` run in the file's own folder with the bare file name, on the given and the real path; if git cannot answer, the run is refused (fail closed).
  - **`scripts/telegram-chat-id.mjs`** (`npm run telegram:chat-id`): prints, per chat, the id, the chat type, the first name and the username (made printable, 40 characters at most); warns loudly when more than one private chat has written to the bot and tells the owner to use only the chat whose name and username are theirs; never prints message text or the token.
  - **`scripts/make-age-keys.mjs`** (`npm run age:keys`): refuses a key location inside the project (real-path comparison) and never downloads anything. Downloading `age` needs the owner's approval first (OT-31: `age-v1.3.2-windows-amd64.zip`, 20,250,704 bytes, from the age project's release page).
- **Consequences.** Not done: an optional `--delete-after` for the loader and a code-word handshake for the Telegram helper. The first real run of all three is the owner's; they are tested only with fake input and fake command runners.
- **Status.** adopted.
- **Sources.** `docs/m1/infra-notes.md` PD-6, section 1; `docs/m1/fix-infra-notes.md` S-8, S-9, PD-F.

## D-072 Backup workflow details

- **Context.** D-011 fixes the backup design in outline. The M1 workflow made some details concrete and a review (S-13) found the database password on a command line.
- **Decision.** `.github/workflows/backup.yml` runs weekly and only when the repository variable `BACKUP_ENABLED` is `true`. `pg_dump --format=custom --no-owner` is piped straight into `age -r <public key>`, so no plaintext file ever exists; the runner is pinned to `ubuntu-24.04`, `postgresql-client-17` comes from the official PostgreSQL apt repository and `age` from the Ubuntu archive; the artifact action is pinned to a commit SHA and the artifact is kept 60 days (inside D-011's 56 to 60). `SUPABASE_DB_URL` is split with Node's URL parser into `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` (a percent-encoded password is decoded), both password forms are masked with `::add-mask::`, the URL is unset and no `--dbname` is used, so no password appears on any command line; a URL without host, user and password stops the step. An optional Telegram failure alert (plain text, the run link only) is switched by `BACKUP_TELEGRAM_ALERTS`.
- **Consequences.** Switch it on only after OT-27, OT-31 and OT-43. D-011's "alert when the newest backup is older than 9 days" is left to the M2 dead-man-switch work. The `age` public key is still read from the repository variable `AGE_PUBLIC_KEY`; committing it as `backup/age-recipient.pub` (so a change needs a reviewed commit) is deferred until the key exists, with a sparse checkout of that one file as the proposed route. The off-GitHub copy's retention is undecided, so the Privacy page's "about two months" covers only the 60-day artifact (D-061). Nothing has run on GitHub; the step script is tested under a POSIX shell with fake `pg_dump` and `age` programs.
- **Status.** adopted.
- **Sources.** `docs/m1/infra-notes.md` PD-5, section 7 (questions 1 and 2); `docs/m1/fix-infra-notes.md` S-13; `docs/m1/legal-notes.md` section 7 item 4.

## D-073 Repository secret hygiene

- **Context.** D-002 and D-027 rely on gitleaks in CI and a careful `.gitignore` because GitHub's own secret scanning is not available on a private Free repository. Reviews found gaps (S-11, S-12) and scratch files in `tests/` (C-15).
- **Decision.**
  - **`.gitignore`** adds `supabase/.temp/`, `.secrets.local*`, `.secrets*`, `*.secrets`, `tests/zz_*` and `tests/**/zz_*`; a test checks 23 paths with `git check-ignore` (15 ignored, 8 not, including `.env.example`, `docs/SECRETS.md` and the migrations).
  - **`.gitleaks.toml`** has four more rules (a database URL with a password, a bare Telegram token, a Turnstile secret key, a Resend key) that mirror `scripts/lib/privacy-rules.ts`, so the repository scan and the `dist/` scan agree; placeholder allowlists are exact and the two older allowlists are unchanged and tested as exact. gitleaks itself is not installed on this PC, so CI is the first real run of the new rules.
  - **No secret-shaped literal is committed in a test:** fake keys are assembled at run time (for example `['sb', 'secret', ...].join('_')`).
  - **Scratch files:** `tmp/` is git-ignored but `astro check` reads everything under the project root, so scratch files and built bundles must not sit inside it; reviewer scratch tests `tests/zz_*` still run under Vitest until deleted before the first commit.
- **Consequences.** Requested of the lead and not confirmed built: `"exclude": ["tmp"]` in `tsconfig.json` (223 type errors came only from other workers' scratch files). Downloading the gitleaks binary for a local hook still needs the owner's approval (D-002).
- **Status.** adopted.
- **Sources.** `docs/m1/fix-infra-notes.md` S-11, S-12, C-15, R2, R6; `docs/m1/fix-backend-notes.md` section 10 and section 8.

## D-074 Local development environment, Worker runtime variables and the heavy-job lock

- **Context.** The dev PC is a Windows 10 machine with 2 cores and about 8 GB of RAM (D-003, D-040) and several workers edit and test in parallel; D-004 says dev and previews use fictional data only; the endpoints run in workerd while prerendered pages run in Node (D-001).
- **Decision.**
  - **Local `.env` (git-ignored)** holds fake or published-test values only: `PUBLIC_SITE_URL=http://localhost:4321`, Cloudflare's published always-pass Turnstile TEST site key and a clearly fake WhatsApp number so the buttons render in local previews. The real number and the owner's personal Gmail are never used in dev (D-004). `.env.example` has names only, the published test site key and no seeded test secret.
  - **Worker secrets for local runs** live in `.dev.vars` (git-ignored). Cloudflare: `.dev.vars` and `.env` are mutually exclusive for the Worker `env` object (if `.dev.vars` exists, `.env` values are not in `env`), but Vite still reads `.env` for `import.meta.env.PUBLIC_*`, so both files may coexist. Using a Turnstile test secret needs `TURNSTILE_ALLOW_TEST_KEYS=true` (D-047); a loopback Supabase URL needs `SUPABASE_ALLOW_LOCAL_URL=true` (D-049).
  - **Runtime access:** endpoints read variables through `import('cloudflare:workers')` with a fallback to `process.env` (`src/lib/runtime-env.ts`); `Astro.locals.runtime.env` no longer exists in the adapter; prerendered pages never import `cloudflare:workers`. Endpoint files are thin (`prerender = false`) wrappers around pure handlers that take an env-shaped object, an injected `fetch` and an injected clock, so Vitest needs no `cloudflare:workers` alias; clients are built per request, never at module scope from a secret; `src/lib/cloudflare-workers.d.ts` is a small ambient type (delete it if `wrangler types` output is adopted).
  - **New names (names only, appended to `.env.example`):** Worker variables `EMAIL_ENABLED`, `TURNSTILE_EXPECTED_HOSTNAMES`, `TURNSTILE_EXPECTED_ACTION`, `SUPABASE_URL`, `TURNSTILE_ALLOW_TEST_KEYS`, `TELEGRAM_ALERT_PHONE_LINK`, `SUPABASE_ALLOW_LOCAL_URL`, `LEAD_GLOBAL_HOURLY_CAP`; public build variables `PUBLIC_ALLOW_INDEXING`, `PUBLIC_CF_ANALYTICS_TOKEN`, `PUBLIC_HSTS_MAX_AGE`; repository variables `DEPLOY_ENABLED`, `BACKUP_ENABLED`, `BACKUP_TELEGRAM_ALERTS`, `AGE_PUBLIC_KEY` (`PS_STRICT` is no longer read by the deploy workflow, D-065). `TURNSTILE_ALLOW_TEST_KEYS` must never be set on the production Worker.
  - **Heavy-job lock:** `node scripts/with-lock.mjs <name> -- <command>` runs a command while holding a named lock (a directory created atomically under the git-ignored `tmp/locks/`; stale after 30 minutes; waits up to 40 minutes, polling every 3 seconds; exit code is the command's). Heavy builds and `astro check` run one at a time across all workers as `node scripts/with-lock.mjs heavy -- npm run build` and `... -- npm run check`; `npm test` may run unlocked. Never leave a server running.
  - **Windows tooling note:** the file-writing tool and heredocs in this environment turned some backslash escapes (U+2028, U+2029) into literal characters in at least one worker's regex; build such characters with `String.fromCharCode`, and grep `src` and `tests` for them.
- **Consequences.** Worker-variable names must stay in step with `.env.example`, `docs/SECRETS.md` and the loader manifest (D-071). The lock only serialises cooperating processes.
- **Status.** adopted.
- **Sources.** `docs/m1/research-notes.md` items 9 and 10; `docs/m1/leadbackend-notes.md` section 6; `docs/m1/fix-backend-notes.md` section 4; `docs/m1/infra-notes.md` R2; `docs/m1/shell-notes.md` section 7 item 8; `scripts/with-lock.mjs`; fix-wave brief rule 3.
- **Amended by D-097 (2026-10-22).** "Worker runtime variables" are Vercel environment variables read from `process.env`; `.dev.vars` is replaced locally by the env file in `docs/SECRETS.md`.

## D-075 No real-browser test in M1 until the Playwright download is approved

- **Context.** Review C-20 (major): no form was ever run in a real browser, so keyboard order, the Turnstile widget, a 360 px layout and accessibility are verified by code and tests only. Playwright's browsers are about 500 MB and downloading them is on the ask-first list (D-002, D-040).
- **Decision.** Proposed: until the owner approves the download, no Playwright, Lighthouse or axe test is written or claimed. In its place the Forms worker ran a manual smoke test of all four forms in the built-in browser against a throw-away Node server that mocks `/api/lead` and `/api/event`, with the Turnstile widget stubbed (the real Cloudflare script was loaded once by mistake and received no data): first-error focus, pasted phone numbers and characters, steps, `degraded` answered with exactly one POST and a fresh token on the second send, the thank-you screen, `/contact/?topic=` and `/partner/?package=` presets, forms disabled before hydration. Not checked: 360 px layout and keyboard order by eye (the pane was hidden), axe, Lighthouse, the real widget, a screen reader, Safari, a real phone. When approved, the browser test covers the nine items in `docs/m1/fix-forms-notes.md` section 7 (no horizontal scroll at 360 px, keyboard-only flow and focus, axe on every step, the real test widget, every send path, pasted values and a fake clock, presets, JavaScript off, page weight).
- **Consequences.** C-20 stays open and is a G1 risk for the money pages until the browser test runs.
- **Amended by D-076 and D-096 (2026-10-22).** the owner approved the download; the Playwright and axe suite is built.
- **Status.** proposed - needs owner approval.
- **Sources.** `docs/m1/fix-forms-notes.md` C-20, sections 6 and 7; `docs/m1/forms-notes.md` section 3; `docs/m1/shell-notes.md` section 6; D-002, D-040.

## M1 proposal id map

Worker notes use overlapping ids (Shell P-1 to P-6 and Legal P-1 to P-5, Forms P1 to P4 and Lead-backend P1 to P4, two sets of P-F1 and so on). This map shows where each is recorded; deviations tables are recorded in the decision named.

| Source (file, id) | Recorded in |
|---|---|
| `shell-notes` P-1, P-2, P-3, P-4, P-5, P-6 | D-056, D-058, D-058, D-059, D-058, D-055 |
| `shell-notes` deviations 1 to 10 | D-060 (9 in D-055) |
| `fix-shell-notes` P-7, P-8, P-9, P-10, P-11, P-12 | D-055, D-057, D-058, D-058, D-059, D-059 |
| `leadbackend-notes` P1, P2, P3, P4 | D-043, D-044, D-049, D-068 |
| `leadbackend-notes` deviations 1 to 12 | D-042 (1, 5, 7 to 12), D-045 (2), D-049 (3, 4, 6) |
| `fix-backend-notes` P-F1, P-F2, P-F3, P-F4, P-F5, P-F6 | D-047, D-045, D-044, D-050, D-067, D-049 |
| `fix-backend-notes` C-6, S-7, C-19 | D-049 and D-051, D-044, D-044 |
| `forms-notes` P1, P2, P3, P4 | D-048, D-052, D-066, D-043 |
| `forms-notes` deviations 1 to 7 | D-048, D-053, D-054, D-070 |
| `fix-forms-notes` P-F1 to P-F4, C-18, C-20 | D-052 (P-F4 also D-048), D-054, D-075 |
| `legal-notes` P-1, P-2, P-3, P-4, P-5 | D-061, D-062, D-050 and D-061, D-057, not a decision (`site.ts` fields, done) |
| `legal-notes` deviations 1 to 4 | D-060, D-061, D-062, D-061 |
| `fix-legal-notes` P-L1 to P-L5 | D-061, D-057, D-045, D-062, D-062 |
| `infra-notes` PD-1, PD-2, PD-3, PD-4, PD-5, PD-6 | D-063, D-063, D-065 (superseded), D-064, D-072, D-071 |
| `infra-notes` deviations 1 to 7 | D-070, D-063, D-063, D-065, D-064, D-069, D-066 |
| `fix-infra-notes` PD-A to PD-F | D-065, D-069, D-064, D-059, D-066, D-071 |
| `research-notes` proposals 1 to 4 | D-067, D-068, D-043 and D-047, D-063 |
| Fix-wave brief rules R-PHONE, R-TEXT, R-DATE, R-ELAPSED | D-048 |
| R-TURNSTILE-TEST, R-TELEGRAM-PHONE, R-ACK-PROMISE | D-047, D-045, D-046 |
| R-TOPIC, R-LINKS, R-ALLOWED-CLAIMS | D-055, D-055, D-058 |
| Local environment, the lock script | D-074 |
| Review C-9 deviations, C-13, C-17 | D-060, D-057 (note), D-059 |

## D-076 Owner answers of 2026-10-22: unknown-age pages, non-Tamil-Nadu events, tooling downloads

- **Context.** D-012 and D-018 were "proposed" and the M2 workers built the archive against their recommended defaults (`docs/m2/archive-notes.md` deviation 2; `docs/m2/schema-notes.md`; `docs/m2/sync-notes.md` item 5). The owner answered three questions in chat on 2026-10-22.
- **Decision.**
  1. **Unknown-age players** get a minimal noindex page. Suspected and confirmed minors stay hidden until a parent opts in (D-015). This is the recommended default of D-012 (`unknown_match_mode = noindex_minimal`, `minor_match_mode = hidden`), now confirmed by the owner. The lawyer confirms the wording and the launch values before launch (gate G1/G2 read-through, OT-15); until then the status is adopted-pending-lawyer and both settings stay changeable without code (D-012, `admin_set_setting`, D-088).
  2. **Non-Tamil-Nadu events** are listed without player or tournament pages: D-018's option `listed_no_player_pages`. Page-level rules are in D-078. A non-Tamil-Nadu match with a protected participant is stricter than D-018 alone: it follows the protected rules.
  3. **Downloads approved:** Playwright browsers and a portable PostgreSQL. Both are done; sizes, source and licence are in D-096 and `docs/m1/tooling-notes.md` (Chromium about 719 MB on disk, PostgreSQL zip 364 MB).
- **Consequences.** More public pages than the strictest reading of D-012 (a nameless page for an unknown-age player), fewer than a full archive. Events with no detectable place are not covered by the owner's answer: the sync lists them without player pages (`docs/m2/sync2-notes.md`, owner decision applied by the lead; first written as `public` in `docs/m2/sync-notes.md` item 5), and the owner is asked to confirm it (see "Decisions awaiting the owner").
- **Amends.** D-012 and D-018 carry an "Amended by D-076" line.
- **Status.** adopted (owner answer, 2026-10-22); the unknown-age page part is pending lawyer confirmation before launch.
- **Sources.** Owner chat 2026-10-22; D-012, D-018, D-051, D-075; `docs/m2/archive-notes.md`; `docs/m2/sync2-notes.md`; `docs/m1/tooling-notes.md` section 1; review S2-6.

## D-077 Archive data provider: fictional seed by default, Supabase provider, strict-gate notice

- **Context.** No Supabase project exists yet (OT-03, OT-27) but the pages had to be built and tested (`docs/m2/archive-notes.md`).
- **Decision.** One interface, `ArchiveProvider.load() -> RawArchive` (`src/lib/archive/provider.ts`). The default provider is a FICTIONAL seed (`seed.ts`: invented names, video ids `fake-m...`). `supabase-provider.ts` reads only the `api` views with the PUBLISHABLE key (1,000-row pages, stable `order`, `accept-profile: api`, error bodies never echoed); `select.ts` picks it only when `PS_ARCHIVE_SOURCE` is exactly `supabase` and the URL and publishable key exist. While the source is the seed, or `features.archivePages` is false, `ArchiveSeedNotice` prints a `<Todo>` so `build:strict` refuses (D-034, D-065). The static test `tests/wiring/views.test.ts` parses each view's column list from the SQL so the provider and migration 0006 cannot drift. `loadPublicArchive()` fails the build above the page budget (D-009: warn 10,000, fail 14,000). Tamil search: `normaliseQuery` is NFC, keeps vowel signs and the virama, and matches only at grapheme boundaries (review B2-9). Deviations recorded here: spec 7.4 filters, the match-page sponsor banner and Tamil share text are not built (the banner is off, `features.sponsorBanners`); "Most viewed on YouTube" is a plain sort of the stored count, never a score (D-016); `likes` is read but never shown; tournament pages are behind the constant `TOURNAMENT_PAGES_BUILT = false` until their page worker lands.
- **Consequences.** Nothing made up can ship by the strict build. Real data needs the owner's Supabase projects.
- **Status.** adopted.
- **Sources.** `docs/m2/archive-notes.md` (What was built, deviations 5 to 8); `docs/m2/wiring-notes.md` item 3; reviews B2-7, B2-9, B2-10, B2-11 (fixed or noted in the fix wave).

## D-078 Protected players in the archive: minimal pages and what they may show

- **Context.** D-012 says protected = every status except `adult_confirmed`; the owner confirmed minimal pages for unknown age (D-076). The review found the first build contradicted D-012 (S2-6, major) and put sponsor strips on protected pages (S2-2, major).
- **Decision.**
  - **Player pages.** `adult_confirmed` with a full match gets a profile (indexable, directory, sitemap, search). `unknown` gets a MINIMAL page only while `unknown_match_mode = noindex_minimal`: noindex, **no name** (H1 "Player page", generic title, opaque address `player-<id>`), a removal link, no stats, list, JSON-LD or share; `MinimalPlayer` has no name field. Minors: no page. A missing id or an unrecognised status counts as unknown (fail closed). `src/lib/archive/protected.ts` is the one place for the rule.
  - **Match pages.** `full` (all participants adult), `listed` (non-Tamil-Nadu event, raw title, no player or tournament links, labelled "All India"), `minimal` (an unknown participant: noindex, generic tab title, description and Open Graph, no parsed details, no links, breadcrumbs-only JSON-LD, no share, opaque address, **not in the match list, related lists, sitemap or JSON**), `hidden` (a minor, hidden event or video, dangling reference: no page, dropped in `model.ts`). The raw YouTube title is the H1 on every kind (D-016); on a minimal page it is the only place a protected name can appear because it is YouTube's own text.
  - **Indexes.** Search index: adult profiles and tournaments only. Match list JSON: full and listed only. Sitemaps: indexable pages only.
  - **No sponsor or beacon on protected pages.** `SponsorStrip` renders nothing under `/players/` and `/matches/` (S2-2); `PlacementSlot` renders nothing for `isProtected` or `isNoindex` (D-089).
  - **Same rules in SQL.** The `api` views decide `full` / `minimal` / hidden by the worst effective age status and the two modes; a junior category, an age group up to U19, a minor-signal tournament, no participants, a suppressed participant, or a held, duplicate or `minor_hold` match fail closed; players appear only when adult_confirmed, non-provisional, unmerged, unsuppressed, with a confirmed alias or 3 or more published matches (D-013) and in a fully public video; non-Tamil-Nadu tournaments are hidden unless `non_tn_tournament_pages = on`. The `players_protected_rules` check keeps district, photo, bio and handle empty for a protected player. The sync never lowers a status or lifts one to adult_confirmed; only `admin_set_age_status` can (D-088).
- **Consequences.** Unknown-age matches are findable only by their address or YouTube. A name appears on a minimal match page only because YouTube's title shows it.
- **Amends.** D-012 ("no profile page" for unknown is replaced by the nameless minimal page, per D-076); D-013 (threshold of 3 published matches, since each match is its own video).
- **Status.** adopted for the build (it follows D-012's recommended default and D-076); lawyer confirms before launch.
- **Sources.** `docs/m2/archive-notes.md` (Rules, fix wave S2-2, S2-6); `docs/m2/schema-notes.md` (api views, other rules, deviation 4); reviews S2-2, S2-6.

## D-079 Slugs are opaque for protected content and are persisted

- **Context.** The first archive build derived match slugs from player names (`docs/m2/archive-notes.md` deviation 1), so a name could stay in an address after the player became protected (review B2-8, major).
- **Decision.** `matches.slug` and `slug_kind` are stored (migration 0004-0006): opaque `match-` plus 16 hex by default, unique. `api.public_matches.slug` returns the stored named slug only for a `full` match, otherwise the opaque one. Protected players hold only opaque slugs (`p-` plus 16 hex from the uuid; the minimal page address is `player-<id>`). When a participant stops being an adult (`players_guard`), or an emergency hide runs, `app.retire_match_slugs` makes the slug opaque and writes a removed-address row for the old `/matches/<slug>/` (see D-080). The archive ignores a stored slug for any opaque match and always for minimal players; the old address goes to `PublicArchive.superseded`. A named slug is never renamed by the sync; `planSlugRename()` returns the redirect rows for an admin rename (adult only; a protected player's slug never changes, D-083).
- **Consequences.** Renaming an adult changes the address and creates a 301. No name appears in the address of a protected page.
- **Status.** adopted.
- **Sources.** `docs/m2/schema-notes.md` (Fix wave, Match slugs); `docs/m2/archive-notes.md` (B2-8); `docs/m2/sync2-notes.md` (Slug rename); review B2-8.

## D-080 Redirects and removed pages: 301 to a neutral noindex page; a real 410 needs a Worker

- **Context.** Emergency hide and merges write 301 and 410 rows to `slug_redirects`, but nothing in the build served them, so a hidden page simply 404ed (review C2-1, critical). Cloudflare `_redirects` supports 200, 301, 302, 303, 307, 308 only; there is no 410. A 410 row would also name hidden entities, so it cannot be a public view (`docs/m2/schema-notes.md` deviation 3).
- **Decision.**
  - **Adopted:** `scripts/write-archive-redirects.mjs` writes `dist/client/_redirects` from the same provider (pure rules in `src/lib/archive/redirects.ts`). 301 rows to public pages are read from `api.public_slug_redirects`. Removed or protected-old addresses are **301 to the neutral noindex page `/matches/gone/`**, which says nothing about who or what was removed. Chains are flattened, loops dropped, live pages never redirected away, targets are always pages of this build (opaque for protected). The step fails above 1,800 lines (platform limits: 2,000 static rules, 100 dynamic, 1,000 characters a line). `_redirects` is not served as a file. This replaces the 410 promised in D-014 step 4 for static hosting.
  - **Proposed - needs owner approval:** a small Worker lookup that answers a 404 with a real 410 by reading `slug_redirects` with the service key at runtime (open decision C2-1; extra Worker CPU and a runtime secret). Until then the neutral page is the behaviour.
- **Consequences.** Search engines see a 301 then a noindex page rather than a 410, which may be slower to drop. No hidden name is exposed by the redirect list.
- **Amends.** D-014 step 4.
- **Status.** adopted (neutral page); proposed - needs owner approval (Worker for real 410s).
- **Sources.** `docs/m2/archive-notes.md` (C2-1 redirects); `docs/m2/schema-notes.md` (deviation 3, 410/301 data); review C2-1.
- **Amended by D-097 (2026-10-22).** Vercel redirects cannot return 410 either (`statusCode` is limited to 301, 302, 303, 307, 308; VF-V5); a true 410 would be an on-demand route reached by a rewrite, not a separate Worker. The neutral-page default stands.

## D-081 Suppression, tombstones, retired videos and the 30-day purge

- **Context.** D-014 requires tombstones and D-016 requires stored API data refreshed or deleted before day 30. Review S2-7 found name-only suppression gaps; sync2 found `service_role` has no delete on `videos` (D-014) and matches restrict on it.
- **Decision.**
  - **Tombstones.** `suppression` has no delete; a release only stamps `released_*` and never re-shows anything (the admin unhides explicitly). Suppression triggers force `hidden` for a suppressed video, player (id or normalised name) or tournament. A name tombstone also (a) marks existing unlinked participants and aliases of that name, (b) marks NEW participants and aliases on insert, (c) `app.video_mode` checks the raw name, so a match naming a suppressed person is hidden (S2-7). The archive does the same for videos with no player row (`RawArchive.suppressedNames`, word boundaries). Emergency hide by name matches plain-text participants approximately (lower case, punctuation removed): it can over-hide, never under-hide.
  - **Retired, not deleted.** A video deleted or made private upstream, or not refreshed for 29 days, is hidden (`hidden_reason removed_from_youtube`) with title, statistics, description, thumbnail, etag, normalised title and `parse_result` blanked. Descriptions are never stored; `thumbnail_url` is null (no URL is invented).
  - **Margins.** Statistics are nulled at 28 days and rows retired at 29, to leave margin before D-016's day 30. The sync refuses to retire on an empty `videos.list` answer for 10 or more ids.
  - **Purge RPC (migration 0009).** `admin_purge_stale_api_data(p_actor, p_older_than_days default 29)` (1..30, service_role only) deletes old `video_title_history` rows (all but the newest of a live video; all old rows of a retired one, retired = `title_raw = ''`), blanks leftovers of retired videos, deletes their match, participants and match redirect rows, never touches `suppression`, writes one audit row (none on a no-op re-run). Retire first, call daily.
- **Consequences.** A retired video keeps its match row hidden, with nothing API-derived stored. The owner is asked to confirm that (sync2 open question).
- **Amends.** D-016 and D-033 (28 and 29 day margins).
- **Status.** adopted for the build; the keep-hidden-match-row point is proposed - needs owner approval.
- **Sources.** `docs/m2/schema-notes.md` (Fix wave S2-7, 30-day purge); `docs/m2/sync-notes.md` item 1 and rules; `docs/m2/sync2-notes.md` deviations 1, 4, 5 and requests; review S2-7.

## D-082 Parser age-token rules fail closed (and the M2b parser choices)

- **Context.** The review found a critical hole: a bracketed age such as `(U15)` was swallowed as an affiliation and gave no minor signal (B2-1, critical), with vocabulary gaps (B2-2), score and noise handling (B2-3), invalid dates (B2-4) and unbounded input (B2-5). The parser is implemented (`src/lib/parser/parse.ts`, version `1.0.0-m2b.1`); the former red tests are green and `vitest.red.config.ts` is thin (D-017 text about red tests is stale).
- **Decision.** An age scan runs over the WHOLE title and hashtags: bracketed, prefix, trailing and unseparated forms, `U-15`, `U 15`, `15U`, `Under-15`, `Under Fifteen`, `Sub-Jr`, `15 years`, other-script digits, full-width letters. Each is a real minor signal (players `minor_suspected`, `minorHold`). Bracketed ages are never stored as affiliations. Words that look like an age but are unmapped (Kids, School, Jr, Teenagers, `U15A`, bare Under, Tamil junior words, OT-32) raise the hard flag `UNKNOWN_AGE_TOKEN` (always reviewed) and make players `minor_suspected`, without setting `minorHold`. Impossible dates are never stored. `parseTitle` parses at most 300 characters and flags `TRUNCATED_TITLE`. Choices where the audit was silent (`docs/m1/m2b-notes.md`): hyphenated names are one token; 30 points per hard flag (exactly 70 is not reviewed); `NO_LATIN_KEY` unless mixed-script; a slash-less side is ONE player unless a doubles token is present and each side has exactly two name tokens; priority VS tokens, two or more are `AMBIGUOUS_VS`; the tournament is the first leftover text; IND-only codes raise `INDIA_ONLY_CODE` and leave `isInternational` false (the owner's call). Gold-seed agreement on 70 real titles is agreement with first-guess labels, not correctness: 13 of 38 match-style titles auto-accept (review C2-3 notes the 90% auto-parse target is therefore not met).
- **Consequences.** More titles go to review (the workload the owner sees); fewer minors slip through. The owner spot-check (OT-35) is what makes the gold set true. Open: PF-041 (Tamil vocabulary, needs a native reviewer), a noise word in the middle of a name, and "senior" in a free-text tournament name.
- **Amends.** D-017 (implementation done; test files no longer red).
- **Status.** adopted.
- **Sources.** `docs/m1/m2b-notes.md` (Decisions, Fix wave B2-1 to B2-5); reviews B2-1 to B2-5, C2-3; D-012, D-017.

## D-083 Identity resolution: exact aliases, tiers, no similarity merging

- **Context.** First names such as GANESH identify dozens of people (D-013, PC-01). Merging by similarity would join strangers.
- **Decision.** `src/lib/identity` and `src/lib/sync/identity.ts`. Tiers: one confirmed in-scope alias links (`exact_alias`); two or more candidates are `AMBIGUOUS_ALIAS` (nothing linked, match demoted to held, reason added to the video's review reasons, parse_status `needs_review`); two or more name tokens, at least one a real word, with no alias create or reuse a PROVISIONAL player scoped to the tournament edition; single tokens, initials, truncated and blocked names stay plain text; a rejected alias never links; the same person is never linked twice in one match. Similarity only produces `possible_duplicate` audit rows (ids and counts, no names) and the admin's duplicate list; `matches.duplicate_of` is never set automatically. Only `type = match`, parse kind `match`, not international, Tamil Nadu scope (D-018, D-076) and fully public videos create entities. New players start with the parser's participation status, an opaque slug, no district, photo, bio or handle, noindex, hidden, provisional; a minor signal only raises, never lowers. Tournaments key on `(series_key, edition_year)`, spelling variants through `tournament_aliases`; new rows are `pending` and `hidden` until the admin approves (this default awaits the owner). Matches are `published` only when `auto_publish_clean_parses = true` and the parse is clean; the sync never promotes a held match. Field locks and `resolution = manual` slots are never rewritten. Merge: more restrictive status wins; minor plus adult_confirmed is refused without a logged override; a suppressed player can never be merged. Split: the new person inherits status and signals, is provisional and hidden, and the parent gets `rejected` aliases (PC-02). Alias ranking is confirmed over rejected over provisional, and a merge always keeps the dropped name as a confirmed alias (B2-13, fixed with `tests/admin/roundtrip.test.ts`). The run is idempotent: `reparse` leaves both stores byte-identical, spends no quota, marks nothing dirty.
- **Consequences.** Fewer wrong merges; more manual confirmation by the owner.
- **Status.** adopted.
- **Sources.** `docs/m2/sync2-notes.md` (Identity resolution); `docs/m2/admin-notes.md` (Rules enforced, B2-13); reviews B2-13 to B2-15, C2-4.

## D-084 Sync store contract, quota ledger, classification and sync state

- **Context.** Wave 1 assumed column names; wave 2 reconciled the Supabase adapter with the real schema (`docs/m2/sync2-notes.md`); the review found the mismatch (B2-6) and the missing pipeline link (C2-4, critical).
- **Decision.** The stored video IS `VideoRow`; the sync writes `VideoWrite`. Reads use explicit column lists and 1,000-row pages; upserts use `UPSERT_CONFLICT_TARGETS`; a row with `visibility` is an INSERT, an update never carries `visibility`, `hidden_reason`, `manual_override` or `override_stale`; inserts and updates are separate requests. Only active `youtube_id` tombstones count. Dirty flag through RPC `admin_mark_dirty` (actor `sync`). The parity test `tests/sync/schema-parity.test.ts` fails on any unknown table, column, RPC or on a `select=*`. **Quota:** 1 unit per call, every attempt charged, fail closed at 3,000 units per Pacific quota day (D-033), counted across runs; `quotaExceeded` is never retried; the API key goes in the `x-goog-api-key` header only. **State:** `sync_runs.mode` has no stats or purge value, so the DB mode is mapped (`stats_recent` to `live_status`; `stats_all` and `purge` to `weekly_check`) with the real mode in `trigger` (`sync:<mode>`); `quota_exhausted` is stored as `partial`; quota day, flags and sync state live in `counts` jsonb (no new table or column; proposed instead of `site_state` columns). **Classification:** `liveBroadcastContent` live or upcoming is live; `liveStreamingDetails` alone only sets `wasLive` (VF-C11); Shorts by UUSH, RSS `/shorts/`, then 180 s with `#shorts` or no "vs"; a short-length video with no signal is typed `short` and flagged `SHORT_UNCERTAIN` (a sync-owned review reason); international = hidden; a match with a detected non-Tamil-Nadu place or "All India" wording is `listed_no_player_pages`; no detectable place is also `listed_no_player_pages` (awaiting the owner, see below). A match's `needsReview` includes the parser's `minorHold` (reason `MINOR_HOLD`). Refreshes: new/changed visible content marks dirty with a 10-minute debounce and an 8-hour dead-man alert; `stats_recent` daily, `stats_all` weekly. Classification still counts as "not cleared" with YouTube (D-016 item 11, OT-16). Not built: live check and the UUSH/UULF/UULV smoke test (undocumented, VF-C10).
- **Consequences.** Nothing touched a real YouTube or Supabase service yet; the first real run is a gate item.
- **Status.** adopted; the `counts` jsonb state is proposed to the lead as a design choice and works without a schema change.
- **Sources.** `docs/m2/sync-notes.md`; `docs/m2/sync2-notes.md` (Adapter reconciliation, deviations 2 and 3); reviews B2-6, C2-4.

## D-085 Cron entry and sync workflow: built, parked behind the YouTube-API legal switch

- **Context.** D-008 needs a Worker cron; the Astro adapter needs a custom entry file (G0 step 7). Review C2-5 noted nothing was wired.
- **Decision.** `scripts/sync-worker/entry.ts` exports `fetch` (through `@astrojs/cloudflare/handler`) plus `scheduled`; one expression `*/5 * * * *` serves dispatch, RSS (minute % 15) and dead-man (minute < 5), using 1 of the 5 Free triggers (VF-A29). It was tested with `npm run build` and `wrangler deploy --dry-run` but is **not activated**: `tests/legal/reality.test.ts` fails if any non-parked file imports `lib/sync` while `features.youtubeApiData` is false (D-094). It lives in `scripts/sync-*`, the test's parked pattern. To activate (owner approval, then the lead): set `wrangler.jsonc` `main`, add `triggers.crons`, flip `features.youtubeApiData`, set the Worker variables; `CRON_ENABLED` must be exactly `true`; re-measure against the 10 ms Free CPU limit after the first real run. `.github/workflows/sync.yml` is off unless `SYNC_ENABLED == 'true'`: 6-hourly incremental, 00 UTC `stats_recent`, Sunday `stats_all`, `workflow_dispatch` with a mode choice (admin "Sync now" uses `ADMIN_SYNC_WORKFLOW=sync.yml`), `contents: read`, pinned actions, `concurrency: sync` without cancel, secrets as env on the run step only. Placement nightly jobs (D-089) are not in the cron yet.
- **Consequences.** The legal guard keeps unpublished data collection from going live before the privacy text says so.
- **Status.** adopted.
- **Sources.** `docs/m2/wiring-notes.md` items 5 and 6; `docs/m2/sync-notes.md` deviation 2; review C2-5.
- **Amended by D-097 (2026-10-22).** the parked Worker `scheduled()` entry is retired with the Cloudflare adapter; the cron entry becomes a Vercel Cron route or a GitHub Actions schedule (see `docs/m3/vercel-deploy-notes.md`). Still parked behind the YouTube-API legal switch.

## D-086 Admin auth guard: jose, aal2, owner-only, TOTP enrolment rule

- **Context.** D-006 and D-007: Workers verify JWTs, require `aal2`, owner only at launch. Review S2-8 found TOTP could be enrolled from a password-only session.
- **Decision.** `src/lib/admin/auth.ts`: `jose` verify against an injected key source (JWKS cached, one rate-limited refresh on an unknown key id), issuer, audience, expiry, ES256 or RS256 only (no HS256 or `alg none`), `aal2` for every action, role only from a `profiles` lookup (never metadata), editors always 403 at launch (`ADMIN_EDITORS_ENABLED` exactly `true` to change), generic 401 and 403, 503 if the lookup fails, POST only, foreign Origin refused, 64 KB cap, no-store and noindex on every response, strict zod per action. **TOTP enrolment (S2-8):** `POST /api/admin/session.enrolCheck` is the ONLY action that accepts an aal1 session: valid token plus an `owner` row in `profiles`, and the GoTrue admin API (service key) reports zero factors. `gotrue.enrollTotp` refuses otherwise. This is a client-side guard; the real lock is a Supabase setting. **Owner step (not verified against a live project):** create the owner user, enrol BOTH authenticators at once (phone plus a second device), insert the `profiles` owner row, then turn TOTP enrolment OFF in the Supabase Auth MFA settings (keep verification on); re-enable it only for the runbook's "MFA reset"; keep the JWT expiry short (sign-out does not revoke an access token before it expires). Two factors are advised on screen, not enforced. Not done: rate limit on `/api/admin/*`.
- **Consequences.** GoTrue paths are written from documentation and mocked-fetch tested only; re-check when a project exists (spec rule 4).
- **Amends.** D-006.
- **Status.** adopted; the Supabase MFA setting is an owner step (add to `docs/OWNER_TODO.md`).
- **Sources.** `docs/m2/admin-notes.md` (What was built, Rules, Fix wave S2-8); review S2-8, C2-13.

## D-087 Admin API and app shape, and where the admin shell is served

- **Context.** D-006 describes a separate `admin.<domain>` SPA. The admin worker chose a smaller shape (proposals D-A1, D-A2 in `docs/m2/admin-notes.md`).
- **Decision.** The admin API is one Worker route `POST /api/admin/<action>` on the same origin as the admin page (`src/pages/api/admin/[action].ts`, `prerender = false`); it works on workers.dev now and `ADMIN_ALLOWED_ORIGINS` allows a later admin hostname. The admin app is a React island (`client:only`) with hash routing, a lazy chunk behind a small loader, and each area its own lazy chunk (the `/admin/` page is 70.5 KiB on view). Tokens live in memory only: a reload signs the owner out (trade-off: more sign-ins on a phone, no token at rest; revisit if it is too annoying). The shell is noindex, canonical only, with no public header, analytics or JSON-LD, no link from any public file, no raw-HTML rendering, no browser storage. New non-secret config names: `ADMIN_GITHUB_REPO`, `ADMIN_DEPLOY_WORKFLOW` (default `deploy.yml`), `ADMIN_SYNC_WORKFLOW`, `ADMIN_DISPATCH_REF` (default `main`), `ADMIN_ALLOWED_ORIGINS`, `ADMIN_EDITORS_ENABLED`; the only secret is `REBUILD_DISPATCH_TOKEN`; read through `src/lib/admin/config.ts`. Duplicate detection runs in TypeScript over at most 2,000 live players, blocked by first letter. **Proposed - needs owner approval:** whether the admin page is reachable by anyone who knows the address (protected by sign-in plus aal2) or additionally put behind Cloudflare Access. Recommendation: put it behind Cloudflare Access. The Cloudflare Access Free-plan terms are NOT verified in the docs (the only mention is "Cloudflare Access if the owner approves" in `docs/SPEC_AUDIT.md` line 225); verify at build time (rule 4) before relying on it.
- **Consequences.** One origin keeps cookies, CORS and deployment simple; Access would add a second lock in front of the sign-in at the cost of another Cloudflare setup the owner must do.
- **Amends.** D-006 (hostname) and D-007.
- **Status.** adopted (route, island, tokens); proposed - needs owner approval (Access).
- **Sources.** `docs/m2/admin-notes.md` (deviations 1 to 7); `docs/SPEC_AUDIT.md` item 26; D-006.
- **Amended by D-097 (2026-10-22).** the proposed "Cloudflare Access in front of the admin" needs the domain on Cloudflare; on Vercel the options are the admin's own sign-in plus second code (as built), or Vercel Password Protection (Pro, $20 a month per project; VF-V5). Not adopted.

## D-088 Database RPC set (migration 0008), views, field-lock fix and error codes

- **Context.** The admin store called RPCs that did not exist (review S2-5, major); the first local SQL run found real bugs (`docs/m2/admin2-notes.md`).
- **Decision.** Archive tables (0004, 0005): private, RLS on, no policy, `anon` and `authenticated` hold nothing; `service_role` has explicit rights, no delete except a short list (erasure, reparse, redirect flattening); `audit_log` is append-only with a trigger refusing update, delete and truncate; `site_state.dirty` is set by triggers only for changes that alter public pages. Schema `api` holds seven explicit-column views with masking in SQL (D-005); schema `app` holds internal helper views, closed to `anon` and `authenticated`. Deviations: **the views are not `security_invoker`** (anon has no table privilege, so an invoker view would return nothing; `security_barrier` is used and the Supabase advisor's "security definer view" note is accepted); **RPCs live in `public`, not `app`** (PostgREST exposes only `public` and `api`), executable by `service_role` only, with the Worker verifying the JWT and passing the user id as `p_actor`. Migration 0008 adds `profiles` (one owner by unique index, no foreign key to the GoTrue users table), `profile_requests` (summary refuses an `@` and seven or more digits), `player_dup_dismissed`, `app.require_owner(p_actor)`, and the RPCs `admin_set_setting` (only `unknown_match_mode` and `minor_match_mode`, values `noindex_minimal|hidden`), `admin_dismiss_duplicate`, `admin_decide_tournament` (promote: Tamil Nadu public, other regions `listed_no_player_pages`, international stays hidden, a suppressed tournament refused), `admin_resolve_profile_request` (records the decision only; a removal request hides nothing, the owner uses Emergency hide) and `admin_set_match_lock`. 0006 RPCs: `admin_merge_players`, `admin_split_player`, `admin_rename_player`, `admin_set_age_status`, `admin_update_player`, `admin_emergency_hide`, `admin_release_suppression`, `admin_update_video`, `admin_update_match`, `admin_mark_dirty`; all SECURITY DEFINER with `search_path = ''`, an audit row and a dirty mark. `admin_set_age_status` refuses `minor_confirmed` to `adult_confirmed` unless `p_override_minor = true`, which writes audit action `age_override_minor` (S2-9). **Bug fixes:** the field lock was a silent no-op because the 0005 guard reverted `manual_override` outside an RPC, so the store now calls `admin_set_match_lock`; the 0006 error messages now start with the code the store maps (`SUPPRESSED`, `MINOR_ADULT_MERGE_BLOCKED`, `ALREADY_MERGED`, `SAME_PLAYER`, `NOT_FOUND`, `EMPTY_NAME`). Also found on the local run (D-096): service_role privileges (S-1). `archive_settings` still grants service_role insert and update directly (the sync's upsert target), so a setting can change without an audit row for any holder of the secret key; tightening needs a decision on who seeds it. Proposed: add `perform app.require_owner(p_actor)` to every 0006 RPC once the sync stops calling them with a system name.
- **Consequences.** The RLS matrix in `src/lib/admin/policy.ts` is parsed against the migrations by `tests/admin/rls-matrix-schema.test.ts`, so drift fails a test. Not run against Supabase or PostgREST (OT-03).
- **Amends.** D-005 (view ownership), D-006.
- **Status.** adopted; `require_owner` on the 0006 RPCs is proposed (lead).
- **Sources.** `docs/m2/schema-notes.md` (grants, views, deviations 1 to 8, S2-9 fix); `docs/m2/admin2-notes.md`; reviews S2-5, S2-9.

## D-089 Sponsor placements: schedule, beacon, path gate, dedupe, limiter, go links

- **Context.** D-031 and D-035: placements, tracking integrity, no sponsor on protected or non-independent pages. Review findings S2-3, S2-4, S2-10, C2-8.
- **Decision.** The HTML never holds a placement: `<PlacementSlot slot page scope>` renders a reserved-size, always-labelled box only when `checkSlotOnPage` allows it (protected, noindex, non-content or switched-off: nothing); a ~1 KB script fetches `/api/placements`, picks today's creative in India time with the shared resolver and sends one batched beacon on pagehide. **Schedule:** live from start through end date inclusive (IST); a one-tournament placement beats a global one, then priority, then earlier start, then id; equal priority overlap is refused by `validatePlacement`. **Public JSON** lists explicit fields only, cached `public, max-age=60, s-maxage=300, stale-while-revalidate=600`. **Beacon:** POST only, same origin, 2 KB cap, per-build token `PUBLIC_PLACEMENT_BEACON_TOKEN` (public, only stops replays; without it 503 and nothing counts), bots answered 204 and never counted, three rate controls, each item must name a placement live today for its slot, visible at least 1,000 ms, everything accepted or dropped answers 204 (no oracle). **Path gate (S2-3):** an allow-list from `public_players` (not noindex) and `public_tournaments` (`page_eligible`), cached 5 minutes; any other path stores nothing; a failed lookup fails closed. Match pages are not counted (their slugs are not in the views). **Dedupe (S2-4):** the session hash is HMAC(daily salt, connection, page class), **user agent excluded**; dedupe key = salted hash + placement + IST day (SQL primary key); the database rate counter **fails closed** (503). No raw IP stored. **Go links (S2-10):** `placementsToGoData()` derives the `/go` map and allowed hosts from active placements and sponsors; the target host must equal the sponsor's registered host or a subdomain (also enforced at save by `validatePlacement`); `src/lib/infra/go-sponsor-links.ts` merges it with the static map (static wins), caches 60 s, falls back to static on failure. **Tables and SQL (migration 0007):** `sponsors`, `placements`, `placement_stats_daily`, `placement_page_stats_daily`, `placement_impression_seen`, functions `bump_stat`, `record_placement_impressions`, `rollup_placement_clicks`; service_role only. **Design choices, not facts (change in `slots.ts` or settings):** slot sizes 728x90, 320x100, an 88/72 px strip, a 28 px coverage-title line; beacon limits (30 a minute, 240 an hour, 8 items); an empty banner keeps its box and shows a quiet unlabelled house link "Partner with Power Smash"; creatives sit in a public Storage bucket `creatives`. **Not done:** no page renders `PlacementSlot` yet (SponsorStrip remains); the creatives bucket and upload, and the nightly `rollup_placement_clicks` and 2-day `placement_impression_seen` cleanup jobs are not scheduled; the privacy text does not yet describe the beacon's daily pseudonymous hash (lawyer item).
- **Consequences.** Counts are indicative (ad blockers; stated in the partner report). 
- **Amends.** D-031.
- **Status.** adopted; the match-page banner is proposed - needs owner approval (is it wanted at all? off by default, D-035).
- **Sources.** `docs/m2/business-notes.md` (How it fits together, proposals 1 to 4 and 9, Fix wave); `docs/m2/wiring-notes.md` item 4; reviews S2-3, S2-4, S2-10, C2-8.

## D-090 CSV injection hardening

- **Context.** The CSV writer neutralised formula starts before stripping control characters, so a leading control character exposed a live `=` (S2-1; B2-12).
- **Decision.** `src/lib/reports/csv.ts` `sanitizeText` folds NFKC (full-width and small-form `= + - @` and U+2212), skips leading whitespace, controls and invisible (Cf, bidi, zero-width) characters, and prefixes with an apostrophe any text value whose first visible character is `= + - @`, or that starts with a control or format character, tab or CR. It runs before control characters are stripped. Typed numbers never get the prefix; no digit grouping; dot decimal; BOM for Excel; money by `paiseToDecimal`. A generated corpus of about 2,000 combinations plus the reviewers' cases is tested; Tamil, commas, quotes and newlines stay escaped. Inbox export: owner with `aal2` only, 5,000-row cap, an audit entry that names no lead.
- **Consequences.** Exported text can show a leading apostrophe in a spreadsheet; that is deliberate.
- **Status.** adopted.
- **Sources.** `docs/m2/business-notes.md` (CSV writer, Fix wave S2-1 / B2-12); reviews S2-1, B2-12.

## D-091 Owner phone tasks in the admin: enquiries, prices, mark paid, placements

- **Context.** Four of eight owner phone tasks had no screen or RPC (review C2-7, major).
- **Decision.** Admin areas through `AdminStore` (bottom bar Home, Enquiries, Videos, Players, More): tournament submissions (approval needs a three-point checklist: organizer is real, dates and place, filming permission), Enquiries (status moves from `src/lib/inbox`: new, contacted, quoted, won, completed; lost needs a 3 to 500 character reason; completed is final; follow-up date; value typed in rupees and stored as integer paise, never defaulted; WhatsApp reply only through `waLink()`), sponsor placements (always created as a draft; ended is final; no image, no switch-on), prices, QR posters (D-092). **Direct writes with audit first:** leads, sponsors and placements have no admin RPC, so the store writes with the service key and writes the `audit_log` row FIRST (fail closed; audit rows hold field names only, never notes or contact data). **Prices:** no products table or RPC exists; `saveProduct` validates (`validateProductEdit`; no default price; a visible fixed or starting-from product needs a price) and calls the PROPOSED RPC `admin_save_product(p_actor, p_slug, p_record jsonb, p_reason)`, which fails closed until a migration (0009 or later) adds it and a table the build reads. **Mark paid** (`validateMarkPaid`): `payment_receipt` is added to D-021's document types because an unregistered business issues a plain payment receipt (only that type while GST registration is false or unknown); `gross` includes any TDS withheld; `netSettled = gross - fee - GST on fee`; `netReceived = netSettled - TDS`. **Not built:** sponsor creation and image upload screens, RPCs for sponsors, placements and lead updates, tournament and participant edits in the Videos queue, a SQL duplicate suggester, pagination beyond 50 players.
- **Consequences.** The meaning of the mark-paid fields and the document types need the CA (D-021). Prices cannot be saved until the migration exists.
- **Amends.** D-021.
- **Status.** adopted for the screens and rules; proposed - needs owner approval (CA confirms mark-paid meanings and TDS handling) and the price RPC and table are a proposal to the lead.
- **Sources.** `docs/m2/admin-notes.md` (Fix wave C2-7, Database mapping); `docs/m2/business-notes.md` (proposals 5 to 8); review C2-7, C2-13.

## D-092 QR posters

- **Context.** Organizers and venues need a scannable poster (D-024; spec).
- **Decision.** `src/lib/qr` builds an SVG QR at error correction M from the `qrcode` core matrix (no new package, no browser JS; drawn as SVG shapes, so no HTML injection). `/posters/<slug>/` (A4, QR 9 cm) and `/posters/<slug>/a3/` (QR 13 cm) exist for every non-cancelled tournament, plus `/posters/channel/`. UTM `utm_source=qr&utm_medium=venue&utm_campaign=<slug>`; slug allow-list. Always noindex, nofollow, own bare layout, not linked from any page; add `/posters/` to robots and headers if indexing is ever allowed. Missing site URL, or localhost in the strict build: a `Todo` instead of the code (review B2-16 notes `isLocalHost` misses trailing-dot and private forms: noted); localhost in the developer build shows a "do not print" banner. The admin Posters screen lists the channel and approved tournaments with the same link builder.
- **Status.** adopted.
- **Sources.** `docs/m1/m3-slice-notes.md` (QR posters); `docs/m2/admin-notes.md` (QR posters); review B2-16.

## D-093 New form kinds, /live, and migration numbering (0003 moved)

- **Context.** M3-slice forms needed new lead kinds, and the review found the profile-request and content-removal intake missing (C2-2, critical).
- **Decision.** New lead kinds: `video_submission` (`/submit-video/`: three steps; https link stored as text and never fetched; four separate unticked consent boxes, the server refuses any unticked box), `alerts_signup` (`/alerts/`: email, no phone; double opt-in pending the email path, nothing sent while `EMAIL_ENABLED` is off and the page says so), `profile_request` and `content_removal` (`/request/`, spec 7.5 and 15.3: one step, claim, correct, hide or remove; text only up to 300 characters, never fetched; no email box; a different request notice id; owner alerts unchanged). `/live` pins a video id (null by default; section hidden) and renders the player only when `features.youtubeEmbeds` is true (D-094). **Migration numbering:** `supabase/proposed/0003_lead_kinds_m3.sql` was moved into `supabase/migrations/` as 0003 (nothing was applied anywhere, so no gap: 0001 to 0009), with `supabase/checks/0003_assertions.sql`; if a hosted project ever had 0001, 0002 and 0004 or later applied, apply 0003 by hand. Whether a migration widens `leads.type` for `profile_request` and `content_removal` is not stated in the notes (fix-forms notes ask for it): to verify. Pending: `M3_ROUTES` stays separate from `ROUTES` until the pages are linked from the footer; the lead notice still shows on the alerts form (ask the lawyer).
- **Consequences.** Review C2-9 (the missing 0003 check) is addressed by the check file. Reading submissions stays in Supabase Studio until the admin has the screens.
- **Status.** adopted.
- **Sources.** `docs/m1/m3-slice-notes.md`; `docs/m1/fix-forms-notes.md` section 11; `docs/m2/admin2-notes.md` (The old proposed 0003); reviews C2-2, C2-9.

## D-094 Legal reality guards: what changed

- **Context.** `tests/legal/reality.test.ts` fails when code does something the legal pages do not yet say (D-061, D-062).
- **Decision.** Four guards in force: no code calls the YouTube Data API or imports `lib/sync` outside parked files while `features.youtubeApiData` is false (parked pattern `scripts/sync-*`, D-085); no page embeds a YouTube player or loads thumbnails while `features.youtubeEmbeds` is false, with three files (`GATED_EMBED_FILES`, the `/live` and facade code) exempt because they gate the player on the switch (`tests/site/live.test.ts` checks the gate); archive pages may exist while `features.archivePages` is false only if each prints the seed/approval notice that makes the strict build refuse (D-077); a sponsor link in `go-links.ts` requires `features.sponsorLinkTracking`. The Legal worker is asked to confirm the exemption list.
- **Consequences.** Switching any of these features on is a legal-wording change that needs the lawyer (CLAUDE.md "Ask first").
- **Status.** adopted.
- **Sources.** `docs/m1/m3-slice-notes.md` item 3; `docs/m2/wiring-notes.md` item 5; `docs/m2/archive-notes.md`.

## D-095 Build chain additions: `_redirects` step, jiti, esbuild

- **Context.** The redirects script (D-080) must run after `astro build` and before the headers step; it imports TypeScript.
- **Decision.** `scripts/write-archive-redirects.mjs` is chained in `scripts/build.mjs` and `scripts/build-strict.mjs` after `astro build` and before `finalize-headers` (`build.mjs` lines 23-24; `build-strict.mjs` step 2b). It uses `jiti` 2.7.0, a devDependency (`package.json`), so it needs no install script (D-002). `.github/workflows/sync.yml` bundles `scripts/sync-run.ts` with `npx esbuild`, which is a transitive dependency and not in `package.json`: if it ever disappears, add it as a devDependency (lead decision, D-002 says only the lead changes dependencies).
- **Consequences.** The `_redirects` step fails the build above 1,800 lines (D-080). `robots.txt` lists `/sitemap-index.xml` only when indexing is allowed AND `features.archivePages` is true (`src/lib/wiring/robots.ts`).
- **Status.** adopted.
- **Sources.** `docs/m2/archive-notes.md` (C2-1 requests); `docs/m2/wiring-notes.md` items 1 and 6; `package.json`.
- **Amended by D-097 (2026-10-22).** the `_redirects` step is replaced by Vercel redirect configuration (cap 2,048 routes per deployment in total, shared with headers; VF-V5). See `docs/m3/port-B-notes.md`.
- **Amended (2026-10-22, Vercel port).** The case this decision anticipated happened: `esbuild` stopped being a transitive dependency when `@astrojs/cloudflare` and `wrangler` left, so `npx esbuild` (the `sync.yml` bundling step, the CONNECT_DAY steps) started downloading an unpinned copy from the registry at run time. The lead added `esbuild` 0.28.2 as an exact-pinned devDependency (the lockfile gained only `esbuild` and its optional platform packages, no removals), so `npx esbuild` now resolves the locked copy in CI and on the owner's PC.

## D-096 Browser tests (Playwright and axe) and local PostgreSQL tooling

- **Context.** D-075 and D-051 asked for these downloads; the owner approved both on 2026-10-22 (D-076).
- **Decision.** **Downloads (recorded):** `@playwright/test` 1.64.1 and `@axe-core/playwright` 4.13.0 as exact-pinned devDependencies (within the 7-day age rule); Chromium 1248 only, about 719 MB on disk, in `%LOCALAPPDATA%\ms-playwright`; PostgreSQL 17.11 portable Windows zip from EnterpriseDB, 381,531,864 bytes (364 MB), about 1.0 GB extracted, in `tools/pg/` (git-ignored), SHA-256 `80379b2c...df8f82f` as received (full value in the tooling notes), licence PostgreSQL License, no installer or service. **e2e suite:** `tests/e2e/*.spec.ts` run by `npm run e2e` through the heavy lock after a build; `astro preview` on port 4399, stopped at the end; two projects `mobile-360` and `mobile-390`; traces, screenshots and videos off; stubs for Turnstile and the lead and event endpoints, and a test asserts no request leaves for another host; forms specs (hydration, inline errors and focus, honeypot, spam-check timing, full send, 503 fallback) and `pages.spec.ts` (no horizontal scroll, zero critical or serious axe violations, WCAG 2 A and AA tags). `/request/` was added. **Local PostgreSQL:** `node scripts/pg-local.mjs <init|start|stop|status|reset|apply|check|all>` (port 54329, trust auth on 127.0.0.1, always stop when done); `supabase/local/roles.sql` is local only and reproduces Supabase's default grants; `tests/supabase/local-pg.test.mjs` is skipped unless the server is up. **Findings:** S-1 (real bug, fixed): migrations revoked default privileges from `public, anon, authenticated` only, so `service_role` kept DELETE, TRUNCATE, REFERENCES and TRIGGER; fixed by adding `service_role` to the `revoke all` lists of 0001 and 0002 . E-1 (real, open, not fixed): on `/contact/` and `/alerts/` a first tap on Send as the very first touch is lost, probably because the spam-check box swaps and the click misses the button; the test is marked `test.fail` until fixed (owner: Forms worker, `LeadForm.tsx`, `TurnstileWidget.tsx`).
- **Consequences.** C-20 (no real-browser test) is closed for the six form pages and four content pages; the REST-level anon check (`scripts/anon-harness.mjs`, OT-03) still needs the dev project.
- **Amends.** D-051 and D-075 (both approved and done).
- **Status.** adopted.
- **Sources.** `docs/m1/tooling-notes.md`; `docs/m2/admin2-notes.md` (the local run); D-051, D-075, D-076.

## D-097 Hosting: Vercel (supersedes D-001)

- **Context.** Owner decision of 2026-10-22: host on Vercel instead of Cloudflare Workers. The owner was told, from the vendor's terms (VF-V2, `docs/m3/vercel-facts.md`), that the Hobby plan is for "personal or non-commercial use" only, and that a site that advertises paid services and sells sponsor slots is commercial, so the live site needs Pro (USD 20 a month per seat, VF-V3). D-001's Cloudflare Workers plan (Free plan, `@astrojs/cloudflare`, `wrangler`) was never deployed: the deploy step was a stub, so nothing has to be migrated off Cloudflare.
- **Decision.** Astro 7 with `@astrojs/vercel` (exact pin chosen by the lead under the 7-day rule; 11.0.14 was the newest eligible on 2026-10-22, VF-V1). Prerender every public content page; `prerender = false` only for the lead and event endpoints, health, placements and beacon, admin API, `/go/*` and webhooks. Node 24.x (supported by Vercel, VF-V1). Functions run in `bom1` (Mumbai, same region as the Supabase projects, VF-V6), set in the Vercel project settings or the Vercel configuration file. Headers (CSP with build-time hashes, HSTS, noindex on `*.vercel.app` and other non-canonical hosts, `/_astro` immutable cache) and the archive redirects are written as routes into `.vercel/output/config.json` (Build Output API) by `scripts/finalize-headers.ts` after the build, not into `vercel.json`, because the CSP hashes are known only after the build (`docs/m3/port-B-notes.md`); the `_headers` and `_redirects` files are gone and no `trailingSlash` setting is used (it would also redirect POSTs to `/api/*`). Environment variables are set by the owner in the Vercel dashboard (Production and Preview scopes) and read from `process.env`; the names that change are listed in `docs/SECRETS.md`. Deploys come from `.github/workflows/deploy.yml` only: the strict build runs on a GitHub runner and the finished output is uploaded with `vercel deploy --prebuilt --prod` (not `vercel pull` + `vercel build`, because `vercel pull` would copy the Production secrets into the build job, D-005, D-027); the Vercel Git integration must not deploy production (owner disconnects it or sets Ignored Build Step to `exit 0`); the deploy credentials are the GitHub secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, read in the last step only (`docs/m3/vercel-deploy-notes.md`). Private previews use `.github/workflows/preview.yml` (off unless `PREVIEW_ENABLED` is `true`, non-strict, dev values, no `--prod`). Runtime secrets live only in the Vercel project settings; public build values are GitHub repository variables. Previews are Vercel preview deployments protected by Vercel Authentication (free on all plans, VF-V2); production stays public. **Kept on Cloudflare:** Turnstile (free, works from any host; the hostname check lists the Vercel and real domains), Cloudflare Web Analytics (needs the real domain; unverified on `vercel.app`), Email Routing for inbound mail (needs Cloudflare nameservers for the domain), and optionally DNS. **Not kept:** Workers, Workers Static Assets, Workers Cron Triggers, the Rate Limiting binding, `wrangler`, `workers.dev`, Workers Builds.
- **Consequences.**
  - **Pro is required for the live commercial site.** Buying it is the owner's own action and needs the owner's approval (CLAUDE.md "Ask first"). Until then Hobby may be used only for the non-public technical preview; the Hobby terms forbid commercial use, so no live launch on Hobby. Pro credit amount and exact overage rates not fully verified (VF-V3).
  - **Cron.** Hobby allows one run a day at best; Pro allows per-minute (VF-V4). So the 6-hourly YouTube sync stays a GitHub Actions `schedule:` (`sync.yml`, needs no Vercel plan feature). The Worker `scheduled()` entry is deleted; its replacement `scripts/sync-worker/vercel-cron.ts` (GET, `Authorization: Bearer` with `CRON_SECRET`) is parked outside `src`, and `vercel.json` has no `crons`, so nothing runs until the owner says yes, Pro is active and the YouTube-API legal switch is on (D-085; activation steps in `docs/m3/vercel-deploy-notes.md`).
  - **No 410.** Vercel redirects allow 301, 302, 303, 307 and 308 only (VF-V5). D-080's neutral-page default is unchanged; a true 410 would need an on-demand route via a rewrite.
  - **Limits.** Header, redirect and rewrite rules together count toward 2,048 routes per deployment (VF-V5), so the archive redirects share that budget with the headers; function request and response body cap 4.5 MB (the lead form is far below it); function default duration 300 s; no upper limit on build output files, build time (45 minutes) is the constraint, and the 10,000 warn / 14,000 fail file budget (D-009) stays as a soft guard.
  - **Rate limits.** The Workers Rate Limiting binding is gone; the database counters and global caps (D-044) stay. A per-IP edge limiter would need Vercel WAF rules (not verified, not adopted).
  - **Client IP.** Handlers must read the Vercel forwarded-IP header instead of `cf-connecting-ip`; the code owners handle it (see `docs/m3/port-E-notes.md`).
  - **Env names change** (see `docs/SECRETS.md`): `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` leave; `CRON_SECRET` (Vercel sends it as a bearer token to cron paths, VF-V4) and the Vercel deploy credentials replace them where the workflow needs them.
  - **Domain.** The `.in` domain is connected in the Vercel dashboard; the DNS records are set by the owner at the registrar. Domain steps in Vercel were not verified (VF-V8): Claude gives the owner only the steps the dashboard itself shows.
  - **Windows 10.** G0 proved wrangler and workerd locally; that proof no longer matters for the host. Building runs on Linux in Vercel or GitHub Actions; running `vercel build` on this PC is unverified (VF-V7).
  - **Creating the project (2026-10-23, VF-V10).** The dashboard import screen can only create a project by pressing Deploy, which also starts a first production build of `main` on Vercel's machines on a public address; that would bypass the strict build (D-008). The project `power-smash` was therefore created from the locked CLI (`vercel project create`), with no repository connected: the Git integration cannot publish, and the `vercel.json` `git.deploymentEnabled: false` switch is a second guard rather than the only one. Settings seen on the new project: Node 24.x, Vercel Authentication on, Fluid compute on, region iad1, set to bom1 on 2026-10-23 with the owner's yes (VERCEL_ORG_ID and VERCEL_PROJECT_ID stored as GitHub secrets the same day; VERCEL_TOKEN still the owner's).
  - **Incident of 2026-10-23: the first preview was a public production deployment (VF-V11).** The first Preview run deployed without `--prod`, yet Vercel made it the production deployment, and Standard Protection leaves the production address public, so `power-smash-nu.vercel.app` served the made-up site (noindex, no real data, nothing connected) without a login for about six minutes (deployed 10:17 UTC, protection changed 10:22 UTC). Contained the same day, with the owner's yes, by setting Vercel Authentication to **All Deployments** through the CLI (`ssoProtection.deploymentType = all`), then verified from outside. Lasting changes: `preview.yml` passes `--target=preview` and refuses to upload unless the project reports `all` (fail closed); the G1 list says to relax the level when the site goes live; PREVIEW.md and OT-02 say `All Deployments`. My earlier statement that a run without `--prod` could not reach a public address was wrong.
  - **Known advisories (`npm audit`, first 2026-10-22, re-checked 2026-10-29: 9 entries from 4 root causes, none in the built server function or the static pages; after the astro-stack update, PR #12, 7 entries remain, all from chains 1 and 2).** The 2026-10-29 build's only function, `.vercel/output/functions/_render.func`, bundles @oslojs, @vercel/functions, clsx, cookie, devalue, html-escaper, jose, piccolore and zod 4.6.7 (checked; the word "undici" appears there only inside the bot-filter user-agent list). Version facts below marked (researched) come from registry reads on 2026-10-29.
    1. `@astrojs/vercel` 11.0.14 -> `@vercel/routing-utils` 6.6.0 -> `path-to-regexp` 6.1.0 (GHSA-9wv6-86v2-598j, a backtracking regular expression that matters when an attacker controls the route patterns). Build step only, on route patterns we write; every generated route regex has at most one parameter per path segment. No fix exists (researched): routing-utils up to 6.6.1 (2026-10-28) and the adapter up to 11.0.17 still resolve 6.1.0. The `npm audit fix --force` downgrade to adapter 8.0.4 (older, breaking) is not adopted, and no override (it would change the route regex output). If a redirect with two parameters in one path segment is ever added, re-check the generated regex. Take the adapter or routing-utils update once a release without the chain is eligible under the 7-day rule.
    2. `@vercel/functions` 3.10.1 -> `@vercel/oidc` 4.0.1 -> `@vercel/cli-config` 0.3.1 -> a nested `zod` 4.1.11 (GHSA-mrhx-c7xc-m3w5). We import only `waitUntil` from the root entry (`src/lib/after-response.ts`); the `./oidc` subpath that loads cli-config is never imported, and cli-config parses only the Vercel CLI's local config files. Every `@vercel/functions` up to 3.10.4 still ends at zod 4.1.11 (researched). Accepted; no override (it would be the first `overrides` entry and needs the owner's decision and its own D-number). Re-check when cli-config pins zod >= 4.6.6.
    3. `astro` 7.3.8 -> `unifont` 0.7.5 -> a nested `undici` 8.11.2 (8 advisories). Build and dev process only, not shipped; no fonts API providers are configured. Cleared 2026-10-29 by the astro-stack update (Dependabot PR #12: astro 7.4.2, @astrojs/vercel 11.0.16, @astrojs/react 7.1.1, @astrojs/check 0.9.12; the lockfile now has unifont 1.0.3 and undici 8.12.3), verified locally before merging (type check, unit tests, build, phone browser tests, JS budget, privacy scan).
    4. `@astrojs/check` -> `@astrojs/language-server` -> `volar-service-yaml` -> `yaml-language-server` -> `ajv` 8.20.0 -> `fast-uri` 3.1.8 (4 moderate and low). `astro check` tooling only. Cleared 2026-10-29: the same lockfile update (PR #12) moved it to 3.1.9 (inside ajv's `^3.0.1`, published 2026-10-19), so the separate lockfile-only PR #10 was closed as superseded.
    **The deploy CLI has its own tree** (`ci/vercel-cli`, `vercel` 69.2.0 since 2026-12-24, Dependabot #59, re-audited from the lock file: 36 advisories, 1 critical, in `tar`, the same as 69.1.0 from 2026-12-23, against 38 and 2 for 65.2.0 that day; 65.2.0 from 2026-10-30, Dependabot #23; earlier 64.5.0 (#6) and 64.2.0; review fix-infra 3; the advisory count below was re-checked after each bump and is unchanged): `npm audit` there shows 33 advisories (1 critical, in `tar`). They sit in the CLI's own dependencies, which already resolved live through `npx` before this lockfile existed; the CLI runs only in the deploy and preview workflows and the owner's secrets loader, on our own build output, and never on untrusted archives. Re-checked 2026-10-29 (researched): no released `vercel` (up to 65.7.0) drops the flagged pins (zod 4.1.11, undici 5.29.0 and smol-toml 1.5.2 are pinned exactly), and Dependabot PR #6 (64.5.0) leaves every flagged package unchanged, so it is a currency update, not a security fix (merging it also needs `VERCEL_CLI_VERSION` in `scripts/load-secrets.mjs` and the version notes updated). No overrides. Dependabot watches that folder, and each update is read before merging.
- **Status.** adopted (owner decision); Pro purchase proposed - needs owner approval.
- **Sources.** `docs/m3/vercel-facts.md` (research of 2026-10-22), `docs/m3/vercel-port-inventory.md`, D-001, D-008, D-009.

## D-098 Archive tournament pages (M2c-3)

- **Context.** BUILD_PLAN M2c-3 and spec 7.7 ("Past" view): tournaments read from YouTube titles had no page (`TOURNAMENT_PAGES_BUILT = false`), while the owner-entered list already used `/tournaments/<slug>/`. The Fan4ever parity audit (`docs/m4/fan4ever-parity-audit.md`) listed these pages as buildable now. Two weaknesses were found on the way: the model let a public tournament with no source flag qualify with one full match (D-013 says three), and an archive slug could equal an owner-entered slug (only partly reserved words were guarded).
- **Decision.**
  - One route, two sources: `src/pages/tournaments/[slug].astro` only dispatches to `OwnerTournamentPage.astro` (the owner markup, moved unchanged) or `ArchiveTournamentPage.astro`. `tournamentRoutes()` joins the two lists and stops the build on any address clash.
  - Eligibility (D-013, D-018): a tournament gets a page when it is `public` (Tamil Nadu), has at least one full match, and either the source flag `page_eligible` is true (SQL: 3 or more matches, or promoted) or, with no flag, it has 3 or more FULL matches. `page_eligible = false` never qualifies. A match links to its tournament only when that tournament has a page.
  - The page lists FULL matches only, grouped by category (CATEGORY_LABELS order) then round (Final first, ROUND_ORDER); the visible count is the number of full matches, so it reveals nothing about protected matches (D-012). Raw titles unmodified, parsed details labelled "by Power Smash", "Most viewed on YouTube" is a plain sort by each video's own count with no totals (D-016, D-077). SportsEvent JSON-LD when the start date is known. No sponsor slot yet.
  - Addresses: one reserved set `RESERVED_TOURNAMENT_SLUGS` (submit, page, index) shared by both lists; owner-entered slugs are taken first, so a fresh archive slug steps aside (`-2`) and a stored archive slug that is reserved, malformed or an owner slug gets a new address and is counted (`dropped.tournamentSlugConflicts`, the build warns). The tournaments sitemap fails on a duplicate instead of dropping one. Redirects may point at archive and owner tournament pages.
  - `/tournaments/` gains a "From our videos" section (archive tournaments with their number of match videos, spec 7.6), with the sample-data notice, outside the owner filters.
- **Consequences.** Everything stays unpublished: `features.archivePages` is still false and the strict build keeps refusing the fictional seed (ArchiveSeedNotice). Owner-entered and archive tournaments stay separate records; joining them, and whether minimal matches should count towards the threshold, are owner questions 17 and 18 below. Tests: `tests/archive/tournament-pages.test.ts`; the existing tournament guard now reads the moved owner page and the route file.

## D-099 Products table and the owner's price saves (amends D-091)

- **Context.** D-091 put a Prices screen in the admin, but the database had no products table and no `admin_save_product`, so every save failed closed with a generic error. The proposal named a "0009" migration; 0009 and 0010 were used since (archive purge, retention).
- **Decision.**
  - Migration `0011_products.sql`: `public.products` (one row per product the owner has edited, keyed by the slug in `src/content/products.ts`; NO seed rows), `api.public_products` (visible products only, 8 explicit columns, no inclusions) and `public.admin_save_product(p_actor, p_slug, p_record, p_reason)`.
  - Money rules in the database as well as in the app (D-020, D-021): integer paise; `price_paise`, `gst_inclusive` and `delivery_days` have no default; a visible fixed or starting-from product needs a price; a visible quote product without a price needs the approved "On quote" wording. The RPC refuses unknown or missing fields and any value of the wrong type (never coerced), is owner-only (`app.require_owner`), audits prices, visibility and the names of the changed fields only (no free text), and marks the site dirty. House rules: RLS on with no policies, everything revoked, the service role reads only.
  - The admin store lays the stored rows over the content baseline and compares a save against the STORED row (a second identical save is "nothing to change"; the audit shows the real old price). It checks the input before any network call. Database refusals that start with `INVALID:` or `FORBIDDEN:` come back as those plain codes instead of a generic error.
  - The public pages still read `src/content/products.ts`. Reading `api.public_products` in the build is a later slice, and switching a real build to database prices changes what visitors see, so it needs the owner's yes. Inclusions stay in the content file (their availableFrom markers are not stored).
- **Consequences.** Saving a price works once the migration is applied to the owner's Supabase project. No price is set by Claude (OT-20). Tests: `tests/supabase/products-view.test.ts`, `supabase/checks/0011_assertions.sql` (run on the local PostgreSQL), the updated admin store tests.

## D-100 Adult player profile: district, academy and bio from the admin

- **Context.** Spec 7.5 shows a player's district and academy, and the Fan4ever parity audit (row 21) found no way for the owner to fill them: `players.district` and `players.bio` existed (0004) and the 0005 guard emptied them for protected players, but the admin had only confirm-adult, rename, split and merge, and there was no `academy` column at all (the archive types already had one). An academies table is Phase 2; plain text is enough now.
- **Decision.**
  - Migration `0012_player_profile.sql`: `players.academy` (text, up to 120 characters); `players_protected_rules` re-created under the same name with `academy is null` added; `app.players_guard()` copied from 0005 unchanged plus `new.academy := null` (so a demotion empties it too); `api.public_players` re-created with `academy` appended last (the existing columns and their order unchanged); and `public.admin_update_player_profile(p_actor, p_player, p_district, p_academy, p_bio, p_reason)`.
  - The RPC is owner-only (`app.require_owner`), needs a reason, refuses any player who is not `adult_confirmed` with a plain `INVALID:` reason (never empties silently), limits district 60, academy 120 and bio 600 characters after trimming, refuses control characters (the bio may hold line breaks), treats empty text as "not stated" (null), writes nothing and audits nothing when nothing changed, locks `manual_override.district` so the sync never overwrites the owner's district, audits the NAMES of the changed fields only (never the text) and marks the site dirty (not urgent).
  - One rule module, `src/lib/admin/player-profile.ts`, is shared by both stores and the Players screen; the request schema has looser bounds and the rule gives the exact ones. Both stores refuse a protected player before any write (the Supabase store never calls the RPC for one) and return no profile for them. The Players screen shows a Profile button for adults only; others see one plain line instead.
  - Public side: the Supabase provider reads `academy`, and like `district` passes academy and bio on only for indexable rows; the player page shows the bio as plain text with line breaks kept, on full adult profiles only (minimal pages never get it). The fictional seed gives one adult a sample bio.
- **Consequences.** Nothing visible changes until the migration is applied and the archive is published (`features.archivePages` is still false). Owner questions: is the academy and the bio shown publicly on adult profiles (built: yes), and is the bio written only by the owner, not by players (built: yes; there are no player accounts). Tests: `tests/admin/player-profile.test.ts`, `supabase/checks/0012_assertions.sql` (local PostgreSQL), the admin browser test "Player profile", and the view-column tests now read the LATEST definition of each `api` view.

## D-101 The /live pin and past streams from the admin

- **Context.** Spec 7.13 and BUILD_PLAN M3-5: /live shows a stream the owner pins and an optional list of older streams. Until now both lived in `src/content/live.ts`, so pinning a stream meant editing code, and the owner works from a phone (Fan4ever parity audit row 34). The automatic live-status check (RSS plus `videos.list`) stays blocked on the YouTube-API switch, OT-04, OT-16 and Vercel Pro.
- **Decision.**
  - Migration `0013_live_pin.sql`: `public.live_settings` (exactly one row, `id = 1`, seeded with nothing pinned), `public.live_past_streams` (at most 20 rows: video id, the title exactly as on YouTube (D-016), an optional date, the owner's order), the views `api.public_live_settings` (`pinned_video_id`) and `api.public_live_past_streams` (`video_id, title, streamed_on, position`), and `public.admin_save_live(p_actor, p_pinned, p_past, p_reason)`.
  - The RPC is owner-only (`app.require_owner`), needs a reason, saves the pin and the whole list at once, and refuses anything else: a value that is not an 11-character video id, more than 20 streams, the same stream twice, unknown or missing fields, a title that is empty, longer than 100 characters or holds a control character, a date that is not a real YYYY-MM-DD date. Nothing is coerced. An unchanged save writes and audits nothing. The audit holds the old and new pinned ids (public), the stream counts and the names of the changed parts (`pinned`, `past`), never a title. It marks the site dirty (not urgent; "Publish now" sets urgent, as for every other edit). House rules as before: RLS on, no policies, everything revoked, the service role reads only.
  - One rule module, `src/lib/live/rules.ts`, shared by the content file, both admin stores, the admin Live screen and the build. The owner pastes a YouTube link (watch, youtu.be, live, shorts or embed address on YouTube's own hosts) or a bare id; only the id is stored. A link to any other host is refused.
  - Admin: `live.get` and `live.save` (owner-only, aal2) and a Live page screen under More (pin, clear, add, remove and reorder past streams, a confirm step). Both stores check the edit before any write; the Supabase store makes no network call for a refused form.
  - Build: `/live` reads through `src/lib/live/source.ts`. The DEFAULT is still `src/content/live.ts`. The database is read only when the build variable `PS_LIVE_SOURCE` is exactly `supabase` and the project address and publishable key are set, through the two `api` views with the publishable key. A failed or malformed read fails the build; it never shows a stale or an empty pin. Whether the player itself is shown still depends only on `features.youtubeEmbeds`. `deploy.yml` hands the strict build the repository variables `PS_LIVE_SOURCE` and `PS_ARCHIVE_SOURCE` (both unset today, so nothing changes). Until the switch is on, the admin Live screen says that saves are not on the site yet (`LIVE_SWITCH_NOTE`; remove it in the change that switches the source on).
  - Text rules match PostgreSQL: a title's length is counted in characters (code points, so an emoji is one), and the control-character check also refuses C1 controls and the Unicode line and paragraph separators.
- **Consequences.** Nothing visible changes yet. Pinning from the admin reaches the site only after migration 0013 is applied to the owner's Supabase project and `PS_LIVE_SOURCE=supabase` is set for the real build. That changes what visitors see, so it needs the owner's yes. A pin reaches visitors at the next deploy, not instantly: the site is static, and deploys are still off (`DEPLOY_ENABLED`). The anon harness covers the two tables (denied) and the two views (select only) once the migration is on the dev project. Tests: `tests/admin/live.test.ts`, `tests/supabase/live-view.test.ts`, `tests/site/live.test.ts`, `supabase/checks/0013_assertions.sql` (local PostgreSQL), and the admin browser test "Live page pin".

## D-102 Tournament details from the admin

- **Context.** The admin could only Approve, Hide or Reject a tournament (`admin_decide_tournament`, 0008). Correcting a name, venue or dates, or marking a tournament featured or covered, needed the SQL editor, and the owner works from a phone. This is the Fan4ever parity audit, rows 6 and 8, and spec 7.6 (featured ribbon). The columns already existed (0004) and `api.public_tournaments` (0006) already shows them.
- **Decision.**
  - Migration `0014_tournament_edit.sql` adds one function, `public.admin_update_tournament(p_actor, p_id, p_record, p_reason)`. It is owner-only (`app.require_owner`), needs a reason, takes the whole record (exactly 11 keys, none coerced) and refuses a suppressed tournament (D-014). It changes no table.
  - Editable: name (2 to 120 characters), level (the nine levels or not stated), city and district (up to 60), venue (up to 160), first and last day (real dates, last not before first), categories (the nine codes, stored once each in a fixed order), featured with a "featured until" date (turning featuring on or changing the date needs today or later in India time; an unchanged featuring that has ended does not block other edits; not featured = no date), and "covered by Power Smash". Text is trimmed and empty means "not stated". No control characters; lengths are counted in characters, as PostgreSQL counts them.
  - Not editable here, on purpose: region and visibility (Approve / Hide / Reject decide those, D-018), the edition year and series key (the identity key, PC-11), the address (slug), the organizer's contact and registration link (consent, D-028, D-029), age groups and the minor signal (from the videos, D-012).
  - The sync never overwrites the owner. It only appends categories it sees in new videos and fills an EMPTY district. The edited name, level, city and district are locked in `manual_override`, which the existing `tournaments_guard` honours (0005); the function sets `app.override_bypass` for its own update only. Stored categories are compared in the fixed order, so the same set after a sync append is not a "change".
  - The save carries the details as the form showed them (`p_expected`). If the row changed since (the sync appended a category or filled the district, or another tab saved), the save is refused with STALE, checked under the row lock, instead of silently undoing that change; the owner reopens the form.
  - An unchanged save writes and audits nothing. The audit holds the names of the changed fields and the featured switch, never the name, place or venue text. It marks the site dirty (not urgent).
  - One rule module, `src/lib/admin/tournament-edit.ts`, is shared by the request schema, both stores and the screen; the date check uses an injected clock (`todayIst`). Admin actions: `tournaments.approved`, `tournaments.details` (owner reads) and `tournaments.update` (owner write). The Tournaments screen gains an "Approved" tab (with a Shown / Listed only / Hidden badge, and "Show again" for a hidden one) and a "Details" form on every tournament. The confirm step lists the fields that change; dates are typed as YYYY-MM-DD text so a half-typed date is caught rather than silently cleared. Featuring stays free and owner-set; paid featuring is Phase 2 (D-020, D-021: no price anywhere).
- **Consequences.** Edits are stored once 0014 is applied to the owner's Supabase project. They are not on the site yet, and the screen says so (`TOURNAMENT_SWITCH_NOTE`): name, level, place and dates reach visitors only through the archive tournament pages, which are unpublished (`features.archivePages` is false, the build reads the database only with `PS_ARCHIVE_SOURCE=supabase`, and the strict build refuses the sample archive). "Covered by Power Smash" and the venue are not read by any public page yet (the archive model drops them). "Featured" is shown on /tournaments/ since D-104. The owner-entered list in `src/content/tournaments.ts` is not changed by this. Tests: `tests/admin/tournament-edit.test.ts`, `supabase/checks/0014_assertions.sql` (local PostgreSQL, including that a sync write cannot overwrite a locked field but can still append a category), and the admin browser test "Tournament details".

## D-103 Organizer submissions added to the tournament list by the owner

- **Context.** The form on /tournaments/submit/ stores a lead of kind `tournament_submission`. The lead contract said "M3 turns it into a tournament record", but nothing did, so the admin's "Submitted by organizers" tab never had a real entry (Fan4ever parity audit row 5).
- **Decision.**
  - **The owner adds a submission; the public form never does.** On a tournament-listing enquiry in the admin Inbox, "Tournament list" shows a preview and "Add to the tournament list" creates the candidate. A deviation from an automatic conversion, for three reasons: an anonymous visitor cannot create tournament rows (spam stays an enquiry); the public lead endpoint and its tests stay unchanged; and the owner sees what is created.
  - Migration `0015_submitted_tournaments.sql`: `public.tournament_submissions` (tournament id, lead id, who and when; ids only; RLS on, no policies, the service role reads only; the lead may be removed by retention and the link then keeps `lead_id` null) and `public.admin_add_submitted_tournament(p_actor, p_lead, p_record, p_reason)`. That function is owner-only and needs a reason; it accepts tournament_submission leads only, once each, and refuses a taken or reserved address, a name and year already in the list, and every field the tournament edit (D-102) refuses. It inserts a tournament with `source 'submitted'`, `status 'pending'`, `visibility 'hidden'`, links it and audits the ids and the address.
  - **No contact detail is copied.** The organizer's name, phone and email stay on the lead and under its retention rules (0010); `tournament_private` is not written. Showing an organizer publicly still needs the D-015 click-to-chat proof and the D-029 consent steps, a later slice.
  - Only the tournament's own details are taken: name, dates, city, district, venue. The edition year is the first day's year. The address and series key come from the parser's helpers (`tournamentSlug`, `makeSeriesKey`, now exported). The region is `tamil_nadu` only when the district (or, with no district, the city) is a Tamil Nadu district, informal spellings included; otherwise `unknown`, never `international` (D-018). A field the rules refuse is left empty and named in the preview; only an unusable name (or one with no Latin letters, so no address) stops it. Free-text categories, age groups, fees, links and the poster link are not taken: categories take the nine codes only (the owner ticks them with "Details", D-102), the poster stays a link (D-035), and links need the D-015 checks.
  - One rule module, `src/lib/admin/submission-candidate.ts`, is shared by both stores. The Supabase store reads only the tournament fields of the lead (`payload->>` aliases), never a contact column. The store computes the record from the stored lead, never from the browser. Admin actions: `tournaments.previewSubmission` (owner read) and `tournaments.addSubmission` (owner write). The preview admin has a fictional submission (PS-2026-DEMK04).
- **Consequences.** A submission reaches the Submitted tab once 0015 is applied and the owner adds it; approving it is the existing checklist and `admin_decide_tournament`. Owner questions: whether submissions should later be added automatically (built: no, the owner adds them); and what to do with an unknown region (built: approved, it stays off the site, because places outside Tamil Nadu are shown only when `non_tn_tournament_pages` is on, and even then get no tournament page; changing the region needs a later admin field, D-018). A fresh submission has no match videos, so approving it gives no tournament page until videos are added (D-013, D-098); the Approve text says so. Long names get an address clipped to 96 characters, as the sync does; the store asks the database about exactly the addresses the rule will try. Filming permission (D-019, audit row 7) is still not built. Tests: `tests/admin/submission-candidate.test.ts`, `supabase/checks/0015_assertions.sql` (local PostgreSQL), and the admin browser test "Organizer submission to the tournament list".

## D-104 Featured tournaments from the database on /tournaments/

- **Context.** D-102 let the owner mark a tournament featured until a date in the admin, but no page read it: the archive model dropped `is_featured` and `featured_until` (review of PR #18, audit row 8). The hand-written list in `src/content/tournaments.ts` already had its own Featured group with a ribbon (spec 7.6).
- **Decision.**
  - The Supabase provider passes `is_featured` and `featured_until` on; the model collects `featured`, every VISIBLE pinned tournament, not only those with a page: an approved organizer submission (D-103) has no match videos yet. A hidden tournament is never shown, even pinned (D-018, D-014: the SQL view already releases only visible ones).
  - Which pins show is decided on the page with today's India date (`src/lib/archive/featured.ts`, the same rule as the hand-written list): pinned, not over yet, and the "featured until" day not passed; soonest first.
  - They join the hand-written Featured group under Upcoming with the same ribbon (`FeaturedTournamentCard.astro`), carry the same filter keys, link to the tournament's own page only when one exists, and carry the sample-data notice like every archive section (so the strict build refuses them on sample data, D-034, D-065).
- **Consequences.** Nothing changes on a real build yet: the pins come from the database only when `PS_ARCHIVE_SOURCE=supabase`, which needs the owner's yes, and the sample data pins nothing. The admin note says so. Verified by a one-off local build with two temporarily pinned sample tournaments (one with a page, one without), viewed at phone width; the sample data was restored. Tests: `tests/archive/featured.test.ts`, `tests/archive/supabase-provider.test.ts`.

## D-105 Filming-permission record (the safe default of D-019)

- **Context.** D-019 (still "proposed": the owner approves it and a lawyer reviews the templates) asks for a permission record per event and says monetised coverage, a live stream or a "Covered by Power Smash" badge needs `granted`, with the admin warning and showing the gap (Fan4ever parity audit row 7). Nothing stored it; the coverage and video forms only ask yes, no or unsure. CLAUDE.md "ask first" says to build the safe default for a legal question and then ask.
- **Decision.**
  - Migration `0016_filming_permission.sql`: `public.tournament_permissions`, one row per tournament the owner has recorded. It holds the status (unknown, requested, granted, refused, not_required), who granted it (name and role), the date, the scope (filming; YouTube publishing and monetisation; live stream; sponsor overlays), whether an exclusive media partner is present, and a reference to where the proof is kept (text only, no file). **No row = unknown: fail closed.** Nothing is backfilled, so every existing tournament starts unknown, as D-019 says. A table check makes `granted` complete: who, role, date and filming.
  - **Private:** the granting person's name is personal data (D-029). RLS is on with no policies, everything is revoked, the service role reads only, no `api` view reads it (the check proves it), and deleting a tournament removes its row.
  - `public.admin_set_filming_permission(p_actor, p_tournament, p_record, p_reason)` is the one write path: owner-only, needs a reason, exactly 10 fields, never coerced, a date not in the future (India time). An unchanged save writes nothing. The audit holds the old and new status, the scope and the names of the changed fields; never the person's name, role or the proof reference.
  - One rule module, `src/lib/admin/filming-permission.ts`, is shared by the schema, both stores and the screen: `validatePermission`, `permissionAllows` (fail closed: only `granted` with that scope allows coverage, a live stream or sponsor overlays) and `coverageGap`.
  - Admin: `tournaments.permission` (owner read) and `tournaments.setPermission` (owner write). Each approved tournament shows "Filming permission: <status>" and has a "Filming permission" panel. A tournament marked "Power Smash films this" without `granted` shows the gap on its card and in Details. That is the warning D-019 asks for; it does not block the tick.
- **Consequences.** Nothing reaches the site. Not built yet, and owner and lawyer questions: whether the gap should BLOCK the covered tick or a publish instead of warning (built: warns); the /live pin is not tied to a tournament, so a live stream cannot be checked against a record yet; the coverage agreement template and the submit-video licence flow of D-019 wait for the lawyer. Tests: `tests/admin/filming-permission.test.ts`, `supabase/checks/0016_assertions.sql` (local PostgreSQL) and the admin browser test "Filming permission".

## D-106 The website domain: www.elitetournaments.in (amends D-023)

- **Context.** D-023 planned to buy `powersmash.in`. On 2026-10-23 the Vercel project was found to have `www.elitetournaments.in` and one more domain attached, and on 2026-10-30 both `https://elitetournaments.in/` and `https://www.elitetournaments.in/` answered from this Vercel project (the Vercel login, HTTP 302), so the domain is registered and already points at the project. The repository has no record of who registered it, with which registrar, its .IN KYC status or its renewal date.
- **Decision (owner, 2026-10-30).** The public website is **www.elitetournaments.in**. The `www` address is the main one; `elitetournaments.in` redirects to it. `powersmash.in` is not bought (D-023 is replaced on this point).
- **Consequences.**
  - No code changes: the site address comes only from the build variable `PUBLIC_SITE_URL` (`https://www.elitetournaments.in` at release), and the canonical links, sitemaps, QR posters and share links follow it.
  - Owner checks (OT-07, rewritten): the registrant name matches the entity from OT-05, the .IN KYC shows verified (an unverified .IN domain is switched off), the registrar lock and two-step sign-in are on, the renewal date is noted, and which service hosts the DNS. In Vercel, `www` is set as the main address and the bare domain redirects to it.
  - Email: the planned addresses become `hello@elitetournaments.in` and the grievance address on the same domain (D-022), and the Resend sending subdomain `mail.elitetournaments.in` (OT-40). Free Cloudflare Email Routing needs the DNS on Cloudflare; whether to move the DNS is the owner's choice, asked before any change.
  - Until G1 the domain stays behind the Vercel login like every other address of the project (Deployment Protection: All Deployments).
  - Older notes that name `powersmash.in` (BUILD_PLAN, SPEC_AUDIT, VERIFIED_FACTS, the Resend step) are historical; this record replaces them.
- **Status.** adopted (owner decision 2026-10-30).

## D-107 The first public release leaves the video archive out

- **Context.** The strict release build refuses every archive page (players, matches, tournament pages made from videos, the "From our videos" and featured-from-database sections) while `features.archivePages` is off (`ArchiveSeedNotice`, D-034, D-065). That switch waits for the owner and the lawyer to approve the protected-player rules (D-012), a G2 item, so G1 could not be released with the archive in it.
- **Decision (owner, 2026-10-30).** G1 leaves the archive out; it comes back at G2 when `features.archivePages` is turned on, with no code change.
  - One switch, `src/lib/archive/in-build.ts` `archiveInBuild()`: the strict release build (`PS_STRICT=1`, the only build `deploy.yml` runs) carries the archive only when `features.archivePages` is true. Every other build (developer, private preview, CI, tests) keeps the sample archive with its notice, so it can still be built and tested.
  - When it says no: `loadPublicArchive()` returns an empty archive without reading the provider, so no player, match or archive-tournament page is generated and the tournaments page shows no archive section or link; the sitemaps list neither the archive lists nor the archive sitemaps; `write-archive-redirects.mjs` writes no rules; and `scripts/prune-archive.mjs` (run after `astro build` in both build scripts, a no-op otherwise) removes the files Astro writes for the archive's fixed routes (`ARCHIVE_OUTPUT_PATHS`: the match and player lists, `/matches/gone/`, the search index and the archive sitemaps). The menu and robots.txt already followed the switch.
  - Owner-entered tournaments (`src/content/tournaments.ts`) are not archive and are always built.
- **Consequences.** Checked with a release-settings build (`PS_STRICT=1 node scripts/build.mjs`): 25 pages instead of 78, no archive file, 0 archive redirect routes, no archive notice, and the owner-input count fell from 164 markers on 77 pages to 111 on 24 pages (all owner content); the link and hidden-section tests pass on that output. The normal build is unchanged. Tests: `tests/archive/in-build.test.ts`.

## D-108 Organizer and scorer accounts (amends D-006, D-007)

- **Context.** The owner asked to turn Power Smash into a full tournament platform (the 24-module brief) and to start that work now, before G1 (this answers the "starting Phase 2 or 3" ask-first item for this scope). Today only the owner can sign in (D-006 sign-ups disabled, D-007 owner-only accounts).
- **Decision (owner, 2026-10-30).** Organizers and scorers get accounts, **by the owner's invitation only** (no public sign-up). An organizer manages only the tournaments assigned to them; a scorer enters scores only for matches assigned to them. Players and fans get no accounts for now.
- **Consequences.** Roles are enforced in the database (RLS and SECURITY DEFINER RPCs checking the assignment), never by hiding buttons; every write is audited. Until each wave is reviewed and the owner switches it on, the roles stay inert and the admin stays owner-only.
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-109 Juniors and unknown-age players are never named in competition data (extends D-012)

- **Context.** Entries, draws, schedules, live scores, results and rankings would otherwise publish children's and unconfirmed players' names.
- **Decision (owner, 2026-10-30).** Anyone not adult_confirmed is shown publicly as "Protected player" in every competition surface; junior events may run, but names stay visible only to the owner and the assigned organizer.
- **Consequences.** The public api views null the player for anyone not eligible (fail closed); tests prove it. Parental-consent naming is not built.
  - Rankings go one step further (lead, 2026-10-30): a protected player is left OUT of a public ranking, not shown as a masked row, because a rank and points beside "Protected player" could still identify a junior in a small local field (D-012 "absent from other pages"). The junior flag is a stored column computed when an event or ranking is saved, so the public views call no function.
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-110 Results, statistics and a local ranking (amends D-016 item 3 for entered results)

- **Context.** D-016 item 3 forbids composite scores and per-player aggregates derived from YouTube API data.
- **Decision (owner, 2026-10-30).** Power Smash publishes confirmed match results, win/loss records, head-to-head and its own local ranking, computed ONLY from results the owner or an assigned organizer or scorer entered, never from YouTube titles or API data. The ranking is labelled "Power Smash local ranking, not an official BWF ranking", and the owner approves the points table before any snapshot is published.
- **Consequences.** D-016 stays in force for anything derived from YouTube data. Statistics state their limits (matches excluded and why).
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-111 Registration on the site, free, with manual payment verification (amends D-015, D-020)

- **Context.** D-015 links to the organizer's own registration; D-020 puts checkout in Phase 2.
- **Decision (owner, 2026-10-30).** Players register on the site for events whose organizer opens registration; there is no payment gateway: any fee is paid outside the site (for example UPI or cash) and the organizer or owner marks it verified. Razorpay checkout waits for the owner's KYC (OT-06) and the CA's advice.
- **Consequences.** Registration collects personal data: the privacy notice and consent text need the lawyer's review before it is switched on. Server-side checks: duplicate entries, capacity under a row lock, eligibility. No price or fee is ever defaulted (D-021).
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-112 International tournaments: listed with links only (amends D-018)

- **Context.** D-018 hides international events (constraint 0004:149); no licensed data source is confirmed.
- **Decision (owner, 2026-10-30).** The owner may list major international events with a link to the official BWF or organizer page. No draws, scores or rankings are copied, and nothing is scraped, until a licensed source is confirmed and the lawyer agrees.
- **Consequences.** The data-provider adapter (wave 2) stays "awaiting a licensed source".
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-113 Near-live public scores, refreshed about every minute (amends D-097/D-008 freshness)

- **Context.** Pages are static and refreshed by rebuilds (D-008).
- **Decision (owner, 2026-10-30).** During a live match the match page fetches the latest score from a small cached server endpoint about every minute. "Live" shows only while an authorised scorer is actually sending updates.
- **Consequences.** A non-prerendered read-only endpoint with short caching and no private fields; no realtime subscription for now.
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.


## D-114 Notifications: email, the WhatsApp Channel and in-site notices (amends D-026)

- **Context.** D-026 proposed the WhatsApp Channel link plus double-opt-in email.
- **Decision (owner, 2026-10-30).** Email (Resend, after the domain email is set up, OT-40; double opt-in and unsubscribe), announcements on the owner's WhatsApp Channel, and notices inside the site for signed-in organizers and scorers. No paid per-person WhatsApp messages.
- **Consequences.** The notification queue (wave 2) never sends twice and never claims a message was sent when a channel is not configured.
- **Status.** adopted (owner decision 2026-10-30); built in waves, see docs/PLATFORM_CHECKLIST.md.

## D-115 Public competition pages live under /competitions/, behind their own switch

- **Context.** Draws, order of play and results need public pages. `/tournaments/<slug>/` exists only for owner-entered tournaments (no database id) and for tournaments made from videos, which the first release leaves out (D-107).
- **Decision (lead, 2026-10-30, wave 3).** A separate family that never depends on the archive being built:
  - `/competitions/`: tournaments with a public event.
  - `/competitions/rankings/`: published local rankings.
  - `/competitions/<tournament>/`: one tournament's events.
  - `/competitions/<tournament>/<event>/`: entries, draw or groups, order of play and results for one event. The event code is the category plus the age group, for example `ms` or `ms-u17`.
  - Switch `features.competitionPages` (off): the release build (`PS_STRICT=1`) builds none of these pages until it is on (`competitionInBuild()`, mirroring D-107's `archiveInBuild()`). Other builds show them with fictional sample data, a sample notice and noindex. A release build refuses the sample data.
  - Data source: the sample unless `PS_COMPETITION_SOURCE` is exactly `supabase`. Then the six `api.public_competition_*` views are read with the publishable key.
  - **No player links**, because player pages belong to the archive. A doubles pair with one protected player is hidden as a whole.
  - Only confirmed results are shown, never "Live" on a static page (near-live is D-113, wave 5).
  - Every page prints when its data was taken ("Updated ... (India time)").
  - Ranks are renumbered over the shown rows, so a left-out player leaves no gap.
- **Consequences.** The owner tournament page links to its competition page only when slug and start date both match. Turning the pages on needs the owner's yes and the lawyer's re-read of the privacy wording (G1 checklist).
- **Status.** built (wave 3); switched off.

## D-116 Who is named in competition data; ranking and draw rules (extends D-109, D-110)

- **Context.** As first built, competition pages named a player only through the archive rule `app.eligible_players`. That rule also needs published match videos, so a player entered only for a competition could never be named, and the local ranking would stay almost empty.
- **Decision (lead, 2026-10-30, wave 3; within D-012 and D-109).** In competition data a player is named publicly only when **all** of these hold:
  - the owner has confirmed the player is an adult (`adult_confirmed`, never from a self-claim);
  - the profile is public;
  - the player is not provisional, merged into another record or suppressed;
  - the event is not a junior event, and the tournament has no minor signal and is not at school or college level (`level = 'school_college'` counts as a minor signal; an unknown signal counts as one too).

  Everyone else shows as "Protected player" and is left out of local rankings. The archive keeps its own stricter rule for player pages. The rule lives in one SQL view (`app.competition_named_players`, migration 0018), with copies in TS that are tested against it.
  - This names more people than before: adults the owner has confirmed now appear on draw and result pages even with no match video yet.
  - A player's archive slug is still sent only when that player also has an archive page (`app.eligible_players`). The competition pages do not use it (they never link to player pages), and it is the same slug the archive already publishes.
  - The admin preview of public output uses the same rule, asked of the server with the signed-in owner.
- **Ranking rules.**
  - Only results of published or completed tournaments count, and only confirmed results.
  - League and group events count as taking part, not as a finishing place.
  - A ranking is refused while no owner-approved points table exists (D-110).
  - Publishing is refused if anyone listed has become protected since the ranking was worked out.
- **Draw rules.**
  - Draws are made on the server from confirmed entries, with a recorded draw number, so the same number makes the same draw.
  - A draft draw is cleared when its entries change.
  - Publishing refuses a draw made from an out-of-date entry list.
  - A published draw cannot be changed, and a winner moves on only after a confirmed result.
- **Status.** built (wave 3, migration 0018).

## D-117 Organizer and scorer accounts: how access is checked (extends D-108)

- **Context.** Wave 4 builds the accounts the owner invites (migration 0019). Several choices were made in the build; the integration (2026-10-31) wired them into the admin.
- **Decision (lead, 2026-10-31; proposed, the owner confirms).**
  - **Two switches, both off:** the owner's database switch (`competition_settings.organizer_roles_enabled`, admin Accounts screen) AND the server setting `ORGANIZER_ACCOUNTS_ENABLED` exactly `true`. Turning the admin switch off stops everyone at once, without a deployment.
  - **Three checks:** the admin function's role-to-action map (`src/lib/admin/accounts/access.ts`), the per-tournament check before the store (`accounts/scoped-store.ts`, assignments read fresh per request), and the database check `app.require_competition_access` as the first statement of every scoped RPC (0019; and in 0021 for `admin_live_score` and `admin_live_match_status`). Rankings, venues, the points table and the live switch stay owner only.
  - **What a scorer sees:** "Protected player" for anyone who is not `adult_confirmed`, and for everyone in a junior event (from the stored age status, not the public naming rule).
  - **What an organizer sees:** names as the owner does, but the "On the site" badges show everyone as protected (the naming preview asks an owner-only RPC; fail closed).
  - **No player search for organizers yet:** `players.search` stays owner only, so adding a new entry needs the owner. A scoped search is a follow-up.
  - **Ending an account is final;** the owner invites a different address to work with the person again.
  - **The admin app asks the server for the session's role** (`session.role`, aal2 only, like `session.enrolCheck` outside `ADMIN_ACTIONS`) and shows organizers and scorers only Competitions and Live scoring, with the published staff notices on top.
- **Status.** built (wave 4, migration 0019), switched off. Unverified against a live project: the invite and ban endpoints, the invitation link format and Supabase's invitation email text (`docs/m5/integration/accounts.md`).

## D-118 Registration details (extends D-111)

- **Decision (lead, 2026-10-31; proposed).**
  - The registration page lives at `/register/<tournament>/<event>/` (always noindex, its own switch `features.registrations`), not under `/competitions/`; the event page links to it only when the build carries it.
  - **Junior events never take registrations on the site** (a child's details need a parental-consent flow the lawyer has not approved). The public view leaves them out and both database functions refuse them.
  - A payment reference is 8 to 30 letters and digits with at least 6 digits; a card-like number (Luhn) or text containing PIN, password, OTP or CVV is refused and never stored.
  - The owner alert never carries the phone, even with `TELEGRAM_ALERT_PHONE_LINK` on.
  - Active registrations count towards an event's capacity. A registration made under a fee must have its payment checked before it becomes an entry; an amount of 0 means the fee was waived.
  - A new player record from a registration starts provisional, hidden and of unknown age, so it is never named.
  - Retention: no purge yet; the lawyer sets the period first.
- **Status.** built (wave 5, migration 0020), switched off (four switches).

## D-119 Near-live scores: details (extends D-113)

- **Decision (lead, 2026-10-31; proposed).**
  - Three switches, all off: `features.liveScores`, `LIVE_SCORES_ENABLED`, and the owner's live switch in the admin (instant off).
  - "Live" shows only while the last point is younger than the owner's window (5 minutes by default, 1 to 60); a point more than a minute in the future is never "Live".
  - Rallies are audited by the append-only rally log (who and when per tap), not one `audit_log` row per tap; undos, the first server, status changes and the switch are in `audit_log`.
  - Ending a match from the console records an **unconfirmed** result; confirming stays a separate step. No walkover from the console.
  - The endpoint is addressed by the event id; its answer is cached about a minute (`/api/live-scores/` is exempt from the forced `no-store` route rule). How Vercel's cache treats it is unverified until a preview.
  - Taps waiting to be sent are kept in memory only (the privacy policy says the site stores nothing in the browser).
- **Status.** built (wave 5, migration 0021), switched off.

## D-120 Email updates, notices and the outbox text (extends D-114; deviates from a 0017 comment)

- **Decision (lead, 2026-10-31; proposed).**
  - The outbox stores the rendered subject and body (0017's comment said message text is never stored). Addresses are still never stored; the text is checked by `app.notify_text_ok` (no email address, no run of 9 or more digits, no `wa.me`, `tel:` or `api.whatsapp.com` link). The payload holds `{event, revision}` only.
  - The email list: double opt-in (a token hash, a 48-hour link), one answer to every sign-up, a link opened by GET never changes anything, one-click unsubscribe (RFC 8058 headers) that no switch can block. 18 or over; nothing is lifted from that answer.
  - Sending is manual from the admin, over subscriber records only; there is no schedule.
  - Notices hold no contact data, link only to site pages or the brand's own accounts, and show after the next site update. The WhatsApp Channel is a link only.
  - Rotating `HMAC_KEY` breaks older unsubscribe links unless the old key id is kept for unsubscribe checks (RUNBOOK section 7).
- **Status.** built (wave 5, migration 0023), switched off.

## D-121 International events listed with links only: details (extends D-112)

- **Decision (lead, 2026-10-31; proposed).** One official link per event, on an allowed website (`bwfbadminton.com`, `tournamentsoftware.com`, `bwf.tournamentsoftware.com`, or one the owner adds); lookalike hosts, user names, ports, punycode, IP addresses and link shorteners are refused; tracking parameters are removed. Removing a website from the list drops its events from the page at once. Nothing is copied from the linked sites. Note: `bwf.tournamentsoftware.com` may have closed (unverified, `docs/m5/international-data.md` F4).
- **Status.** built (wave 5, migration 0022), switched off (`features.internationalLinks`).

## D-122 Review fixes for waves 4 and 5: switches, access checks and cost guards (amends D-117 to D-121)

- **Context.** A three-lens review (security, privacy, correctness) of waves 4 and 5 after integration (2026-10-31).
- **Decision (lead, 2026-10-31; proposed, the owner confirms).**
  - **A server switch never opens personal-data collection on its own.** `/api/register` needs `REGISTRATION_ENABLED` exactly `true` AND `features.registrations`; `/api/notify/subscribe` and `/api/notify/confirm` need `NOTIFY_SUBSCRIBE_ENABLED` AND `features.emailNotifications` (unsubscribe stays ungated); organizer and scorer access needs `ORGANIZER_ACCOUNTS_ENABLED` AND `features.organizerAccounts` (`organizerAccessServerOn` in `src/lib/admin/config.ts`), so organizer-entered results never go public while the privacy page still says Power Smash entered them. Live scores already worked this way.
  - **Access checks are pinned per function.** The 0017 and 0018 checks accept `app.require_competition_access` only for the 10 RPCs 0019 scopes and require exactly `app.require_owner(p_actor)` everywhere else; 0021 pins `admin_set_live_scores` to the owner check and probes an assigned organizer (may score, may not switch).
  - **Registration counters fail closed** (degraded, with the WhatsApp fallback), unlike the lead endpoint: registrations hold personal data.
  - **"Already registered" stays a distinct answer (accepted risk).** It tells the caller that this exact player name and phone are registered for this event. Learning it needs both values already, a Turnstile pass and stays inside the per-connection and per-phone limits; junior events never take registrations. A fake success would hand the visitor a reference that does not exist. Revisit if the lawyer asks.
  - **Live scores cost guards:** a query string is refused (400, no-store) so it cannot bypass the edge cache, and each function instance counts requests per connection (30 a minute, from `client-ip.ts`, memory only, 429 no-store). A Vercel firewall rate rule is the stronger option once on Pro; check the cache key on a preview before `LIVE_SCORES_ENABLED`.
  - **Notice links to YouTube** are limited to a handle (or one of its tabs), a video, a playlist, a channel id, a short or a live page; `/redirect` and `/attribution_link` are refused (SQL and TypeScript, same pattern).
  - **Previews never show real notices** while `features.siteNotices` is off, even with `PS_NOTICES_SOURCE=supabase` (a preview is a publication).
  - **The admin dependency cache** is keyed on the lead email settings as well, so a changed `EMAIL_ENABLED` never keeps an old dispatcher.
  - **International links: the api view's host filter is the only gate** (accepted). The build cannot know the owner's extra websites without a new public view; the page re-checks the link's form (http(s), no user name, port, `#` or tracking parameter). The 0022 checks prove the view drops a removed website at once.
- **Status.** built, switched off.

## D-123 Registration: adults only, consent checked on the server, names never picked by themselves (amends D-118)

- **Decision (lead, 2026-10-31; proposed; the lawyer re-reads the wording).**
  - **Only adults are registered on the website** until the lawyer approves a parental-consent flow (DPDP verifiable parental consent): the notice (`registration-notice`, version `2026-10-31-draft2`) says "I am 18 or over, and every player I register is 18 or over"; the under-18 / parent-or-guardian sentence is gone. The privacy paragraph says the same.
  - **Consent is checked on the server:** the request carries `consent.given`, and anything but `true` is `consent_required` (as the lead contract, D-028).
  - **No organiser sharing is promised:** organizers cannot see registrations, so the notice and the privacy row say Power Smash handles registrations itself; a name is shown only after Power Smash confirms the player is an adult.
  - **Converting never picks an existing player record by itself.** Every typed name starts as a new record of unknown age; a same-name record is a suggestion the owner ticks on purpose, with a warning and a second question when that record is a confirmed adult (it would be named publicly). A typed name is a self-claim (D-012).
  - **Owner texts hold no contact details:** the public payment instructions and the reject reason (stored in the audit log) refuse email addresses, phone-like digit runs and `wa.me`/`tel:` links; a UPI id whose name part holds 9 or more digits (a phone number) is refused. Same rule in SQL (`app.registration_contact_free`, `app.registration_upi_is_phone`, 0020) and TypeScript (`src/lib/admin/registration/rules.ts`).
  - **Less than the fee asks first:** recording an amount below the fee needs a second tap; the amount boxes use a decimal keypad.
  - **A fee change shows after the next site update** (the page is static): the fee hint says to press "Publish now". The record keeps the fee at the time of submission, and the underpayment question surfaces a mismatch.
- **Status.** built, switched off.

## D-124 Near-live scores: shorter cache, slow idle polling, scorer view (amends D-117, D-119)

- **Decision (lead, 2026-10-31; proposed).**
  - A good answer is cached `public, s-maxage=30, stale-while-revalidate=15`: a player the owner protects or removes mid-match can stay named in a cached answer for at most about 45 seconds. Accepted; the RUNBOOK says so.
  - While nothing is live, a visible event page looks again every 5 minutes (every minute while a match is live or paused), so a visitor at the venue sees a match start without reloading. A match that has started with no point yet shows "Starting", not "Score may be out of date".
  - The scorer console tells a revoked or ended scorer "You no longer have access to this match" (not "sign in again"), and the signed-out text no longer promises the waiting taps survive a sign-in (they live in memory only).
  - A scorer's view of an event masks every player in a `school_college` tournament too (the same junior rule as the live console), and a masked player carries no age status (`unknown`).
- **Status.** built, switched off.

## D-125 Notice times apply at the next site update (amends D-120)

- **Decision (lead, 2026-10-31; proposed).** Pages are static and nothing publishes the site on a schedule yet, so a notice's start and end times take effect at the first site update after them. The notice form says so and tells the owner to press "Publish now" just after a start or end time; the RUNBOOK repeats it. A scheduled rebuild is a later option (it needs the deploy workflow live).
- **Status.** built, switched off.

## D-126 Organizer player search and new players; screens per role (amends D-117)

- **Context.** D-117 left organizers without a player search ("a scoped search is a follow-up") and showed them every "On the site" badge as protected.
- **Decision (lead, 2026-10-31; proposed, the owner confirms).**
  - **Search (migration 0024, `competition.searchPlayers`):** an organizer searches players only for a tournament assigned to them; the owner may search for any. At least 3 letters, at most 25 a page, offset capped at 500. A result holds the player id and the name, nothing else (no naming flag: it would tell an organizer who is a confirmed adult); merged and suppressed players never appear.
  - **Protected players are not listed to organizers who never dealt with them (review 2026-10-31, D-012).** The owner finds every player holding the typed letters. An organizer finds by PART of the name only a player the public site already names (adult_confirmed and public), a player already entered in an event of that tournament, or a new player added for it; any other player (unknown age, minors, the video archive) only by the FULL name typed exactly, which the organizer already knows (so juniors can still be entered and duplicates avoided). Every organizer search writes an audit row with the tournament id, the query length and the page offset (never the query), and an organizer gets at most 120 searches in 10 minutes. **The owner confirms the exact-full-name rule is acceptable** (PLATFORM_CHECKLIST).
  - **New player (`competition.createPlayer`):** offered whenever no found player has exactly the typed name (so "Ravi" can be added while "Ravi Shankar" exists); starts provisional, hidden and of unknown age (never named); refused when the name holds an "@" or 7 or more digits, and refused with ONE neutral sentence ("this name cannot be added here; choose the player from the list, or ask the owner") when the name exists, belongs to a hidden player or is on the removal list, so an organizer cannot learn that someone asked to be removed. The audit keeps ids and field names, never the name. An organizer can never edit an existing player.
  - **"On the site" badge for a found player:** not shown in the organizer search; it shows on the entry card once the player is entered (from the event preview below).
  - **"On the site" badges for organizers** use the same naming rule as the owner's (D-116); if that check fails, nobody is shown as named. Scorers still see names masked (D-124).
  - **Screens per role:** organizers do not see rankings, the points table or adding a venue; scorers see only the scoring console and the match list with "Record result". An owner-only address shows a plain sentence. The More list is filtered by role. The reason saved with a change says "by organizer" or "by scorer". Hiding is never the protection: the server and the database refuse anyway (D-117).
  - **Preview as a role:** the no-backend preview opens as an organizer or scorer with `/admin/?preview-as=organizer|scorer` (made-up data, the same refusals as the server). It does nothing on a real admin.
- **Status.** built (migration 0024), switched off with the organizer accounts.

## D-127 Keep-for periods: registrations and email sign-ups (extends D-028; amends D-118 "no purge yet")

- **Decision (lead, 2026-10-31; proposed; the lawyer decides the numbers).**
  - Both periods are **owner settings with no default** (`retention_settings`, migration 0025): an empty period means never remove. The admin screen (Settings) never suggests a number; the limits on what may be typed are 7 to 3650 days for registrations and 1 to 3650 for sign-ups.
  - **Registrations:** the clock starts at the later of the end of the event's last day (India time) and the moment the registration was closed. Converted ones, or any with a verified payment, are **anonymised** (the entry, fee, amount, reference, status and consent evidence stay; names as typed, phone, email, payment reference and IP hash go). Everything else is **deleted**. A registration whose tournament has no date is never removed, only counted.
  - **A cleared registration is frozen (review 2026-10-31):** a database trigger refuses any change to an anonymised row, so the owner can no longer verify, convert (which would have made a player called "Anonymised") or reject it; the admin lists it as closed with "Contact details removed after the keep-for period". The check on anonymised rows covers the partner name too.
  - **Email sign-ups:** active subscribers are never touched. What happens is decided by the CURRENT status: pending ones (never confirmed, or signed up again after an unsubscribe and not confirmed) are deleted once the link has expired and the period has passed; unsubscribed ones after the period.
  - **Keeping a code of a deleted unsubscribed address is its own switch, OFF by default (review 2026-10-31): pending the lawyer.** `retention_settings.keep_unsubscribe_hash` (a box on the Settings card, audited). Off: the address is deleted and nothing is kept. On: a plain SHA-256 of the address is kept (`notify_unsubscribe_hashes`, no id, no time, no link) so a future import never re-adds it. That hash is pseudonymous, not anonymous (anyone holding a list of addresses can test it), has no end date and stays even if the person later signs up again; a keyed hash (HMAC with a secret outside the database) is the alternative if the lawyer wants one. **The lawyer decides whether to switch it on.** Signing up again on the site still works through double opt-in either way.
  - **One list per run:** the real run locks the due rows (and the outbox rows of due sign-ups) and then takes ONE list, used for the hash, the counts and the deletes, so the audit counts always agree.
  - The job is the second step of the existing weekly `retention.yml` (same `RETENTION_ENABLED` switch, same main-only rule, same dry-run input). There is no "run now" in the admin; the summary's dry run is the preview. The answer and the one audit row hold counts only.
- **Status.** built (migration 0025, admin Settings card), switched off.

## D-128 Leftover review findings of waves A to 5 (amends D-110, D-116, D-120)

- **Context.** A pass over every low and medium review finding of the platform waves that was not fixed in its own wave (2026-10-31).
- **Decision (lead, 2026-10-31; proposed).**
  - **One game-score rule:** statistics ask the scoring engine whether a game score is a finished game (`gameWinner` uses `validateGame`), and both refuse a score that could not be reached without the game ending earlier (with a winning lead of 1, 22-21 and 30-29 are refused). The Laws default is unchanged.
  - **Repeated match ids in statistics:** the first decided, confirmed and valid copy counts; when no copy is usable, the first copy. Other copies count as repeated.
  - **Local ranking:** a missing counted result counts as 0 points in a tie (the same as a 0-point result); the kept result for a repeated tournament and the players shown never depend on input order; the points table is a required argument (no example table by default; the admin passes the owner-approved table, D-110).
  - **Email 409:** a Resend 409 is never "sent". `concurrent_idempotent_requests` (or an unreadable 409) is retried later with the same key; `invalid_idempotent_request` is a permanent failure (VF-R2).
  - **Dates:** the competition time-of-day helpers moved into `src/lib/dates.ts` (D-030).
  - **Secret key header (VF-S9):** both steps of `retention.yml` send the secret key on `apikey` only, as `src/lib/supabase/rest.ts` already does; the Auth admin calls in `gotrue.ts` and `config.ts` stay as they are until the dev project shows which form the Auth service accepts.
  - **Vendor facts read through a summary** are marked "unverified (summarised: ...)" in VERIFIED_FACTS section J until someone reads the page itself.
  - **Resend error bodies** are read through a capped stream reader (at most 2 KB, never buffered beyond it).
  - **Accepted, not changed:** a result recorded but not yet confirmed may be recorded again, so the owner or organizer can fix a mistake before confirming (`admin_record_result`, 0019); a confirmed result can never be changed this way. The outbox payload rule of 0017 stands as reconciled by D-120 (`{event, revision}` only).
- **Status.** built.

## D-129 Local ranking points table approved (2026) (completes D-110)

- **Context.** D-110 says the owner approves the points table before any ranking is computed; the admin refuses to work out a ranking without one and never uses example points.
- **Decision (owner, 2026-10-31: "use it as is").** The local ranking points table is:
  - Name: **"Power Smash local ranking 2026"**. Window: the last **364** days up to the ranking date. Each player's best **6** results count.
  - Points by tournament level and finish (W = winner, F = lost the final, then the round lost in; "group / league" = taking part in a group or league event, the same value for `group` and `league`):

    | Level | W | F | SF | QF | R16 | R32 | R64 | R128 | group / league |
    |---|---|---|---|---|---|---|---|---|---|
    | national | 1000 | 700 | 500 | 350 | 250 | 150 | 100 | 50 | 50 |
    | zonal | 700 | 490 | 350 | 245 | 175 | 105 | 70 | 35 | 35 |
    | state | 500 | 350 | 250 | 175 | 125 | 75 | 50 | 25 | 25 |
    | open | 300 | 210 | 150 | 105 | 75 | 45 | 30 | 15 | 15 |
    | district | 200 | 140 | 100 | 70 | 50 | 30 | 20 | 10 | 10 |
    | corporate | 150 | 105 | 75 | 53 | 38 | 23 | 15 | 8 | 8 |
    | veterans | 150 | 105 | 75 | 53 | 38 | 23 | 15 | 8 | 8 |
    | other | 100 | 70 | 50 | 35 | 25 | 15 | 10 | 5 | 5 |
    | school_college | not counted (no row) | | | | | | | | |

  - The table is the record `APPROVED_POINTS_TABLE_2026` in `src/lib/competition/points-table-2026.ts`, in the exact shape the admin form and `admin_set_ranking_points` (0018) take; a test checks it cell by cell and against the admin validator.
- **Consequences.**
  - **The formal approval is the save in the LIVE admin** (Competitions -> Rankings, the points table): the owner enters this table there; `admin_set_ranking_points` stores it with the approval time and the owner's id and writes the audit row (`approve_ranking_points`). Until that save the live project has no approved table and no ranking can be worked out. The step is in `docs/GO_LIVE_CHECKLIST.md` and `docs/PLATFORM_CHECKLIST.md`.
  - **The dev copy is for the private preview only:** `supabase/demo/points-table-2026-dev.sql` (development project only, guarded by the project-reference line like the demo seed, one transaction, refuses a second run) installs the same table through `admin_set_ranking_points` with the real owner as the actor, replacing the made-up demo table, then works out and publishes a "Demo men's singles ranking with the 2026 points table" from the made-up results with the admin's ranking rules. `supabase/demo/competition-demo-remove.sql` removes that demo ranking with the rest of the demo data and keeps the approved table (it clears only the made-up demo table). While the approved table is in the dev project the demo seed refuses to run again (it never replaces a non-demo table).
  - Still a local ranking, never an official BWF, BAI or state association ranking (D-110). Publishing rankings still needs a published snapshot and the `rankings_public` switch.
- **Status.** adopted (owner decision 2026-10-31); the TS record, the dev script and the tests built; the live save is an owner step.


## D-130 Score corrections by scorers (live scoring system, owner 2026-12-17: "Yes, start")

- **Context.** The owner's live scoring brief asks for +1, undo and corrections. Until now a wrong score could only be undone rally by rally.
- **Decision.** A scorer (owner, organizer, or a scorer invited for that tournament) may set the current game's score and the server directly while the match is live or paused. The log stays append-only: a `correction` entry (0026, `points_a`, `points_b`) replaces the current game's rallies in the replay with a synthetic run (level first, then the leader, then the server's last point), so the server rule (the winner of the last rally serves) keeps holding. Undo after a correction restores the score from before it.
- **Refused:** the match is over; the score would end the game; at 0-0 a server other than the rules' server; a server with 0 points; a score whose point before the server's last would already end the game; no change. The SQL (`app.competition_live_correct`) and the browser preview (`correctedRallies` in `src/lib/live-scores/replay.ts`) share the rules and the messages; an exhaustive sweep in both checks every score up to 30-30.
- **Consequences.** Every correction is audited (`live_correction`, points only, no names). Earlier finished games cannot be corrected here (the result is confirmed separately, as before).

## D-131 Instant updates through Supabase Realtime, the OBS overlay and the live courts page (amends D-113 "no realtime")

- **Context.** D-113 chose a cached endpoint refreshed about once a minute, with no realtime, to stay inside the free plans. The owner's brief asks for instant updates without polling, an OBS overlay per match or court, and a page of live courts.
- **Decision.**
  - **Broadcast from the database (0027):** after each saved point (and when a match's status, court or confirmation changes) a trigger sends the match's row from `api.public_competition_live` (names already masked, no private field) to the public Realtime topics `live:match:<id>`, `live:event:<id>`, `live:court:<id>` and `live:all`, as `score`; a match that leaves the view sends `gone` with ids only. Nothing is sent while the owner's live switch is off or the event is not public. Realtime trouble never blocks scoring (errors are swallowed; pages fall back to the endpoint). Not `postgres_changes`: anonymous visitors must never read base tables.
  - **Browser:** a small hand-written listener (`src/lib/live-scores/realtime.ts`, Phoenix protocol, publishable key only, heartbeat and backoff) instead of supabase-js, to keep each page inside the 81,920-byte JS budget. Each message is checked by the same `parseLiveRow` and name rule as the endpoint. While connected, the cached endpoint is read less often, as a safety net; while disconnected, about once a minute as before.
  - **Pages:** `/overlay/#court=<id>` and `/overlay/#match=<id>` (one static, transparent, noindex page for OBS; the id stays after `#`; `pos`, `scale`, `bg` options) and `/scores/` (every live match), both built only while `features.liveScores` is on. Endpoints `/api/live-scores/court/<id>`, `/match/<id>` and `/now`, with the same switches, cache and limits as `/api/live-scores/<event>`. The admin's Live scoring screen shows copyable overlay links.
  - **Switch:** instant updates need the new legal switch `features.liveRealtime` (privacy paragraph "Instant scores": the browser connects to Supabase, which sees the IP address) on top of `liveScores`. CSP `connect-src` allows `wss://` to the Supabase host.
- **Consequences.** Free-plan Realtime limits apply (concurrent connections and messages a month; VF-RT1: 200 concurrent connections, 2 million messages a month on Free; viewers beyond the cap fall back to the minute refresh).
- **Switched on (owner, 2026-12-17: "Yes, switch on", "Also switch on competition pages"; lawyer re-read reported done by the owner: "Lawyer side everything is checked").** `features.competitionPages`, `liveScores` and `liveRealtime` are true; `deploy.yml` passes `PS_COMPETITION_SOURCE` (repository variable `supabase`) to the release build. Migrations 0026 and 0027 were applied to the live project and checked the same day. One point sends up to four messages. Before switching on: apply 0026 and 0027 to the live project, allow public Realtime channels in the project's Realtime settings, the lawyer re-reads the paragraph (G1 checklist), owner yes.
## D-132 The "Verify you are human" check (Cloudflare Turnstile) is switched off on every public form (amends D-029)

- **Context.** The Turnstile widget kept failing in the browser pane used for testing (error 600010: the browser looked automated). Claude explained that real phones should pass, what the check protects (enquiry Inbox, registration, email sign-up) and that the Privacy page names it. Owner, 2026-12-17: "remove verify yo are human, it is not needed", then "Remove it anyway".
- **Decision.** One switch, `SPAM_CHECK_ENABLED` in `src/lib/contracts/spam-check.ts` (shared by the forms and the servers), set to `false`. Forms get Turnstile mode `off`: no widget, no Cloudflare script, the token field carries `SPAM_CHECK_OFF_TOKEN`. The lead, registration and notice-subscribe handlers skip siteverify when `config.spamCheckRequired === false`; `/api/health` no longer needs `TURNSTILE_SECRET_KEY` while the check is off. Kept: honeypot field, minimum fill time, per-phone, per-email and global limits, idempotency, same-origin check. The site key, `TURNSTILE_SECRET_KEY` and the CSP entries stay, so turning it back on is a one-line change and a deploy. Tests: the existing Turnstile tests run with the switch mocked on; `tests/forms/spam-check-off.test.ts` covers the off state.
- **Consequences.** Bots that fill the visible fields slowly enough are no longer stopped before the limits; spam may reach the admin Inbox. The Privacy page still says Turnstile runs on forms (lawyer-reviewed wording); it needs the owner's decision before it is changed.

## D-133 The owner sets up a tournament from the admin: new tournament, add and delete players, delete an empty event (migration 0028)

- **Context.** Owner, 2026-12-17: a tournament management system where the admin adds players, creates events and registers players ("Start with step 1"). Before this, a tournament came only from an organizer submission or a video title, players only from an organizer's search, and nothing could be deleted (the service role has no DELETE grant on competition or player tables).
- **Decision.** Four owner-only, audited SECURITY DEFINER functions in `supabase/migrations/0028_owner_tournament_setup.sql`: `admin_create_tournament` (the same record and checks as an organizer submission, D-103, but `source 'admin'`; still pending and hidden until Approve), `admin_create_player` (name only, the D-012 safe defaults: unknown age, hidden, "Protected player"), `admin_delete_player` and `admin_delete_event`. Deletes rely on the existing ON DELETE RESTRICT links: a player or event that is in anything (entry, match, draw, ranking, request, registration) is refused with a plain sentence ("rename or merge instead", "cancel the event instead"); nothing is cascaded. Admin: "New tournament" and an "Added by you" tab on More, Tournaments; "Add player" and "Delete" on Players; "Delete this event" on an event with no entries, draw or matches (owner only; organizers never get it).
- **Consequences.** The owner can run a tournament without an organizer. Audit rows hold ids, the address and the reason only, never a name. The migration must be applied in the Supabase SQL editor (then `supabase/checks/0028_assertions.sql`) before the buttons work on the live admin; until then they answer "something went wrong" and change nothing.

## D-134 "Update the website" button: the admin asks GitHub to rebuild the site (tournament management step 2; option A of two)

- **Context.** The public pages are built ahead of time (D-008), so a new tournament, event, draw, order of play or result shows on powersmash.in only after a deploy; until now that meant a code push. Two options were offered (2026-12-17): A, the existing "Publish now" request (GitHub `workflow_dispatch` of `deploy.yml`, D-008), or B, building competition pages on each visit (server functions and caching on the free plans). Owner: "start step 2"; A chosen as the default because it is already built and tested and costs nothing extra on the Vercel and Supabase free plans.
- **Decision.** The button is renamed "Update the website" and shown on Home, on More, Tournaments and on every Competitions screen (owner only; organizers are told the owner updates the site). It no longer needs `ADMIN_SYNC_WORKFLOW`: the token and `ADMIN_GITHUB_REPO` are enough; "Sync videos now" stays not set up until the sync is. A missing or refused key gives a plain sentence instead of a generic error. Live scores are unaffected (they never needed a rebuild).
- **Consequences.** Needs two Vercel settings the owner enters: `REBUILD_DISPATCH_TOKEN` (a fine-grained GitHub token, this one repository, Actions read and write only, never shown to Claude) and `ADMIN_GITHUB_REPO` (plain text). Each press is one deploy run (about a minute of the free GitHub Actions minutes; deploys queue and never run twice at once). The token expires on the date the owner picks and must then be replaced. Option B stays possible later if waiting 2 to 3 minutes is not good enough.

## D-135 Liquid glass design system: near-black page, translucent dark glass surfaces, electric lime accent (merged to the live site 2026-12-19)

- **Context.** Owner, 2026-12-18: a complete "liquid morphism" redesign (Apple-inspired frosted glass, near-black background, electric lime accent, white and grey text, green, amber and red status colours) on every page, admin included, on a separate development branch, not deployed. The spec palette (5.3) has court green as the primary and white cards on the page; the dark-first pass kept white cards and court-green primary buttons.
- **Decision.** One stylesheet, `src/styles/glass.css`, loaded last by `global.css`, re-skins the site; a matching section at the end of `src/admin/admin.css` re-skins the admin. Every former white surface (`.ps-surface-light`, `.ps-card`, `.ps-note`, `.ps-hero-light`, admin cards, rows and toasts) is now translucent dark glass with light text; primary buttons (site, forms, legal, admin) are a lime gel with ink text; selected tabs and form step bars are lime. Real blur only on floating layers (header, phone menu, bottom dock, admin nav, admin toast); cards and bands are gradients without blur, so a low-end phone pays nothing for them. Fallbacks: solid dark surfaces where `backdrop-filter` is missing or the visitor asks for reduced transparency; reduced motion is unchanged (tokens.css). Court green stays as a data colour (court-bright text, tints) and in the footer band; the printable posters, the OBS overlay and the authenticator QR code keep their own white. Contrast measured on the glass (comment at the end of glass.css): every text pair passes WCAG AA.
- **Fixes found on the way.** (1) Writing both `-webkit-backdrop-filter` and `backdrop-filter` made the CSS minifier keep only the prefixed copy, which Chrome ignores, so the header and bottom bar were never blurred in Chrome; only the standard property is written now. (2) Inverted badges and score boxes (Walkover, Retired, In progress, top ranks, the winner total) took their text colour from the page background, which is transparent on glass; they use solid ink text now. (3) On the order of play the match column shrank to about 100 px beside non-wrapping columns, making 250 px rows; it has a 16 rem minimum (the table already scrolls sideways).
- **Consequences.** Needs the owner's review on the branch before any merge; spec 5.3 and `docs/BRAND.md` still describe the earlier palette and are updated only if the owner adopts this one. No logic, data, API, sign-in or workflow changed; class names on markup changed only for the button and field recipes listed above.

## D-136 Tournament platform phase 1: standings, winners, match numbers, tournament overview and a Matches page (no database change)

- **Context.** The owner asked for a TournamentSoftware-style platform (2026-12-18) and accepted the phased plan in `docs/TOURNAMENT_PLATFORM_PLAN.md` ("Yes, start phase 1"). Phase 1 uses only data the public views already give, so nothing in the database changes.
- **Decision.** (1) Round-robin events and groups show a standings table (`src/lib/competition/public/standings.ts`): matches won first; two entries level on wins are split by the match between them, otherwise (and for three or more) by game difference, then point difference, then the matches between those still level; entries that cannot be split share a place ("=2"). Only confirmed results count; in a retirement the unfinished game adds points but is nobody's game. (2) Each event shows its winners once settled (`podium.ts`): knockout = winner and runner-up of a decided final, then the third-place match winner or else both losing semi-finalists; round robin with one group = a complete group with a clear first place. Junior events never get a winners panel (D-116). (3) The organiser's match number shows in the order of play, on result cards and in the new list. (4) Each tournament page gets figures (events, entries, played, to play, courts), a "Champions" list and an "All matches by day" link; `/competitions/` is split into On now, Upcoming and Completed (`overview.ts`: the organiser's completed/cancelled first, then any match in progress, then the dates against the India date of the snapshot, then the matches). (5) New page `/competitions/<tournament>/matches/`: every match by India day, then time, court and number; filters for player name, event, court and finished / to play (a small script; without it every match stays listed). An event code can never be "matches" (codes are category codes).
- **Consequences.** The pages are as current as the last build (phase 2 makes them refresh themselves). "On now" depends on the snapshot date, so a tournament can stay "On now" until the next update of the website. Names still come only through `protect.ts`; the player filter searches the names as shown, so a protected player cannot be found by name. Also fixed in passing: an "ink" status badge (Walkover, In progress) inside a white card was dark text on a dark fill, and order-of-play rows grew very tall on tablets (the match column now keeps 16rem, as on the glass branch).

## D-137 One-tap Approve or Reject for an organizer's tournament listing; approved tournaments with no event are listed (simplifies D-103)

- **Context.** An organizer's listing (PS-2026-B7B0HK, 2026-12-18) did not appear on /tournaments/: D-103 needed three screens (add to the list, approve with a checklist, add an open event) and then a website update. The owner asked (2026-12-19): "if someone adding his tournament, get approval from admin in one tick - Approve or reject".
- **Decision.** (1) A tournament-listing enquiry shows the tournament's details and two buttons on its Inbox card. **Approve** runs the existing audited steps in one action (`tournaments.decideSubmission`, `src/lib/admin/submission-decision.ts`): add it (D-103), approve it (`admin_decide_tournament`, promote; the D-103 approval checklist is skipped on the owner's instruction), mark the enquiry Won, and ask for a website update (like an emergency hide, D-014). A half-done listing (added earlier) is completed, never added twice. **Reject** marks the enquiry Lost ("Tournament not approved") and rejects the tournament if it had been added. Both undo: hide the tournament in More, Tournaments, or reopen the enquiry. (2) The tournament lists (/tournaments/ and the home page) also show an approved tournament that has no event yet and no match video (`listOnly`, read from the existing `api.public_tournaments`; tournaments with videos stay the archive's, D-107), as a card without a link until it gets an event. No database change.
- **Consequences.** Until the "Update the website" key is stored in Vercel (D-134), an approval says the update was not sent and the owner presses "Update the website" later. A place not recognised as Tamil Nadu is approved but stays off the site (D-018); the card says so before the tap. A tournament that later gets videos moves from the list to the archive section. Also fixed: the admin message box (and its Close button) was dark text on a dark box in dark mode.

## M2/M3 proposal id map

Worker notes and reviews for the M2/M3 wave use their own ids; this map shows where each landed. Items marked "not a decision" are build facts or owner inputs.

| Source (file, id) | Recorded in |
|---|---|
| `schema-notes` deviations 1 to 8, fix wave S2-5, S2-7, S2-9, match slugs, 30-day purge | D-088 (1, 2, 8), D-080 (3), D-078 (4), D-081 (5, 7), D-083 (6, `auto_publish_clean_parses`), D-079, D-081 |
| `sync-notes` deviations 1 to 5 | D-081, D-085, D-084, D-084, D-084 and D-076 |
| `sync2-notes` deviations 1 to 5 | D-081, D-084, D-084, D-081, D-081 |
| `archive-notes` deviations 1 to 8, fix wave S2-2, S2-6, S2-7, B2-7, B2-8, C2-1, Tamil search | D-079, D-078 and D-076, D-078, D-078, D-077, D-077, D-077, D-077; S2-2 D-078; S2-7 D-081; B2-8 D-079; C2-1 D-080 and D-095 |
| `admin-notes` D-A1, D-A2, deviations 3 to 7, S2-8, B2-13, C2-7 | D-087, D-087, D-087, D-086, D-083, D-091 |
| `admin2-notes` (RPCs, bugs 1 to 3, 0003 move, open points) | D-088, D-093 |
| `business-notes` proposals 1 to 9, S2-1, B2-12, S2-3, S2-4, S2-10 | D-089 (1 to 4, 9), D-091 (5 to 8), D-090, D-089 |
| `wiring-notes` items 1 to 7 | D-095 (1), D-077 (3), D-089 (4), D-085 (5, 6), D-094; env names are not a decision (`docs/SECRETS.md`) |
| `m2b-notes` decisions 1 to 14, B2-1 to B2-5 | D-082 |
| `m3-slice-notes` items 1 to 5 | D-093, D-092, D-094 |
| `tooling-notes` downloads, e2e, E-1, S-1 | D-076, D-096 |
| `fix-forms-notes` section 11 (/request/) | D-093 |
| Reviews S2-1 to S2-10 | D-090, D-078, D-089, D-089, D-088, D-078, D-081, D-086, D-088, D-089 |
| Reviews B2-1 to B2-18 | D-082 (1 to 5), D-084 (6), D-077 (7, 9, 10, 11), D-079 (8), D-090 (12), D-083 (13 to 15), D-092 (16), D-089 (17); 18 is not a decision (canonical on the 404 and 500 pages, `/admin/` has no h1) |
| Reviews C2-1 to C2-13 | D-080 (1), D-093 (2), D-082 (3), D-083 and D-084 (4), D-085 (5), D-091 (7), D-089 (8), D-093 (9), D-077 (12), D-086 (13); not decisions or still open: 6 (restore workflow), 10 (documentation contradictions, env names), 11 (delete `tests/zz_*` before the first commit) |

## Decisions awaiting the owner

One list for the M1 and the M2/M3 waves. Every record below has status "proposed" (or has a proposed part). Claude builds the safe default and does not treat any of them as settled. Answered since the last list: D-097 (hosting on Vercel; the Pro purchase part is still open, item 15); D-051 (portable PostgreSQL) and D-075 (Playwright browsers) were approved on 2026-10-22 and are done (D-076, D-096); D-012 and D-018 were answered the same day (D-076).

1. **D-045 (Telegram phone link).** Question: "May the new-enquiry alert on Telegram, and the matching email to you, include the customer's phone number as a one-tap WhatsApp reply link?" Recommended: **No** for G1. Read the enquiry in the admin Enquiries screen or Supabase Studio; decide again with the lawyer. (Default today: no phone in any alert.)
2. **D-054 (filming-permission question).** Question: "Is this the right wording for the question that asks organizers whether they have written permission, and should it stay a required question (with 'Not sure' allowed)?" Recommended: **keep the wording and keep it required**; the lawyer reads the wording together with D-019.
3. **D-059 (owner-stated figures).** Question: "May the pages show your rounded figures (for example about 88K subscribers) with an 'as of' date, and may the strict build only start failing 90 days after that date unless you restate them?" Recommended: **Yes, 90 days as built**, and you restate them monthly (OT-12). Alternatives: 35 days (one constant) or hide the figures after 30 days.
4. **D-065 (preview workflow).** Question: "May Claude add a separate preview workflow, started by hand, that publishes only to a private Vercel preview address (behind Vercel sign-in, so only you can open it), is hidden from search engines and deliberately shows the red TODO badges, so you can review the site on your phone before launch?" Recommended: **Yes**, manual start only, never the real domain and never the `main` deploy path. (Re-worded 2026-10-22 for Vercel, D-097.)
5. **D-066 (React or Preact).** Question: "Do you accept React for the forms for now (each form page is under the 80 KB limit when it is viewed), with Claude switching to Preact later if more is added to those pages?" Recommended: **Yes, keep React now**; switch to Preact (a package change Claude proposes first) if more interactive parts are added or the headroom of about 4.4 KB is used up. The admin page also loads React (70.5 KiB on view, D-087); it is not a visitor page.
6. **D-067 (uptime tool).** Question: "Which free uptime monitor do you want: HetrixTools, UptimeRobot, Better Stack, or none (use the weaker check from our own system)?" Recommended: **HetrixTools Free** (the only one that sends both Telegram and email on a free plan). You must log in at least every 90 days; if it asks for a card, stop and tell Claude (OT-44).
7. **D-068 (email path).** Withdrawn by D-097: with no Worker, Cloudflare `send_email` is not reachable from the site. **Keep Resend as built.** The double opt-in for alerts (D-093) can proceed on Resend.
8. **D-076 / D-084 (events with no detectable location).** Question: "Some titles name no place. Should those events be listed with the raw title and no player or tournament pages (as built), or treated as Tamil Nadu and given pages?" Recommended: **listed, no player pages** (the safe default; an admin can promote one event by hand).
9. **D-080 (a real 410).** Question: "A hidden page now sends visitors to a neutral page that says nothing about who or what was removed. Do you want a true 'gone' (410) answer instead?" Recommended: **not for launch**; keep the neutral page, and ask the lawyer whether a true 410 matters. On Vercel a 410 is a small on-demand route (redirects cannot return 410, D-097); it needs the service key at runtime.
10. **D-087 (admin shell: public address or Cloudflare Access).** Question: "Should the admin page be reachable by anyone who knows the address (the sign-in and the second code protect it), or should it also sit behind an extra gate so strangers never see the sign-in screen?" Recommended: **keep the admin's own sign-in plus second code (as built) for launch**. Cloudflare Access needs the domain on Cloudflare (terms NOT verified, `docs/SPEC_AUDIT.md` item 26); Vercel Password Protection costs USD 20 a month per project on Pro (VF-V3). Claude re-checks the vendor page before relying on either, and no card is entered.
11. **D-089 (match-page banner).** Question: "Do you want a sponsor banner on match pages at all?" Recommended: **No for now** (off by default; footer and home strips only, never on protected pages).
12. **D-091 (CA review).** Question for the CA rather than the owner: the meaning of the mark-paid fields, the document types and the TDS handling (D-021). Recommended: send the field list in `docs/m2/business-notes.md` proposal 6 to the CA.
13. **D-081 (retired videos).** Question: "If a video is deleted or made private on YouTube, may its match stay hidden in our database, with nothing from YouTube kept?" Recommended: **Yes** (as built, with the purge function in migration 0009).
14. **D-083 (new tournaments).** Question: "Should a tournament found in a video title stay hidden until you approve it?" Recommended: **Yes** (as built; it shows in the admin Tournaments candidates).

15. **D-097 (Vercel Pro).** Question: "May the live site run on Vercel Pro, USD 20 a month per seat (the Hobby plan is only for personal, non-commercial use, so it cannot carry a site that sells services and sponsor slots)?" Recommended: **Yes, buy Pro yourself shortly before launch** (G1); Claude never buys it. Until then the technical preview may sit on the free Hobby plan, private. Confirm the exact credit and overage on the Vercel pricing page when you buy.
16. **D-097 (cron plan).** Question: "Should the 6-hourly YouTube sync and the rebuild trigger run on Vercel Cron (needs Pro) or on a free GitHub schedule?" Recommended: **GitHub schedule for the sync (as built, free)**; a Vercel cron route only if you later want the 5-minute new-video check, which needs Pro (`docs/m3/vercel-deploy-notes.md`). Both stay off until the YouTube-API legal switch (D-085).
17. **D-098 (same event in both lists).** Question: "When your own tournament list and the YouTube archive both hold the same event, should they become one page (your page shows the past matches once the event is over), or stay two entries?" Built default: **two separate entries**; your page keeps the address and the archive one gets a '-2' address.
18. **D-098 (what counts towards 3 matches).** Question: "Should a tournament need 3 matches that visitors can actually see, or do matches shown only in their minimal form (a player of unknown age) count towards the 3, as the database counts them today?" Built default: **as the database counts them**, so a page may list only 2 matches; it never reveals anything about the hidden one. Requiring 3 visible matches would need the owner's promote flag in the public view.

Lawyer items (not owner decisions): D-076 and D-078 launch values for unknown-age and minor pages; the privacy text for the placement beacon's daily pseudonymous hash (D-089); the alerts-form lead notice (D-093); the exemption list in D-094.

Not decisions, but owner inputs that these records depend on (the lead tracks them in `docs/OWNER_TODO.md`): whether to promise a reply time (`site.replyTimePromise`, D-046); a media-kit PDF path and opening hours (D-053); the Cloudflare Web Analytics site and its public token (D-070); approval to download `age` (OT-31, D-071); the Supabase and Resend regions after OT-27 and OT-40 (D-062); the choice of the first sponsor, partner and affiliate links for `/go` and an optional Vercel WAF rate rule on `/go/*` (D-069, was a Cloudflare rule); the refund and delivery answers and the lawyer's review (D-061, D-062); the real owner-supplied packages, prices and payment wording (D-058); the Supabase owner user, the `profiles` owner row and turning TOTP enrolment off after both authenticators are enrolled (D-086); the Supabase projects (OT-03, OT-27), YouTube API key (OT-04), the YouTube policy query (OT-16) and the gold-set spot check (OT-35) before any real sync (D-084, D-085).

## D-138 The owner says an organizer's tournament is in Tamil Nadu (0029)
Date: 2026-12-19. Status: accepted (owner: "Yes, do both").
- Problem: an organizer's region is worked out from the district or city typed in the form (D-103); a Tamil Nadu town that is not a district name gives region `unknown`, and an approved `unknown` tournament is `listed_no_player_pages` and stays off the website while the `non_tn_tournament_pages` setting is off (D-018). The admin had no way to correct it (0008 leaves region out of the editable fields on purpose).
- Decision: `public.admin_set_tournament_region` (0029), owner only, audited, service_role only. It sets `tamil_nadu` or `unknown` on a tournament whose source is `submitted` or `admin`; a parsed tournament keeps the parser's region and `international` is never set here. An approved (published or completed) tournament that is not hidden gets the visibility Approve would give it (`public` in Tamil Nadu, `listed_no_player_pages` otherwise); hidden, pending or rejected ones keep theirs; a suppressed one is refused.
- Admin: the approved card in the Inbox shows "It is in Tamil Nadu" when the stored region is not Tamil Nadu; `tournaments.setRegion` asks for a website update when the tournament becomes public (as D-137). The submission preview now carries the tournament's stored status and region, and keeps the submitted details after the listing was added.
- Not verified locally: the portable PostgreSQL is not installed on this PC; `supabase/checks/0029_assertions.sql` is run in the Supabase SQL editor after the migration.

## D-139 Organizers upload a poster picture; it goes public only on Approve (0030; delivers D-035 row 5)
Date: 2026-12-19. Status: built, not deployed (owner chose: poster image only; show it after approval).
- Form: the "Poster link" box on /tournaments/submit is replaced by a picture field (`type: 'image'`, src/components/forms/PosterField.tsx, a lazy chunk). The browser redraws the picture as a JPEG of at most 1600 px (drops EXIF such as GPS; PNG transparency on white) and POSTs it to /api/poster-upload at once; the form sends only the signed reference.
- Server (src/lib/leads/poster-upload.ts): same-origin POST with an Origin header, image/jpeg, at most 1.5 MB read with a hard cap, JPEG start and end bytes, per-connection limits (6 an hour, 15 a day) and a global 150 a day, random 32-hex name, stored with the service role in the PRIVATE bucket `poster-uploads`. The answer is `<id>.<HMAC pseudonym of id>`; /api/lead refuses a reference it did not sign (422 posterUpload invalid). Contract keeps `posterUrl` for old forms.
- Admin: the Inbox card shows the upload through a one-hour signed URL. Approve copies it to the PUBLIC bucket `tournament-posters` and calls `public.admin_set_tournament_poster` (0030: owner only, audited, path must be `<32 hex>.jpg` or null). A failed copy does not undo the approval (toast says so; approving again retries).
- Public: `poster_path` (already in api.public_tournaments, 0006) becomes a public Storage URL only for our file-name shape on the project's https host (publicPosterUrl, fail closed); shown on TournamentCard and the /competitions/<slug>/ page. Never for the seed.
- Buckets are made in the dashboard, not in the migration (no migration touches the storage schema): both JPEG only, 1.5 MB, no policies. `supabase/checks/0030_assertions.sql` checks them.
- Open: orphan uploads (form never sent) stay private; a clean-up job later. The privacy notice still says "a link to a poster" (legal wording: owner and lawyer).

## D-140 Every approved tournament gets its own page from the moment it is approved
Date: 2026-12-19. Status: built (owner's flow sketch: organizer lists, owner approves, organizer sees the tournament on the site, owner adds players, fixtures and results).
- /competitions/<slug>/ now renders one of two bodies (src/pages/competitions/[tournament]/index.astro): the existing hub (_parts/TournamentHubPage.astro) for a tournament with events, or a simple details page (_parts/TournamentListingPage.astro) for an approved one with none yet (`listOnly`, D-137). Same address before and after the first event, so links the organizer shares keep working. Cards on /tournaments/ and the home page now link there (previously no link).
- The page shows only owner-approved, non-contact data from api.public_tournaments: name, dates, venue, city, district, level, the nine category codes, the approved poster (D-139). `level` and `categories` were added to the competition read columns. NOT shown: organizer name, contact, entry fee, registration notes or link: they stay on the lead (D-029), and organizer free text often holds phone numbers the privacy scan would refuse. Showing fee and registration details would need an owner-reviewed field (later).
- SportsEvent JSON-LD for real, not-cancelled tournaments; noindex and the sample notice for seed data, like the other competition pages.

## D-141 Organizer details on the tournament page, a reject reason, saved drafts and a search box (0031; amends D-140)
Date: 2026-12-19. Status: built, not deployed. Owner's choice for "Phase 1" of the platform brief: extend the current Astro site (no Next.js rebuild); scope = organizer details on the page, finder filters and drafts, online entry with Razorpay. Child profiles and phone login were not chosen.
- **Organizer details** (amends D-140's "not shown"): organization (only with the organizer's public-contact consent, D-029), categories, age groups, entry fee, how to register and a registration link are shown in a "From the organizer" card on /competitions/<slug>/, labelled as the organizer's own words. Stored in `public.tournament_listing_details` (0031), written only by `admin_set_tournament_listing_details` (owner, audited, reason required), read through `api.public_tournament_listing_details` (public tournaments only).
- **The phone guard:** one rule in `src/lib/contracts/listing-details.ts` and again in SQL (`app.listing_text_ok`): no phone-like run of 9 or more digits (dates pass), no email (also "[at]"), no web address in text, no control or direction characters, length limits; the link must be plain https to a named host. Approve copies the organizer's fields and holds back any that fail, and the card says which ("not shown because it has a phone number"). The owner can fix them with "Edit page details". The public build re-checks every field, so the privacy scan cannot be tripped by organizer text.
- **Reject with a reason:** optional, kept on the enquiry as the lost reason. Nothing is sent to the organizer automatically.
- **Saved drafts:** the "List your tournament" form can keep the tournament details (never name, phone, email or ticks) in the visitor's own browser for 30 days (`src/lib/forms/draft.ts`), with "Start again". This is the site's first use of browser storage, so it is behind the legal switch `features.formDrafts` (off) with draft Privacy wording for the lawyer; the "Your browser" line changes with it.
- **Search box** on /tournaments/: filters as you type on the name and place (not put in the address). Approved organizer tournaments now carry their level and categories into the existing filters.
- **Online entry with Razorpay: not started.** It needs the owner's Razorpay account (KYC), test keys entered by the owner in Vercel, a refund and cancellation policy, the lawyer's check of the payment and privacy wording, a payments migration, a webhook with signature checking, and a CSP change for the Razorpay checkout script. Registration stays adults only (D-123) and switched off (`features.registrations`).
- The build keeps working before 0031 is applied: the details view is read in a try/catch and is simply empty.

## D-142 The liquid glass look goes live (merges D-135 into the live site)
Date: 2026-12-19. Status: built on branch design/glass-site, not deployed. Owner compared the two looks side by side in the preview and chose glass.
- The design/liquid-glass branch (D-135) is merged with everything since (D-136 to D-141). Only DECISIONS and CHANGELOG conflicted; StatusBadge merged cleanly with the glass version.
- This week's new parts (organizer details card, the per-tournament page, the poster field, the Approve, Reject and "Edit page details" admin cards, the search box) already use the shared card, button and field classes, so they took the glass look without their own styles.
- Polish on the way: the "Good to know" box on /tournaments/submit/ no longer says posters cannot be uploaded (D-139 made that untrue); a lone last figure tile on a tournament page fills its row; the organizer details sit in two columns on wider screens.
- Older phones: blur stays on the floating layers only (header, menu, bottom bar, dialogs, toasts) and is lighter on phone-size screens (10px instead of 18px). Fixed: "reduce transparency" in the phone's settings did not make the glass solid, because its rule was weaker than the colour rule; it now uses the same selectors.
- Not done: spec 5.3 and docs/BRAND.md still describe the earlier palette.

## D-143 A draft draw can be changed by hand (2026-12-21)
- Draw tab > "Change places by hand": swap two entries, or move an entry into an empty place (a bye). Only while the draw is a draft; saved through the same audited `admin_save_draw` (0019), so no migration. Each place keeps its group. Refused: a first-round knockout match with nobody in it, a bracket the engine cannot build, a group left with fewer than two entries. After a change the draw number no longer reproduces the draw (the audit log keeps each change). Action `competition.swapDrawPlaces` (owner; organizers with run access).

## D-144 Many entries at once (2026-12-21)
- Entries tab > "Add many entries at once": paste a list or pick a CSV file, one entry per line ("Name" or "Name 1, Name 2", optional seed). Checked first, then added one by one through the ordinary add-entry action (no new server action). Only an exact name match reuses a player; no match makes a new provisional player; several matches are left out for a by-hand pick. Lines already entered, repeated in the list, with a phone number or email, or over 200 lines are left out. CSV only, no xlsx (platform plan decision).

## D-145 A match moved by hand may not double-book a court or a player (2026-12-21)
- `competition.saveMatch` refuses a court, or any player of either side, already used by another match of the tournament within 30 minutes of the new start (CLASH_MINUTES; decided, abandoned, cancelled and postponed matches ignored). TypeScript check only; a database exclusion constraint is a later option.

## D-146 Mark a tournament completed or cancelled (0032, 2026-12-21)
- New owner-only audited RPC `admin_set_tournament_status` moves an approved tournament between published, completed and cancelled; every move can be set back; nothing is deleted. A pending or rejected tournament is refused. The public views show an organizer-submitted tournament only while published or completed (0006), so cancelling one takes it off the site until set back. Migration applied to production only with the owner's yes.

## D-147 Limits on /api/ai-search and matching score limits (2026-12-21)
- From the security audit: the AI search endpoint takes same-origin browser calls only, 10 a minute per address and 300 an hour in all per server instance, body up to 2 KB. The admin request check for an event's scoring rules now matches the database limits of 0017 (1-3 games, points 1-30, lead 1-10, cap up to 30).

## D-148 Only winners go into later knockout rounds by hand (2026-12-21)
- From the security audit: saving a later-round match of a published knockout draw accepts only the entries already there and the winners of the confirmed matches that feed it.

## D-149 Share on WhatsApp on competition pages (2026-12-21)
- The tournament hub, event and listing pages get the existing ShareBar (waShareLink). The text holds only the tournament or event name and the page address, never a player name.

## D-150 The knockout after the groups is made from the group standings (2026-12-21)
- Draw tab > "Make the knockout" (groups + knockout events, published draw, every group result confirmed): the final standings (the public standings rules of tournament platform phase 1) fill the 'seeded' layout of the draw engine: group winners on the top seed lines, group mates apart as long as possible. Refused while a group is unfinished or two entries share a place that decides who goes through. The knockout matches are numbered on from the last group match (byes get no row, as in a knockout event); after that, confirming a result moves the winner on, as in a knockout event (the knockout lines are read back from the stored matches). Matches added by hand in the old way are left alone. Action `competition.makeKnockout` (owner; organizers with run access). No migration.

## D-151 Round buttons and "Find a player" on the public draw (2026-12-21)
- BracketView gets a small optional script: one button per round scrolls the draw to that round (on a phone, one round at a time), and "Find a player" highlights the matches whose printed names contain the typed text. Only names already printed on the page are searched; nothing is sent anywhere. Without the script the page is unchanged.

## D-152 Players list on the tournament page (2026-12-21)
- /competitions/<slug>/ lists the NAMED players A to Z with the events they play, from the entry lists the event pages already show (after each draw is published). Protected players are left out entirely, with one line saying that players under 18 or with an unconfirmed age are not named. No count of protected players is shown.

## D-153 Security leftovers from the 2026-12-21 audit (0033)
- Migration 0033: the nine archive admin functions of 0006 check the owner inside the database (bodies otherwise unchanged; admin_mark_dirty left alone because the sync job calls it with a system name); the three identity sequences get explicit revokes; tournaments.entry_info refuses phone numbers, emails and web addresses in new or changed rows (NOT VALID, so existing rows cannot make it fail). `supabase/checks/0006_assertions.sql` now uses a fictional owner id when the profiles table exists (it used a made-up actor name that 0033 refuses).
- /api/event also keeps database limits (600 an hour per address, 20,000 a day in all), so they hold across server instances; a counter failure lets the event through.
- Checked, no change: the server-only invitation code in `gotrue.ts` is not in any browser file (the build drops it).

## D-154 Score pages hear at once when a tournament is hidden or shown again (0034, 2026-12-23)
- Found in the live test of 2026-12-23: hiding a tournament while one of its matches was being scored left that match on score pages that were already open for up to 5 minutes (0027 broadcasts only after a tap or a match change, and sends nothing for a match that is no longer public).
- Migration 0034: after a change of a tournament's visibility, region, status or source, and after a tournament key is added to or released from the suppression list (the emergency hide), each live or paused match of that tournament gets the 0027 score broadcast if the tournament is public now, or 'gone' with the three ids only if it was public before and is not now. Nothing for a tournament that was never public, nothing while the live switch is off, and a Realtime error never blocks the change.
- "Was public" is the row test of 0006 `app.public_tournament_ids` (copied into `app.tournament_row_public`); the self-check compares the two on every tournament. Not covered: switching the non-Tamil-Nadu setting itself; open pages catch up on their next check.
- The self-check counts the broadcast rows inside a rolled-back sub-transaction, so on the live database nothing is sent (Realtime sends committed rows only).

## D-155 A replacement can take a withdrawn player's place in a published draw (0035, 2026-12-23)
- Until now a published draw never changed, so a player who dropped out after the draw could only give a walkover. Tournament software lets the referee put a reserve or a new pair into the place instead, as long as that place has not played; the owner chose this as the first missing fixtures feature.
- Draw tab > "Replace a player who dropped out" (owner; organizers with run access, like withdrawing). The leaving entry is withdrawn in the same step if it was not already. Every match it is on must be unplayed: not confirmed, scheduled, ready or postponed, no game scores and no live-scoring rally. The replacement is an active entry (pending, confirmed or waitlisted) of the same event that is not in the draw; it becomes confirmed (capacity applies to a waitlisted one) and takes the place and those matches (revision + 1). Seeds are not moved. For a new doubles partner: withdraw the old pair, add the new pair, then replace.
- Migration 0035: new audited RPC `admin_replace_draw_entry`; the 0017 draw-slot guard gets one narrow exception, open only while that function runs (a transaction-local switch), for the entry of one slot. Everything else about a published draw is still refused. The memory backend applies the same rules for tests and the preview.
- The Entries tab no longer hides adding after the draw is published: it offers "Add a reserve" (waiting list, no seed; the database already allowed it). The publish dialog no longer says the draw can never change.
- Public pages show the replacement after "Update the website", like any draw change.

## D-156 Draw sheet, tournament order of play, clubs in the bracket, save and confirm (0036, 2026-12-23)
- The owner's "Fixtures & Draw Management" brief was compared with what exists. The data model stays: events = `tournament_events`, entries = `event_entries` (+ `event_entry_players`), fixtures = `draws` + `draw_slots`, matches = `competition_matches` + `match_games` (+ `courts`, `venues`). No second set of tables. Formats, seeding, byes, club separation, swaps, scheduling, clash checks, scoring checks and standings already followed the brief; only the gaps below were built.
- **Draw sheet** (`#/competitions/sheet/<event>`): the bracket as a tree, or groups as cross tables with the standings; A4 landscape, a draw over 32 is cut into parts of 32 lines plus the last rounds (parts of 16 when a pair, a long name or a club needs a second line, so no name is cut off). Confirmed results only, in both views. It opens with the names the website shows (a sheet goes on a wall, D-012); "All names" carries a "for officials only" line.
- **Order of play** (`#/competitions/order/<tournament>`): all events together, filters for event, round, court and status, clashes marked with the D-145 rule (30 minutes). Read only.
- **Winners still move on only from a confirmed result.** "Save and confirm" does both steps in one press after one question; if the second is refused the result stays saved, not confirmed.
- **Clubs**: `api.public_competition_entry_clubs` (0036) gives the academy of named players in published draws, nothing for an entry with a protected player. The page model checks again. The read is optional, so the site builds before 0036 is applied. The admin gets the academy with the entry; a scorer never gets it for a masked player.
- **Public pages**: "Print the draw" and print styles; the match list filters by round and has "In progress" apart from "Still to play" (a static page still never says "Live", D-113).
- Not built: keeping one club apart inside groups (the brief asks for round 1 of a knockout only), third-place match, plate, qualifying.

## D-157 Tournament tickets in the lists (2026-12-23)
- The owner asked for a listing that tells a first-time visitor about a tournament at a glance, with another site's cards as a reference. The idea was taken (one wide row per tournament, date and place at once, a Register button), not the look: ours is a ticket with a lime date block cut on the slant of the logo. No carousel: it hides tournaments.
- `src/lib/tournament-ticket.ts` decides what a ticket says; `TournamentCard.astro` only lays it out (container query, so one component serves wide, two-abreast and phone). The organizer's details (D-141, already public on the tournament's page and already checked) now also reach the lists.
- Register only before the first day, never for a cancelled or postponed tournament, and for the owner's own records only with `showContact`. Nothing is guessed: missing details are left out.
- "In 4 days" is counted at build time, like "Happening now" (D-030); the nightly deploy refreshes it.

## D-158 Official seeding, byes and scoring formats (2026-12-23)
- `seedingOrder()` is now the BWF table (Statutes 5.3.8 "Technical Diagrams and Tables - Seeding and Byes", in force 19/02/2020) instead of the "perfect seeding" assumption: in a draw of 32, seeds 3-4 stand on lines 9 and 24 and seeds 5-8 on 5, 13, 20 and 28. Byes follow the same table by line; with 3 byes the lot between seeds 3 and 4 decides who gets the third. The BWF knows only 2, 4, 8 or 16 seeds; with another number the seeds of a group still get their byes before anyone unseeded. The April 2026 edition could not be read (the BWF site refuses automated reading), so the 2020 text is the source.
- The BWF's seed limit per draw size (`bwfMaxSeeds`) is a note to the organizer, not a refusal: small local events use more. Published draws keep their stored lines; an old draw number typed again gives a different draw now.
- Scoring stays the stored `ruleset` of the event, with no second `scoring_format` column that could disagree with it. "One game to 30" is a new preset (break and change of ends at 15: our choice, the brief gives none). The BWF plays best of 3 to 15 from 4 January 2027; 21 points stays the default until the owner says otherwise.

## D-159 One tournament hub, registration for several events, player pages from results (0037, 0038, 2026-12-24)
- The owner's "Badminton Tournament Management Platform" brief was compared with what exists; only the missing parts were built, on the tables we have.
- **Addresses.** `/competitions/<tournament>/` stays the one address of a tournament, now with Entries, Draws, Order of play, Live courts and Winners as pages of their own. The brief's `/tournaments/<name>/...` addresses redirect there, `/admin/tournaments/` and the scorer address open the admin. Two copies of one page would compete in Google.
- **Registration.** One form at `/register/<tournament>/`: choose events, players, contact, check and send; one code (PSG-...) covers all events, stored all or nothing (0038). Adults only (D-123), still switched off (`features.registrations` and the owner's switches). The checks and later steps load on the first touch, to stay inside the page budget.
- **Payments** are marks, never money: paid or waived on an entry, no amount and no reference. A payment checked on a registration marks its entry.
- **Player pages** (`/players/<name>/`) repeat what the public draws already show about a confirmed adult: events, results, win and loss. A walkover is not a match played. Three switches: `features.playerPages` (off; on since D-163), `features.competitionPages`, and the owner's switch in the database (off). No date of birth, phone or email exists on them.
- **Live courts** (`/competitions/<tournament>/live/`) shows each court with its running match and the next ones; it uses the live score rules of D-113.
- **Schedule tools.** The clash check looks at all events together; "Plan the order of play" never moves a match that has started.
- Different from the brief, on purpose: no organizer phone number on public pages (WhatsApp goes to Power Smash), nobody in a junior event is named (D-012), no "game switcher" for other sports.
- Sample data: the made-up "Demo Tamil Nadu State Open" (`src/lib/competition/demo/`) is made by the real engines and shows only in sample builds and the admin preview. `supabase/demo/state-open-demo.sql` puts the same tournament in the DEVELOPMENT database; never run it on the live one.

## D-160 One YouTube video per match (0037, 2026-12-24)
- The owner pastes a link on a match; only the video id and a start second are stored. The website shows a plain link, and only when both sides may be named. Owner only, because nothing here can prove that a video belongs to the channel.

## D-161 The knockout makes itself (0037, 2026-12-24; amends D-150)
- How many go through from each group is stored with the draw. Confirming the last group result makes the knockout in one transaction. When a place is open (a tie, a withdrawal) nothing is made and the Draw tab asks (D-162).
- The scoring rules of an event cannot change once a match is being scored.

## D-162 Ties in a group, crossed knockout, districts (2026-12-23; amends the tie order of D-136 and the layout of D-150)
- Three or more level on wins: games difference, then the match between two still level, then points difference, then again the match between two still level (BWF General Competition Regulations 16.2.1 to 16.2.4). Before, points came before that match, so the shown order of a group already played can change.
- Kept different from 16.2.5: the results of a player who stops during the groups count as recorded; the BWF deletes them all. A tie the results cannot settle, or a qualifier who withdrew, is decided on the Draw tab: the organizer draws lots (or names the replacement) and picks who takes each open place; the audit record says which places were chosen.
- Two from each of 2, 4, 8 or 16 groups cross over: A1 v B2, C1 v D2, ..., B1 v A2. Every other shape keeps the layout with the group winners on the seed lines. A knockout already made is read back from its matches and does not change.
- "Keep districts apart" is a second, softer rule for round 1, off by default, and never makes a pair of one club. Club and district are known only for confirmed adults (0012), so neither works in junior events: storing them for children needs an owner and lawyer decision.

## D-163 Player pages switched on (2026-12-24)
- The owner asked for it and said that the lawyer approved the player page paragraph of the Privacy Policy. `features.playerPages` is true and the policy's "last updated" date is 2026-12-24.
- The database switch (admin, Settings, "Switch player pages on") is still the owner's own second step. Until then, and until a published draw has confirmed adults, `/players/` says "No player pages yet".

## D-164 "Confirm as adult" also makes the name public (2026-12-24)
- Before, it saved only the age. The player stayed provisional and hidden, and no admin button changed that, so every name in draws and results read "Protected player" and no player page could appear.
- Now the same button also clears the provisional mark and makes the name public (`admin_update_player`, no new migration). An adult confirmed earlier can be selected and confirmed once more, which publishes the name.
- Unchanged: under 18 confirmed, age not known, merged and taken-down players are never named; junior events name nobody (D-012). The database trigger enforces it whatever the admin sends. Undo hides the name again.

## D-165 The draw in draw-sheet layout, first on the event page (2026-12-24; amends the card of D-151 and D-156)
- The owner showed a well-known draw layout as the reference. Ours follows its structure in the Power Smash colours: line numbers in the first round, one line per partner, the seed behind the name, a dot for the winner, a shaded foot with time and court.
- "Completed" and "Scheduled" are no longer printed on a card: the scores and the time say it. Walkover, retired, in progress, postponed and "Result to be confirmed" still are. Screen readers keep the full sentence, and the winner is also bold, so nothing rests on colour alone.
- The line numbers come from the published draw only (`lines` in `engineBracket`); rounds shown as stored get none. Clubs and districts follow the rules of D-156 and D-159, the district only in the first round.
- A published knockout draw stands above the entry list. After groups, the knockout keeps its place below the groups.

## D-166 The tournament pages in the layout of a well-known tournament site (2026-12-24; amends D-152 and D-159)
- The owner showed five pages as the reference. Every tab now has the same top band (poster or trophy, name, organizer, place, dates) with folder tabs: Overview, Matches, Players, Draws, Entries, Seeded entries, Live courts, Winners. Our own colours stay.
- Matches: a strip of days, a search, a list (court by court) or a grid (courts side by side). The page opens on today when the tournament plays today. Times are the saved times, never "followed by".
- New tabs Players (A to Z) and Seeded entries. Both exist only when they have something, and follow the name rules of D-012, D-152 and D-159; a junior event is in neither.
- Kept different on purpose: Contact goes to Power Smash on WhatsApp, never to an organizer's own phone or email (D-141); no "favourite" button (it needs visitor accounts) and no head-to-head button; no qualifying draws, because the system has none.

## D-167 The owner sets or takes off a tournament's poster (2026-12-24; amends D-139)
- An approved tournament has a "Poster" button in the admin. It uses the same private upload, limits and redraw as the listing form; the picture becomes public only when the owner presses "Put it on the website".
- Owner only, audited, no migration: `admin_set_tournament_poster` (0030) already accepts a file name or null. A poster taken off is no longer linked; its file stays in the public folder until housekeeping.

## D-168 Player lists from Excel and Word files (2026-12-24; amends D-144)
- The Entries tab reads .xlsx, .docx, .csv and .txt in the browser (`entry-file.ts`), with no new package: both formats are ZIP files with XML inside. The file is never uploaded, and it only fills the list box; the check and the saving are those of D-144.
- With a heading row, only the name, partner, seed and event columns are used. Phone numbers are never kept. Club and district are not saved either: the database keeps them for confirmed adults only (D-012, D-162).
- Not read, with a sentence saying what to do: old .xls and .doc files, files with a password, PDF files and photos. Hidden sheets are left out.

## D-169 The owner signs in without the authenticator code, for now (2026-12-25; amends D-006 and D-086)
- The owner asked for it after being told that the password is then the only lock on the admin, enquiries' contact details included. To be brought back later.
- One switch: `OWNER_CODE_REQUIRED` in `src/lib/admin/policy.ts` (false now). The server decides from the verified token and the role in `profiles`; the sign-in page only asks it. Editors, organizers and scorers always need the code.
- The owner's registered authenticator is left alone, so setting the switch to true is all it takes. Sign-ups stay closed, the token checks are unchanged, and the page still forgets the session on a reload.

## D-170 Each event shows its own entry fee (0039, 2026-12-25; amends D-111 and D-141)
- The owner: the organizer sets the fee and it differs per event. The fee was already stored per event (`entry_fee_paise`, set under Registrations), but only the switched-off registration pages could read it. `api.public_competition_event_fees` (0039) gives event id and fee of every public event that has one; nothing else.
- Shown per entry: "per player" for singles, "per pair" for doubles. On the event page, the event cards, the tournament's General information and, as one amount or a range, the tournament's card in the lists (upcoming and ongoing only).
- The organizer's free fee text stays while any event has no fee of its own, and is left out once all have one. The build works without the view (no fees shown).

## D-171 The tournament form asks for everything, with a fee per category (0040, 2026-12-25; amends D-025, D-139 and D-141)
- The owner: every box of step 2 is compulsory, only the registration link is optional, and categories may have different fees. The poster is therefore needed too; when its upload fails, the message points to WhatsApp.
- One row per category (name, whole rupees, per player / pair / team; at most 12) replaces the "Categories" and "Entry fee" boxes. The browser and the server check the rows with the same code (`src/lib/contracts/category-fees.ts`). The server writes the categories and the fee text from the rows, so approval, the tournament page and the owner's edit work as before.
- Same fee everywhere: one text. Different fees: one line per category on the page, a range on the card. 0040 only lengthens two text limits for this and must be applied before the site goes live.
- The boxes are required by the form, not by the contract: a page opened before the change can still be sent. Once every event has its own fee (D-170), that one is shown instead.

## D-172 One look for the website and the admin (2026-12-25; amends the glass look, D-142)
- The owner asked for a full interface audit and redesign. Checklist, results and what is left: `docs/ui-audit.md`.
- Corners are 8, 12, 16 and 20 px. The main button has one recipe (`--ps-lime-*` in `glass.css`) for the website, the forms and the admin. Button labels are in normal case. Brand colours and fonts are unchanged.
- The admin has a grouped side menu, a dashboard with tournaments first, and seven steps per tournament. The steps are worked out from data already loaded (`src/admin/screens/competition/progress.ts`): no new server call and no database change.
- The phone bar on the website has a Live tab while the build carries the live scores page.
