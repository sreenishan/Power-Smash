# Power Smash: project completion checklist

Updated 2026-12-21. First round (D-143..D-149, PR #60) is merged and live; second round (D-150..D-153) is on branch `feature/finish-platform`. Status words: **Done** (built and tested), **Done today** (built and tested on this branch), **Needs owner** (blocked on an approval, account or decision), **Later** (not started, not blocking a tournament).

"Tested" means automated tests plus a check in the local admin preview (fictional data). Nothing on this branch is on the live site until the owner approves the merge.

## 1. Tournament management

| Item | Status | Where / note |
|---|---|---|
| Create, edit, manage tournaments (name, venue, dates, description, registration details) | Done | Admin Tournaments: New tournament, Details, Edit page details (D-102, D-140, D-141) |
| Many tournaments | Done | |
| Status: draft (pending), published, rejected, hidden | Done | Approve / Reject / Hide (D-103, D-137) |
| Status: completed, cancelled, back to on/upcoming | Done, live (D-146) | Tournaments screen, approved card. Migration 0032 applied 2026-12-21 |
| Organizer details prefill for tournaments approved before D-141 | Later | Owner fills "Edit page details" by hand meanwhile |

## 2. Players

| Item | Status | Where / note |
|---|---|---|
| Add one player, edit (rename), remove, merge, split | Done | Admin Players |
| Add an entry one by one, find a player, new provisional player | Done | Competitions > event > Entries |
| **Add many entries at once (paste or CSV file)** | **Done today** (D-144) | Entries > "Add many entries at once": checks every line first (exact name match, new player, already entered, repeated in the list, phone numbers refused), then adds |
| No duplicate registrations | Done | SQL: primary key on (event, player), a player cannot partner themselves; bulk import also skips them |
| Contact details on players | By design not stored | Contacts stay on the lead / registration (privacy rules D-005, D-029) |

## 3. Events

| Item | Status | Where / note |
|---|---|---|
| MS, WS, MD, WD, XD and other categories, age groups | Done | Event form |
| A player in several events | Done | |

## 4. Draws and fixtures

| Item | Status | Where / note |
|---|---|---|
| Knockout draw with byes and seeds, club separation, groups + knockout, round robin | Done | Draw tab |
| Fixtures made automatically on publish | Done | |
| **Organizer changes a draft draw by hand (swap two players, move into a bye)** | **Done today** (D-143) | Draw tab > "Change places by hand". Refuses a first-round match with nobody in it and a group under two |
| Match numbers, rounds (R32 ... QF, SF, F) | Done | |
| Winners move on | Done | After a confirmed result |
| **A loser cannot be put into a later round by hand** | **Done today** (D-148) | Server check on match save (security audit finding) |
| **Knockout stage after groups made from the standings** | **Done today** (D-150) | Draw tab > "Make the knockout": refused while a group is unfinished or tied on a deciding place; winners then move on by themselves |
| **Replace a player who dropped out after the draw is published** | **Done 2026-12-23** (D-155, 0035) | Entries > "Add a reserve", then Draw > "Replace a player who dropped out"; refused once that place has started a match (walkover instead) |
| **Draw sheet with print, order of play with filters, save and confirm, clubs in the draw** | **Built 2026-12-23** (D-156) | 0036 applied to the live database 2026-12-23 (self-check ok, visitors can read it, nothing left behind) |
| Unpublish a draw | Later | A published draw is final by design today |

## 5. Scheduling

| Item | Status | Where / note |
|---|---|---|
| Courts, venues, automatic order of play over several courts and days | Done | Competitions > tournament: courts and order of play |
| Change one match's court and time | Done | Matches |
| **Refuse a court or player booked twice when a match is moved by hand** | **Done today** (D-145) | 30-minute window; the automatic scheduler already avoided clashes |
| Court-wise schedule | Done | Order of play (public and admin) |

## 6. Results and live scoring

| Item | Status | Where / note |
|---|---|---|
| Scores, winners, auto-advance, runners-up, podium, standings | Done | |
| 21 points, win by 2, cap 30, best of 3, deciding-game change of ends | Done | TS engine and SQL both check; tests cover 29-all, 30-29, 31-29 refused |
| Serving side | Done | Who serves first, "(serving)" on scorer and public pages. Which doubles partner serves is not tracked |
| Undo, correct the score, only signed-in owner/organizer/scorer can score | Done | Organizer and scorer accounts are switched off (owner only) until the owner switches them on |
| Many courts at once on /scores/ | Done | Sorted by match number |
| Score limits in the admin request check match the database | **Done today** | |

## 7. Public website

| Item | Status | Where / note |
|---|---|---|
| Tournament page, events, entries, draw, order of play, results, champions, live scores | Done | /competitions/ |
| Public visitors cannot change anything | Done | No write grants for anon; RLS on all 64 tables |
| **WhatsApp share button on tournament, event and listing pages** | **Done today** (D-149) | Text holds only the tournament/event name and address |
| Draws and results update without "Update the website" (platform phase 2) | Later | Today they change after the owner presses Update the website; live scores already update by themselves |
| **Players list per tournament** | **Done today** (D-152) | Confirmed adults only; protected players are never named |
| **Phone draw: jump to a round, "Find a player"** | **Done today** (D-151) | Searches only names already printed on the page |

## 8. Security and database (audit 2026-12-21)

| Finding | Severity | Status |
|---|---|---|
| /api/ai-search had no origin check, rate limit or body cap (spends the Groq quota) | Medium | **Done today** (D-147): same-origin only, 10 a minute per address, 300 an hour in all, 2 KB body |
| Moving a match by hand could double-book a court | Medium | **Done today** (D-145) |
| A loser could be placed in a later round by hand | Medium | **Done today** (D-148) |
| Old archive functions (0006) do not check the owner inside the database | Medium (defence in depth) | **Done today** (D-153, migration 0033, nine functions; applied 2026-12-21) |
| /api/event has only a per-instance limit | Medium | **Done today** (D-153): 600 an hour per address and 20,000 a day in all, kept in the database |
| Live score broadcast channels are public: someone with the public key could push fake scores to other visitors' screens (display only, the database is safe) | Medium | **Needs owner**: switch the Realtime channel to private in Supabase (dashboard setting plus a small code change) |
| Free-text entry info on tournaments has no phone/email check in SQL | Low | **Done today** (0033, new or changed rows) |
| Identity sequences rely on default privileges | Low | **Done today** (0033, explicit revokes) |
| Server-only GoTrue admin code is bundled with the admin client code (no secret value) | Low | Checked: not in any built browser file; no change needed |

## 9. Blocked on the owner

1. ~~Merge `feature/finish-platform` to main and deploy~~ **Done 2026-12-21**: merged in PR #61 and deployed.
2. ~~Apply migrations 0032 and 0033~~ **Done 2026-12-21**: both applied in the Supabase SQL editor (file fingerprints checked before each run); both self-checks answered `ok`; afterwards 1 owner, no test rows left. The 0033 self-check had one wrong function signature (5 arguments for `admin_set_age_status` instead of 6), fixed before it was run.
   **2026-12-23, found in the live end-to-end test:** migration 0026 (score corrections) had never been applied on live, so "Score this match" failed ("The match could not be loaded", BACKEND_ERROR: the rally log had no `points_a` / `points_b`). Migration 0027 (Realtime broadcast) was only partly applied: its view was there, but its three broadcast functions and two triggers were missing, so open score pages got no instant updates. Both applied 2026-12-23 in the Supabase SQL editor (fingerprints checked), both self-checks answered `ok`, afterwards 1 owner and no test rows left. A check of all 422 functions, tables, views, indexes and triggers of 0001-0033 then found nothing else missing (existence only, not each body's version).
   **2026-12-23, later:** migration 0034 (D-154: hiding a tournament takes its live matches off open score pages at once) applied in the SQL editor (fingerprint checked). Its self-check needed one fix first (Supabase's `realtime.send` adds an `id` to each message), then answered `ok`; no test rows left. Proven live: Hide took the live match off an open /scores/ page 0.7 s after Yes.
   **2026-12-23, later still:** migration 0035 (D-155, replace a player in a published draw) applied in the SQL editor (fingerprint checked); its self-check answered `ok` on its first run; afterwards 1 owner, no test rows or audit rows left.
   **2026-12-24, waiting:** migrations 0037 and 0038 (tournament platform, D-159 to D-162). Both pass their self-checks on the local database. Apply 0037, then 0038, each with its `supabase/checks` file, BEFORE the website of branch `feature/platform-completion` goes live; the present website keeps working with them.
   Two switches wait for a separate yes: registration (`features.registrations`, `REGISTRATION_ENABLED`, the switch in the admin; privacy wording by owner and lawyer first) and player pages (`features.playerPages` and the switch in the admin).
3. Razorpay online entry fees: needs the owner's Razorpay account, KYC and keys (not started).
4. Legal wording switches (posters, organizer details, saved drafts, Turnstile): owner and lawyer.
5. G K N S / POWER SMASH organizer details: owner fills "Edit page details".
6. Confirm who authored PR #56 (feature/kiran) merged to main.
7. Organizer and scorer accounts: switch on only when the owner wants others to score.
8. ~~BRAND.md still describes the pre-glass palette~~ **Done 2026-12-23**: BRAND.md now opens with the current liquid glass look (colours, glass, contrast); spec section 5.3 still describes the earlier palette.
9. Staging preview: PR #60's preview job stopped itself because Vercel Authentication is off on the Vercel project (its guard refuses a preview that could become public). Nothing was deployed. To get previews, the owner sets Vercel > Project > Settings > Deployment Protection > Vercel Authentication to "All Deployments" (may need a paid Vercel plan), or reviews the change in the local preview instead.

## 10. Test and build record (this branch)

Run on 2026-12-21 on this branch:

- `npm run check` (types): 0 errors, 0 warnings.
- `npx vitest run`: 5,446 passed, 45 skipped, 0 failed (266 files).
- `npm run build` (non-strict): built; `check:js-budget` OK on every page; `PS_REQUIRE_DIST=1 npx vitest run tests/build`: 16 passed.
- No lint script exists in this project (type check and tests are the gates).
- Local admin preview (fictional data, desktop and phone width): bulk entry (2 added, 3 correctly left out), draw made then changed by hand (bad move refused, good swap saved), tournament completed -> cancelled -> set back, share button on the tournament page.
- Bug found and fixed during testing: a cancelled tournament disappeared from the Approved list, so it could not be set back.
- GitHub CI on PR #60: secret scan and "Check, test and build" passed; the preview deploy stopped at its protection guard (owner item 9).
- Not tested here: migration 0032 against a real database (no local PostgreSQL on this PC). Its self-check `supabase/checks/0032_assertions.sql` must pass in the Supabase SQL editor when the owner applies it.

### Second round (branch `feature/finish-platform`, D-150..D-153), run on 2026-12-21

- `npm run check`: 0 errors, 0 warnings. `npx vitest run`: 5,453 passed, 45 skipped, 0 failed (271 files).
- `npm run build` (non-strict): built; `check:js-budget` OK on every page; `PS_REQUIRE_DIST=1 npx vitest run tests/build`: 16 passed.
- Local preview, fictional data: public draw at phone width (round buttons jump to the round, "Find a player" highlights 4 matches); tournament page players list (9 named adults, the under-15 event's players left out, the note shown); admin: new groups + knockout event, 6 entries pasted in bulk, draw made and published, "Make the knockout" refused while 6 group results are missing.
- Making the knockout from finished groups, through semi-finals to the final, is tested end to end in `tests/admin/groups-knockout.test.ts` (not clicked through in the preview).
- Found and fixed during testing: the draw summary still said to add knockout matches by hand.
- Not tested here: migration 0033 and the updated `supabase/checks/0006_assertions.sql` against a real database (no local PostgreSQL on this PC). They must pass in the Supabase SQL editor when the owner applies them.

### Tournament platform (branch `feature/platform-completion`, D-158..D-162), run on 2026-12-24

- `npm run check`: 0 errors, 0 warnings. `npx vitest run`: 5,844 passed, 45 skipped, 0 failed (built-site tests included). `npm run build` (non-strict): built; page weight, privacy, placeholder and release checks passed.
- Local PostgreSQL 17: migrations 0001 to 0038 applied from empty, every self-check passed (0030 needs Supabase Storage and was skipped). The State Open demo scripts were added, refused a second time and removed.
- Playwright at 360 and 390 px, with the accessibility checks: all passed, except the live-score cases that need a special build (skipped). Run with the browser already on this PC, one version older than the test tool asks for.
- Clicked through in the preview: registration up to "Check and send", a live match scored to its end and confirmed with the winner in the semi-final, a draw made, two places swapped by tapping, published.
- Found and fixed while testing: the registration page was over the script budget; a status badge with too little contrast; a fact list that screen readers could not follow; browser tests that still expected older screens.
- Not tested here: 0037 and 0038 on the live database, a real registration, real phones.
