# Website content from the admin (D-173)

The owner's brief (2026-12-25): "Easy content management so the owner can update videos, images, service details, pricing, and contact links without editing code." This note is the technical record of the admin **Website** area and migration `0041_site_content.sql`. Owner steps: `docs/OWNER_TODO.md` OT-52.

## What the owner gets

Admin, menu group "Videos and pages", area **Website** (route `#/website`), four tabs:

| Tab | What | Saves through |
|---|---|---|
| Video gallery | Add a video (paste a YouTube link or id; a `/shorts/` link ticks "Vertical Short or Reel"), title exactly as on YouTube (D-016), label (Final, Semifinal, Quarterfinal, Highlights, Rally Shorts, Full match, Other; the owner must choose, nothing is guessed), tournament, year, "Show on the Home page", Move up/down, Remove, thumbnail and "Open on YouTube". Review and save with the Confirm dialog. | `website.saveGallery` -> `admin_save_gallery` |
| Services and charges | The five services (name, summary, 1 to 6 "what you receive" lines) and the coverage charges (one-day charge from/to typed in rupees, kept as integer paise; what it depends on; travel, food and estimate notes). Each part has "Go back to the website's default wording". | `website.saveContent` -> `admin_save_site_content` |
| Contact links | YouTube channel, Instagram profile, Facebook page, WhatsApp community link (optional), each with "Open to check". Reset as above. | `website.saveContent` -> `admin_save_site_content` |
| Home page photo | One optional photo (Home, reused on About) with a required description. | `website.saveMedia` -> Storage copy + `admin_save_site_media` |

A warning box on top of every tab (`CONTENT_SWITCH_NOTE`, `src/admin/screens/website/logic.ts`) says that saved content is not public until the one-time "Website content from the admin" switch (`PS_CONTENT_SOURCE`) is on, and then shows after "Update the website". **Remove that note in the change that switches the source on** (same pattern as `LIVE_SWITCH_NOTE`). A save does not dispatch a rebuild by itself.

## Data (migration 0041)

- `public.site_content`: one row (`id = 1`), jsonb columns `services`, `pricing`, `contact`, `media`; each **NULL = the code default for that part** (`src/content/site-content.ts`). Seeded with nulls, so applying the migration changes nothing visible.
- `public.gallery_videos`: `video_id` (11-char check, primary key), `title` (trimmed, 1-100, no control characters), `label` (the `GALLERY_LABELS` list), `tournament` (nullable, 1-100), `year` (nullable, 2015-2100), `is_short`, `featured`, `position` (unique, 0-119), `updated_at`, `updated_by`.
- RLS on, no policies, everything revoked, `select` to `service_role` only. Public reads only through `api.public_site_content` (`services, pricing, contact, media`, the one row) and `api.public_gallery_videos` (`video_id, title, label, tournament, year, is_short, featured, position`), both `security_barrier`, granted to anon and authenticated.
- Functions (SECURITY DEFINER, `search_path = ''`, `app.require_owner` first, a reason required, revoked from public/anon/authenticated, `execute` to `service_role`):
  - `admin_save_site_content(p_actor, p_services, p_pricing, p_contact, p_reason)`: all three parts at once (NULL = default). Unknown keys refused, JSON types checked, never coerced (an untrimmed text is refused, not trimmed; a charge must be a JSON integer). Audit `save_site_content` with the changed part names, which parts are the owner's own, and the charge in paise; never the wording or the links.
  - `admin_save_gallery(p_actor, p_videos, p_reason)`: the whole list in order (replace, like `admin_save_live`), the content row locked as a mutex. Audit `save_gallery` with counts only, never a title.
  - `admin_save_site_media(p_actor, p_media, p_reason)`: NULL or exactly `{"heroImage": {"path": "<32 hex>.jpg", "alt": "..."}}`. Audit `save_site_media` with the old and new file names, never the description.
  - All three: an unchanged save returns `fields: []` and writes and audits nothing; a change calls `app.mark_dirty`.
