# UI and UX audit, issue checklist and test report

Branch `feature/ui-redesign`, December 2026. Nothing here is live until the owner says yes.

## 1. How the audit was done

- 42 public pages and every admin area (18 areas and 13 deeper screens) were loaded with made-up data at 1920, 1440, 1366, 768, 390 and 360 px.
- At each size a script measured sideways scrolling, text off the screen, clipped text, text under 12 px, touch targets under 44 px, fields without a label, pictures without a description, broken pictures and heading order.
- Each kind of page was then looked at by eye at 1366 to 1440 px and at 390 px.

## 2. Issue checklist

Severity: **A** breaks something or hides a feature, **B** clearly hurts use, **C** polish.
Status is filled in at the end of the work: done, or left with the reason.

| No. | Sev. | Where | Issue | Status |
|---|---|---|---|---|
| 1 | A | Header, every public page, 1440 px and up | The menu row is wider than the screen since "Players" joined it: the page scrolls sideways (88 px at 1440) and the WhatsApp button is cut off | Done: wider header bar, 15 px links, no letter-spacing; 0 px sideways at every size |
| 2 | B | Header, 1024 to 1439 px | Ordinary laptops (1366 px) get only a phone-style menu button | Done: the full menu row shows from 1344 px |
| 3 | B | Phone bottom bar | Labels are 10 px capitals, below the 12 px floor of the design rules | Done: 12 px, normal case |
| 4 | B | Phone bottom bar | Spectators have no way to live scores or draws from it | Done: a Live tab, only while the site carries the live scores page |
| 5 | B | Tournament and event pages | Flat bright-green banner that no other page uses: it reads as another website | Done: the same dark band as every other page |
| 6 | B | Live scores | With no match on, the page is blank under the title: no message and nowhere to go | Done: a message with links to draws and tournaments; it leaves by itself when a match is on |
| 7 | C | Match videos list | Heading order jumps from level 1 to level 3 | False alarm: the page has a level 2 heading for screen readers that the script did not count |
| 8 | A | Admin menu | Competitions, live scoring, tournaments and registrations are hidden under "More" on every screen size | Done: grouped side menu with every area; Competitions and Scoring are in the phone bar |
| 9 | B | Admin, desktop | Everything sits in one 720 px column with more than half of a wide screen empty | Done: boards and lists use up to 1344 px, forms keep a readable width |
| 10 | A | Admin dashboard | Shows only video and duplicate counts: no tournaments, players, matches, fixtures or quick actions | Done |
| 11 | B | Admin "More" | 13 unrelated items in one long list, no groups, no icons | Done: five groups with icons |
| 12 | B | Tournament management | No sign of which step a tournament is at or what to do next | Done: seven steps, one "Next" button; the dashboard shows the same progress |
| 13 | B | Competition screens | A large "Update the website" box repeats on every screen and pushes the work below the fold | Done: one slim line at the end |
| 14 | B | Event screen | The entries, draw and matches tabs start below the fold on a laptop | Done: rules folded away, tabs in view on a 768 px high laptop |
| 15 | B | Live scoring | Score numerals are small, and on a phone the point buttons sit half under the menu bar | Done: numerals 56 to 88 px, point buttons at least 96 px high, both in view on a phone |
| 16 | B | Live scoring | The leader and the winner do not stand out | Done: lime numeral for the leader, lime banner for the winner |
| 17 | C | Live scoring | "Live" is a green tick like "done", while the website shows it red | Done: red with a dot |
| 18 | C | Live scoring | The OBS overlay row is only 21 px tall to tap | Done: 44 px |
| 19 | C | Admin videos and submissions | Heading order jumps from level 1 to level 3 | Done |
| 20 | B | Whole product | Three button shapes and three copies of the lime button style (website, forms, admin) | Done for all button styles: one set of lime tokens, one corner size |
| 21 | C | Whole product | Very round corners (18 to 32 px) and glossy fills make it look playful, not professional | Done: corners 8, 12, 16 and 20 px; flatter fills |
| 22 | C | Admin | Loading is a line of text and the page jumps when the data arrives | Done: grey placeholders of the same height |
| 23 | C | Admin sign-in | Bare form at the top of an empty page | Done: centred card with the logo |
| 24 | C | Admin recent activity | Shows raw codes such as `competition.confirmResult` | Done: plain words |
| 25 | C | Admin styles | Old light-theme rules are still there but can never apply | Done: removed |
| 26 | C | Event pages at 360 px | A one-column list could grow 2 px wider than the screen | Done: found while re-measuring |
| 27 | B | Admin messages | "Saved" messages stayed on top of the score buttons until closed | Done: they leave after 8 seconds; errors and anything with Undo stay |
| 28 | B | Publishing a draw | While an event is still being set up, the publish button asked for confirmation and only then refused | Done: the button waits, and the step guide sends people to open the event first |

