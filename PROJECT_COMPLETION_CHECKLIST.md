# Power Smash: project completion checklist

Updated 2026-12-21, branch `feature/complete-platform`. Status words: **Done** (built and tested), **Done today** (built and tested on this branch), **Needs owner** (blocked on an approval, account or decision), **Later** (not started, not blocking a tournament).

"Tested" means automated tests plus a check in the local admin preview (fictional data). Nothing on this branch is on the live site until the owner approves the merge.

## 1. Tournament management

| Item | Status | Where / note |
|---|---|---|
| Create, edit, manage tournaments (name, venue, dates, description, registration details) | Done | Admin Tournaments: New tournament, Details, Edit page details (D-102, D-140, D-141) |
| Many tournaments | Done | |
| Status: draft (pending), published, rejected, hidden | Done | Approve / Reject / Hide (D-103, D-137) |
| Status: completed, cancelled, back to on/upcoming | **Done today** (D-146) | Tournaments screen, approved card. Needs migration 0032 applied (owner approval) before it works on the live admin |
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
| Knockout stage after groups made from the standings | Later | Added by hand today |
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
| Players list per tournament (phase 3), phone bracket one round at a time with "find a player" (phase 5) | Later | |

## 8. Security and database (audit 2026-12-21)

| Finding | Severity | Status |
|---|---|---|
| /api/ai-search had no origin check, rate limit or body cap (spends the Groq quota) | Medium | **Done today** (D-147): same-origin only, 10 a minute per address, 300 an hour in all, 2 KB body |
| Moving a match by hand could double-book a court | Medium | **Done today** (D-145) |
| A loser could be placed in a later round by hand | Medium | **Done today** (D-148) |
| Old archive functions (0006) do not check the owner inside the database | Medium (defence in depth) | Later: needs a migration re-creating 10 functions; protected today by the service-role-only grant and the owner-only admin check |
| /api/event has only a per-instance limit | Medium | Later: move to the database rate limit |
| Live score broadcast channels are public: someone with the public key could push fake scores to other visitors' screens (display only, the database is safe) | Medium | **Needs owner**: switch the Realtime channel to private in Supabase (dashboard setting plus a small code change) |
| Free-text entry info on tournaments has no phone/email check in SQL | Low | Later |
| Identity sequences rely on default privileges | Low | Later |
| Server-only GoTrue admin code is bundled with the admin client code (no secret value) | Low | Later |

## 9. Blocked on the owner

1. **Merge to main and deploy** (production): needs the owner's yes.
2. **Apply migration 0032** in the Supabase SQL editor, then run `supabase/checks/0032_assertions.sql` (expect `ok: 0032_tournament_status assertions passed`).
3. Razorpay online entry fees: needs the owner's Razorpay account, KYC and keys (not started).
4. Legal wording switches (posters, organizer details, saved drafts, Turnstile): owner and lawyer.
5. G K N S / POWER SMASH organizer details: owner fills "Edit page details".
6. Confirm who authored PR #56 (feature/kiran) merged to main.
7. Organizer and scorer accounts: switch on only when the owner wants others to score.
8. BRAND.md still describes the pre-glass palette (docs only).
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