- Helpers `app.site_text_ok`, `app.site_paise_ok`, `app.site_link_ok` (false, never null, for a missing value).
- Also changed: `supabase/checks/0006_assertions.sql` (the two views added to the api allow-list), `scripts/anon-harness.mjs` (the two tables denied, the two views select-only; the content view's probe column is `services` with sample `'0'`, which is valid JSON, so the write probes reach the permission check), `src/lib/admin/policy.ts` RLS matrix, `tests/admin/rls-matrix-schema.test.ts` (31 api views), `tests/admin/policy.test.ts`.
- `supabase/checks/0041_assertions.sql`: structure (RLS, grants, columns, seeded row, function flags) and a rolled-back behaviour run with fictional values (owner check, about 45 refusals, saves, unchanged saves, reset to NULL, the views as anon, gallery reorder and clear, photo set and removed, audits without wording, dirty flag).
- **Not executed yet**: no local PostgreSQL is installed (`tools/pg/` is absent; installing it needs the owner's yes), so the SQL was checked statically (`tests/supabase/site-content-migration.test.ts`, the structure tests) and by careful review. The first paste into the dev project (OT-52 step 1) is the real test, as for every migration.

## One set of rules (`src/lib/site-content/rules.ts`)

Pure and shared by the screens, the request handling (both stores, through `src/lib/admin/site-content/service.ts`), the build loader and the SQL:

- services: exactly `SERVICE_KEYS` in order; text typed over several lines is kept as one paragraph (white space collapsed).
- charges: whole paise, `0 < min <= max <= SITE_CONTENT_LIMITS.dayChargeMaxPaise` (typo guard); four required notes (1-300). No amount is ever defaulted (D-020/D-021); travel and food are notes only.
- contact links: https only, rebuilt in one plain form (`CONTACT_LINK_SOURCES`; the SQL contains the identical pattern text, a test compares them): `https://www.youtube.com/@handle` (ASCII handle) or `/channel/<id>`; `https://www.instagram.com/<name>/`; `https://www.facebook.com/<page>` (up to three parts) or `/profile.php?id=<digits>`; `https://chat.whatsapp.com/<code>` or `https://whatsapp.com/channel/<id>`, or null. Sharing extras (`?si=`, `?igsh=`) are dropped; `wa.me` is refused (it carries a phone number, D-029).
- gallery: at most 120, `videoIdFrom` (from `src/lib/live/rules.ts`) on pasted links, no duplicates, title 1-100 trimmed with no control character or separator, label from the list, tournament 1-100 or null, year 2015-2100 or null.
- photo: `<32 hex>.jpg` (`POSTER_FILE`) and a description 1-150.
- `*Problems()` functions check stored values for the build (types, keys, limits, patterns) and produce readable sentences.
- The code defaults pass the rules unchanged (a test), so the admin can show and save them as they are.

## Build source (`src/lib/site-content/source.ts`)

`loadSiteContent()` is unchanged (no arguments, cached per build). `readSiteContent(env, fetch)`: the file unless `PS_CONTENT_SOURCE` is exactly `supabase` with `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY`; then the two views with explicit columns, `accept-profile: api`, the publishable key, a `*.supabase.co` address check, and HTTP status only in errors. A NULL part falls back to that part of the file default; the gallery is read with `limit=121` so an over-long list is reported; `media` becomes `{ heroImage: { url, alt } | null }` with the URL built by `publicPosterUrl` (fail closed). Any failed, non-JSON, non-list or malformed read throws (the build fails, it never shows stale or half-checked content). The file source returns `defaultSiteContent` (no `media`; pages treat absent as no photo).

`PS_CONTENT_SOURCE: ${{ vars.PS_CONTENT_SOURCE }}` is passed by `.github/workflows/deploy.yml` only. It is deliberately **not** set in `preview.yml`: the dev database may not have 0041, and a failed read fails the build. Also listed in `.env.example` and `docs/SECRETS.md`. No script keeps an allow-list of build variables (`PS_LIVE_SOURCE` appears only in those three places), so nothing else needed registering.

## Admin wiring

- `src/lib/admin/site-content/`: `types.ts` (`SiteContentAdminStore`, backend interface), `schemas.ts` (zod, generous bounds; `SITE_CONTENT_ACTION_KINDS`; `SITE_CONTENT_RPCS`), `service.ts` (validates first, so a refused form makes no database call; merges the parts the screen did not send from the stored row; skips unchanged saves; maps a missing table or function to "This needs the latest database update ..."), `memory-backend.ts` (fictional seed: text parts NULL, four invented videos with ids `AAAAAAAAAA1`..`4`), `supabase-backend.ts` (explicit columns; the RPCs with the verified actor; the photo uses the store's existing `copyPosterToPublic` and `publicPosterUrl`).
- Shared files, self-contained blocks only: `src/lib/admin/types.ts` (AdminStore extends `SiteContentAdminStore`), `policy.ts` (owner-only actions `website.content`, `website.saveContent`, `website.gallery`, `website.saveGallery`, `website.saveMedia`; RLS matrix rows), `handler.ts` (schemas and switch cases; same auth, aal2 and role checks as every action; organizers and scorers are refused by `storeFor`), `http-store.ts`, `memory-store.ts` (state slot, wiring in `wireWaves`), `supabase-store.ts` (service wiring; the three RPCs on the detail list so their own INVALID sentences reach the form), `src/admin/messages.ts`, `src/admin/AdminApp.tsx` (lazy `./screens/Website`).
- Screens: `src/admin/screens/Website.tsx` (entry, tabs, note, "Update the website") and `src/admin/screens/website/` (`Gallery.tsx`, `Services.tsx`, `Contact.tsx`, `Photo.tsx`, `logic.ts`, `shared.tsx`). Only the existing UI kit and admin styles; no new CSS. A save updates the screen from the answer instead of reloading it, so unsaved edits in the other form of the same tab survive.

## The Home page photo (stretch, done)

Reuses the tournament-poster path end to end, so no new storage, bucket, endpoint or secret: the browser redraws the picture (`sendPoster`, `src/lib/forms/poster-picture.ts`, which also strips GPS data) and posts it to `POST /api/poster-upload` (private bucket `poster-uploads`, rate-limited); "Save the photo" copies it to the public bucket `tournament-posters` (`copyPosterToPublic`) and then calls `admin_save_site_media` with the file name and the required description. A description-only change does not copy again; a failed copy records nothing (`PHOTO_NOT_COPIED`). The build builds the URL from the file name (`publicPosterUrl`), and the CSP already allows the Supabase origin for images. In the preview (memory store) uploads do not work and the screen says so. Note for later: the file lives in the bucket named `tournament-posters`; a dedicated bucket would need a storage migration and owner steps, which was not worth it for one picture.

## Tests (fictional data only)

- `tests/site-content/rules.test.ts` (22), `source.test.ts` (7), `admin.test.ts` (17: policy, memory store through the real handler, Supabase store against a fake PostgREST and Storage, missing-migration message, database sentence), `website-logic.test.ts` (screens' pure helpers).
- `tests/supabase/site-content-migration.test.ts` (views, limits, labels, keys, link patterns, grants, signatures, audits, harness manifest, check file).
- `tests/admin-ui/website-render.test.ts` (server render of the four tabs and the menu).

## Open points for the lead

- Remove `CONTENT_SWITCH_NOTE` (and the "not on the site until" wording of `savedText`) when `PS_CONTENT_SOURCE=supabase` is set.
- The pages already read `content.media?.heroImage` (`url`, `alt`); with the file source `media` is absent.
- An empty gallery means "show the channel's latest uploads" (the type's contract); the admin says so.
- No concurrency token: one owner edits; the gallery function serializes saves with a row lock.