## 3. The design system (D-172)

One dark, glass look for the website and the admin. Source of truth: `src/styles/tokens.css` and `src/styles/glass.css`; `src/admin/admin.css` only adds admin parts and uses the same tokens.

- Corners: 8 px small, 12 px buttons and inputs, 16 px cards, 20 px large panels.
- Main button: `--ps-lime-fill`, `--ps-lime-fill-hover`, `--ps-lime-shadow`, `--ps-lime-shadow-hover`. Labels in normal case.
- Status: red with a dot is live, green with a tick is done or confirmed, amber is waiting, grey is neutral.
- Brand colours, fonts and logo are unchanged.

## 4. What changed, module by module

- Website: header, phone bar, tournament band and tabs, tournament figures, live scores page, buttons and corners everywhere.
- Admin: grouped menu, dashboard, More, sign-in, loading states, lists in two or three columns.
- Tournaments: seven steps (tournament, events, players, draws, schedule, scores, results online) with one next action.
- Live scoring: score board, point buttons, live badge, winner banner, compact phone header.
- Nothing changed in the database, the server functions, the scoring rules, sign-in or permissions. No new package.

## 5. Regression test report

| Check | Result |
|---|---|
| Automatic tests | 5,913 passed, 0 failed, 45 skipped by their own conditions (no test was switched off in this work) |
| Type check | 0 errors |
| Build and page size budget | Built; every page inside the 80 KiB script budget |
| Measured at 1920, 1440, 1366, 768, 390, 360 px | 42 public pages and 32 admin screens: no sideways scrolling, no text under 12 px, no cut-off text |
| Brand checks (`brand-contrast`, `brand-tokens-check`) | The same 1 and 6 old mismatches as the live version, none new |

Tried by hand in the admin with made-up data (memory only, not the real database), at 1366 px: new tournament, new event, a pasted list of 4 players, make the draw, publish refused while the event is not open, open it, publish (3 matches), add 2 courts, plan times, score a match point by point, undo, minus one, the double-tap guard, change of game, finish and confirm, winner moves on in the draw. Organizer and umpire (scorer) see only their two areas, and no owner links.

Not tried by hand in this round: the public forms being sent, Google sign-in, real live scores over the internet, printing, and real phones (sizes were simulated in a desktop browser). The browser tests (Playwright) have never been run here: they need a browser download that the owner has to approve. The automatic tests cover the form rules, permissions and live scoring logic.

## 6. Remaining

- Side menu rows are 36 px high with a mouse (44 px on touch screens), so that more of the menu fits.
- On short laptop screens the side menu still scrolls inside itself to reach the last areas.
- The two brand check scripts still list old mismatches (colour names and fonts changed in earlier work).
- `docs/BRAND.md` still describes the first, light design in its older sections.

## 7. Ready for staging?

Ready for a preview. No migration, setting or key is needed, and going back is one revert of the merge. A push to the main branch goes straight to powersmash.in, so merging is the owner's decision.
