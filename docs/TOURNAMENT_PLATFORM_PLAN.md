# Tournament platform plan (audit and phases)

Written 2026-12-18 from the owner's brief "TournamentSoftware-inspired tournament management". The brief takes ideas from that kind of site
(tournament hub, draws, matches by day, player pages); it does not copy its name, look or text. Nothing here is built yet: each phase
waits for the owner's yes, ends with tests and a preview walk-through, and asks again before any commit, database change or deploy.

## 1. What already exists (audited, keep and reuse)

| Brief item | Status | Where |
|---|---|---|
| Tournaments created and managed by the owner | Built | More, Tournaments; "New tournament" (D-133) |
| Events MS, WS, MD, WD, XD, junior BS, GS, BD, GD, age groups | Built | `tournament_events` (migration 0017), Competitions, New event |
| Formats: knockout, round robin, groups then knockout | Built (see gaps) | `src/lib/competition/draws/` |
| Add players by hand, one record per person | Built | Players, Add player; entries search the same `players` table (no duplicates) |
| Doubles partners | Built | Entries, Add an entry (two players) |
| Seeds, byes, separation of same-club players | Built | Seeds; `draws/single-elimination.ts`, `separation.ts` |
| Automatic draw, repeatable by draw number | Built | The draw, Make the draw |
| Publish the draw | Built | Publish the draw |
| Courts, venues, several days, match length, rest between matches | Built | courts and schedule, Plan the order of play |
| Scores by hand, game by game | Built | Results (record, then confirm) |
| Winners move to the next round automatically | Built | `brackets/index.ts`: a confirmed result advances its winner |
| Live point-by-point scoring by scorers, instant public updates | Built | Live scoring; Supabase Realtime (0021, 0027) |
| Owner, organizer and scorer roles | Built | Accounts (0019) |
| Public tournament page, event page with entries, bracket, order of play, results, live scores | Built | `/competitions/` |
| Rankings | Built | Rankings and points table |
| Player registration for events | Built | `/register/...` (0020) |
| "Update the website" button | Built, not switched on | D-134: needs the GitHub token and two Vercel settings |

## 2. What is missing

Public site
1. **Round-robin and group standings** (played, won, lost, games, points, position). Groups today show only the list of entries.
2. **Match numbers** on the order of play and results.
3. **Winners and podium** (winner, runner-up, semi-finalists) per event and per tournament (earlier plan step 3).
4. **Tournament overview**: dates, venue, events, number of players and matches, matches played and left, courts; and on `/competitions/` the
   tabs Upcoming / On now / Completed (earlier plan step 4).
5. **All matches of a tournament in one place**, by day, with filters for event, court and player name. Today the order of play is per event.
6. **Players of a tournament** with search and filters, and on a player's page the tournaments, events, partners and results they played.
   Today `/players/` lists only players with a filmed match (the video archive).
7. **Draws that update without a rebuild.** Draws, results and order of play are built into the pages ahead of time, so they change only after
   "Update the website" (live scores already update instantly).
8. **Easier draws on a phone**: one round at a time with next / previous, and "find a player" in the draw.
9. **Share buttons** on tournament, event, player and match pages (WhatsApp and copy link).

Admin
10. **Import players and entries from a spreadsheet** (CSV; see decision B), matching existing players so nobody is added twice.
11. **Edit the draw by hand** before publishing: swap two players or move one into an empty place (earlier plan step 5).
12. **Groups then knockout, automatically**: today the knockout stage after the groups is added by hand (`lib/admin/competition/draw.ts`
    says so); it needs the group standings from item 1.
13. **Unpublish**: take a published draw or order of play back to draft, and hide a tournament's pages again.
14. **Draw announcement time**: publish a draw at a set time (earlier plan step 6).

## 3. Rules that stay

- **Protected players (D-012)**: anyone not confirmed as an adult shows as "Protected player": no name, no profile, not in search. The player
  list and player pages follow this; to show a name, the owner uses Players, Confirm as adult.
- No price, fee or real person's data in tests or previews; fictional data only.
- Every database change is a new numbered migration with row-level security, explicit grants, an assertions file, and owner-only audited
  functions; the owner applies it in Supabase only after a yes.
- Page JavaScript stays inside the 80 KiB budget per page; pages stay fast on a cheap phone.

## 4. Decisions for the owner (defaults in bold)

- **A. How draws and results reach the website.** **Pages load the latest draw, results and order of play from the database when they open and
  refresh every 30 seconds while open** (no rebuild needed, free plans, the built page stays for Google); or rely on the "Update the website"
  button only (2 to 3 minutes per press, needs the token setup).
- **B. Spreadsheet import.** **CSV files** (Excel and Google Sheets both "Save as CSV"; a template is provided; no new software); or direct
  Excel `.xlsx` files (needs an extra library, an "ask first" install).
- **C. Where the work lives.** **A new branch `feature/tournament-platform` from `main`**, separate from the glass redesign branch, so either
  can go live without the other (both are small enough to combine later).

## 5. Phases

Each phase: build, unit tests, `npm run check`, build, build-output tests, JS budget, preview walk-through at phone, tablet and desktop sizes
with fictional data, then a report and the owner's yes before commit. No production change without a separate yes.

### Phase 1. Tournament hub and results (no database change) — built 2026-12-18 (D-136)
- Standings tables for round-robin events and groups (pure function with tests; ties by wins, then the match between two level entries,
  then game difference and point difference; see D-136, changed by D-162).
- Match numbers on the order of play and results.
- Winners and podium per event; champions list on the tournament page.
- Tournament overview with figures; Upcoming / On now / Completed on `/competitions/`.
- A "Matches" page per tournament: every match by day and court, filters for event, court and player name.

### Phase 2. Pages that update themselves (no database change expected)
- Event and tournament pages fetch the latest matches, games and draw from the existing public views (`api.public_competition_*`) and
  refresh while open; brackets, standings and podiums recompute in the browser from the same code the build uses.
- Falls back to the built page if the database cannot be reached.

### Phase 3. Players (one database change: a public view of tournament players, protected players masked in SQL)
- Players tab on each tournament with search and filters (event, club or city).
- Player pages show tournaments, events, partners, results and win-loss, using the existing `stats/player-stats.ts`.
- Adult-confirmed tournament players appear in the player directory even without a filmed match.

### Phase 4. Admin power tools (one migration, 0029)
- CSV import of players and entries: upload, preview every row, "same as existing player X?" matches by name and city, fix or skip
  rows, then import in one step.
- Edit the draw by hand before publishing (swap, move, set a bye).
- Groups then knockout: one button fills the knockout stage from the final group standings.
- Unpublish a draw or order of play; hide a tournament's pages.
- Draw announcement time.

### Phase 5. Phone draws and sharing
- Bracket one round at a time on phones with next and previous, "find a player" that highlights their path.
- Share buttons (WhatsApp share text through `waShareLink()`, copy link) on tournament, event, player and match pages.
- Sorting on the standings, players and matches tables.

## 6. Order and size

Phase 1 first (largest visible gain, no database risk), then 2, 4, 3, 5. Phases 3 and 4 each add one migration that the owner applies.
