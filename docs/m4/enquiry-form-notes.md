# Coverage enquiry form and inbox details (owner brief, 2026-12)

Slice: the "Book Tournament Coverage" enquiry form (/book) and the admin enquiry inbox. Branch `feature/premium-sports-media`, nothing committed. No migration: every new answer is stored in the existing `payload` column of `public.leads`.

## What changed and why

**1. The form is now three short, phone-friendly steps** (`src/lib/forms/defs/coverage.ts`). The owner asked for a simple form in plain English.

| Step | Fields (label on screen) |
|---|---|
| 1 Your details | Your name (required); Academy, club or organisation name (optional); Phone or WhatsApp number (required); Email (optional) |
| 2 Your event | Tournament or event name (required); Tournament location (required by the form; hint "Venue and town, for example: ABC Indoor Stadium, Erode"); First day (required); Last day (if more than one day) (optional, cannot be before the first day); Expected coverage days (required, 1 to 30) |
| 3 Coverage you need | Required coverage: Full tournament, Finals, Semifinals, Quarterfinals, Highlights, Reels and Shorts, Other (tick at least one); the filming-permission question (kept unchanged, D-019/D-105); Additional details (optional, but required when "Other" is ticked: "Tell us what other coverage you need.") |

- Removed from the form: package, live stream, add-ons, level, courts, categories, expected entries, organizer, contact preference, budget, district. The contract still accepts all of them as optional, so a payload from a tab opened before the change is not refused.
- `/book/?package=<key>` (the Services buttons) is harmless: the form has no preset, so nothing is filled. `coverageForm()` still accepts the old `{ packages, addOns }` argument (ignored), so `book.astro` compiles unchanged.
- Engine additions (small, generic): a tick-box rule `checkTicks` in `rules.ts` (required = at least one; only offered values; each once; no more than the options), a `requiredWhen` field property (`notes` required while "Other" is ticked), the WhatsApp fallback summary now lists the names of ticked boxes, and a required tick-box group shows its error on the boxes (`ChoiceField.tsx`; it also carries `data-required` for the browser tests).

**2. Contract.** `COVERAGE_NEEDS` and `COVERAGE_NEED_LABELS` in `src/lib/contracts/lead-constants.ts`. Coverage `serviceKeys` is now `z.array(z.enum(COVERAGE_NEEDS)).max(7)`, optional, and a value sent twice is `invalid` (the client rule is the same; parity tests cover it). `docs/m1/leads-api.md` updated.

**3. Honest wording: an enquiry, not a booking.**
- Send button: "Send enquiry". Status line: "Sending your coverage enquiry...".
- Thank-you screen: heading unchanged ("Thank you. We have received it."), then a highlighted line: "This is an enquiry, not a booking. We will contact you to discuss your dates, location and charges. Your coverage is confirmed only after that." The WhatsApp button stays. What happens next: "We read your enquiry and get in touch on WhatsApp or by phone." / "We talk through your dates, the location, the coverage you need and our charges." / "Nothing is booked until you say yes."
- WhatsApp text after sending: "Hi Power Smash, I just sent a coverage enquiry on your website. My reference is PS-YYYY-XXXXXX." If sending fails: "Hi Power Smash, I tried to send a coverage enquiry on your website but it did not go through." plus the event lines and the coverage needed.

**4. The owner can now see what the visitor asked for.** `INBOX_COLUMNS` selects `payload`, `budget_range` and `contact_preference`; `InboxLead` carries them. Each inbox card shows a **Details** block (`src/lib/inbox/details.ts`): Tournament, Location, Dates (one line, for example "10–11 February 2027"), Coverage days, Coverage needed (by name), Written permission to film, then budget and contact preference, any other stored answer (labelled from its name, so older enquiries and other kinds show everything), and the visitor's own words last (Message, Additional details). The CSV export has a new last column, **Details**, with one "Label: value" per line. The owner's own notes on the card are now labelled "Your notes:" so they are not mistaken for the visitor's. The WhatsApp reply button says "(asked for a phone call)" or "(asked for email)" only when the visitor chose that; it no longer says "asked for other contact" for every enquiry that had no preference question. Admin-only data; nothing reaches a public page. The fictional memory seed has payloads so the preview shows details.

## Test results (2026-12-25)

- `npx vitest run tests/forms tests/leads tests/inbox` (heavy lock): **32 files, 682 tests, all passed**. New: `tests/inbox/details.test.ts`; new cases in validation, parity, flow, payload, page-config, WhatsApp, contract and handler tests.
- Neighbouring suites (`tests/admin tests/admin-ui tests/notify tests/site tests/legal`): 1,604 passed, 7 failed in 3 files, all from other work in progress, not this slice: `tests/legal/features.test.ts` (youtubeEmbeds switched on, D-173), `tests/site/urls.test.ts` (the new `/videos/` route), `tests/admin/rls-matrix-schema.test.ts` (the new migration 0041).
- `npx astro check`: 3 errors, none in this slice: `src/admin/AdminApp.tsx:41` (imports `./screens/Website`, not there yet) and `src/lib/site-content/rules.ts:104` (two implicit `any`).
- Playwright was not run (browsers not installed). `tests/e2e/helpers.ts` `fillCurrentStep` now ticks the first box of a required tick-box group, so the "full valid send" test can pass on /book.

## For the page owners and the lead

- `src/pages/book.astro` (not edited, page owner): the section title "Coverage booking form" should become "Coverage enquiry form"; the aside bullet "Step 1 asks only for the basics: the tournament name, the first day, your name and your phone number." and "You can pick a package..." no longer match the form. The call can become `coverageForm()`.
- `src/components/site/whatsappText.ts` (not edited): the /book text "I would like to book coverage for my tournament." could read "I would like to ask about coverage for my tournament."
- CHANGELOG and DECISIONS: not edited (the lead merges them). Suggested decision: the coverage form follows the owner's brief of 2026-12; `serviceKeys` is an allow-list; the removed fields stay optional in the contract; the wording says enquiry, never booking.
- New coverage enquiries carry no district, so the opt-in Telegram alert (phone link switched on) shows no district line for them. The default alert is unchanged.
