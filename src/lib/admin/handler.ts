// Pure admin request handler (D-006). The Astro route src/pages/api/admin/[action].ts only builds the dependencies and calls this.
// Every action: POST only, JSON body capped at 64 KB, strict zod validation, origin check, then auth (JWT, aal2, role, policy),
// then the store. Failures return short generic bodies; nothing from the database or GitHub is echoed back on errors.
import { LISTING_DETAIL_FIELDS, type ListingDetailField } from '../contracts/listing-details';
import { z } from 'zod';
import { AGE_STATUSES, SUPPRESSION_KINDS, TOURNAMENT_LEVELS } from '../archive/types';
import { CATEGORIES } from '../parser/types';
import { LEAD_STATUSES } from '../inbox/status';
import { authorizeEnrolCheckPlatform, authorizePlatform, authorizeSessionRole, type PlatformAuthDeps } from './auth';
import { isStaffWideAction } from './accounts/access';
import { ACCOUNT_SCHEMAS } from './accounts/schemas';
import { createScopedCompetitionStore, createScopedLiveScoringStore, type ScopeDeps } from './accounts/scoped-store';
import { isScopedRole } from './accounts/types';
import { ENTRY_PAYMENT_STATUSES } from './competition/types';
import { INTERNATIONAL_ACTION_SCHEMAS } from './international/schemas';
import { LIVE_SCORING_SCHEMAS } from './live-scoring/schemas';
import { NOTICES_ACTION_SCHEMAS } from './notices/schemas';
import { REGISTRATION_ACTION_SCHEMAS } from './registration/schemas';
import { RETENTION_ACTION_SCHEMAS } from '../retention/schemas';
import { SITE_CONTENT_ACTION_SCHEMAS } from './site-content/schemas';
import type { DispatchFn, DispatchKind } from './dispatch';
import { ADMIN_ACTIONS, ENROL_CHECK_ACTION, isAdminAction, SESSION_ROLE_ACTION, type AdminActionName } from './policy';
import { PARSED_FIELDS, PROTECTED_MODE_KEYS, type Actor, type AdminErrorCode, type AdminStore, type StoreResult } from './types';

export interface AdminHandlerDeps {
  /** `organizerAccountsEnabled` = ORGANIZER_ACCOUNTS_ENABLED exactly 'true' (D-108); absent = off: only the owner (and editors, when on). */
  auth: Omit<PlatformAuthDeps, 'organizerAccountsEnabled'> & { organizerAccountsEnabled?: boolean };
  /**
   * The per-tournament check BEFORE the store for organizers and scorers (accounts/scoped-store.ts): their active assignments and the
   * tournament of each record, read fresh per request. null or absent = an organizer or scorer is refused every competition action.
   */
  scope?: ScopeDeps | null;
  store: AdminStore;
  /** null = REBUILD_DISPATCH_TOKEN etc. not configured: dispatching answers `not_configured`, never silently succeeds. */
  dispatch: DispatchFn | null;
  /** Origins allowed to call (the admin hostname). Same-origin requests are always fine. */
  allowedOrigins: readonly string[];
  /** Number of MFA factors the user already has (GoTrue admin API, service key). null = not configured: enrolment is then never offered. */
  factorCount?: ((userId: string) => Promise<number>) | null;
}

const MAX_BODY = 64 * 1024;

const uuid = z.uuid();
const reason = z.string().trim().min(3).max(500);
const videoId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const fieldEnum = z.enum(PARSED_FIELDS);
const shortText = z.string().trim().max(200);
const modeEnum = z.enum(['noindex_minimal', 'hidden']);
const ageNoAdult = z.enum(AGE_STATUSES.filter((s) => s !== 'adult_confirmed') as ['unknown', 'minor_suspected', 'minor_confirmed']);

const empty = z.object({}).strict();
const page = z.object({ limit: z.number().int().min(1).max(100).default(50), offset: z.number().int().min(0).max(100_000).default(0) }).strict();

// competitions (D-108 to D-114): generous bounds here; the exact rules are in src/lib/admin/competition (validate.ts, the engines) and the SQL
const nullableUuid = uuid.nullable();
const category = z.enum(CATEGORIES);
const ageGroup = z.string().trim().max(20).nullable().transform((v) => (v === '' ? null : v));
const sideEnum = z.enum(['A', 'B']);
const roundCode = z.enum(['F', 'SF', 'QF', 'R16', 'R32', 'R64', 'R128', '3P', 'group', 'league']);
const groupLabel = z.string().regex(/^[A-Z]{1,2}$/).nullable();
const revision = z.number().int().min(1).max(1_000_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const smallInt = (min: number, max: number) => z.number().int().min(min).max(max);
const ruleset = z
  .object({ gamesToWin: smallInt(1, 3), pointsToWin: smallInt(1, 30), winBy: smallInt(1, 10), pointCap: smallInt(1, 30).nullable(), intervalAt: smallInt(1, 29).nullable(), changeEndsInDecidingGameAt: smallInt(1, 29).nullable() }) // D-147: the same limits as 0017 app.competition_ruleset_problem
  .strict();

const COMPETITION_SCHEMAS = {
  'competition.tournaments': empty,
  'competition.event': z.object({ eventId: uuid }).strict(),
  'competition.courts': z.object({ tournamentId: uuid }).strict(),
  'competition.rankings': empty,
  'competition.ranking': z.object({ snapshotId: uuid }).strict(),
  'competition.settings': empty,
  'competition.saveEvent': z
    .object({ id: nullableUuid, tournamentId: uuid, category, ageGroup, format: z.enum(['knockout', 'round_robin', 'groups_knockout']), ruleset, capacity: smallInt(0, 100_000).nullable(), status: z.enum(['draft', 'open', 'closed']), reason })
    .strict(),
  'competition.addEntry': z.object({ eventId: uuid, players: z.array(uuid).min(1).max(2), seed: smallInt(1, 256).nullable(), status: z.enum(['pending', 'confirmed', 'waitlisted']), reason }).strict(),
  'competition.withdrawEntry': z.object({ entryId: uuid, reason }).strict(),
  'competition.deleteEvent': z.object({ eventId: uuid, reason }).strict(),
  'competition.setEntry': z.object({ entryId: uuid, status: z.enum(['pending', 'confirmed', 'waitlisted', 'rejected']), seed: smallInt(1, 256).nullable(), reason }).strict(),
  'competition.generateDraw': z
    .object({ eventId: uuid, seed: smallInt(0, 4294967295).nullable().optional(), separateClubs: z.boolean(), separateDistricts: z.boolean().optional(), seeds: smallInt(0, 64), groupCount: smallInt(1, 26).nullable().optional(), advancePerGroup: smallInt(1, 64).nullable().optional(), reason })
    .strict(),
  'competition.publishDraw': z.object({ eventId: uuid, drawId: uuid, reason }).strict(),
  'competition.makeKnockout': z
    .object({ eventId: uuid, advancePerGroup: smallInt(1, 64), places: z.array(z.object({ group: z.string().regex(/^[A-Z]{1,2}$/), place: smallInt(1, 64), entryId: uuid }).strict()).max(128).optional(), reason })
    .strict(),
  'competition.replaceDrawEntry': z.object({ eventId: uuid, oldEntryId: uuid, newEntryId: uuid, reason }).strict(),
  'competition.swapDrawPlaces': z.object({ eventId: uuid, drawId: uuid, a: smallInt(1, 1024), b: smallInt(1, 1024), reason }).strict(),
  'competition.syncMatches': z.object({ eventId: uuid, reason }).strict(),
  'competition.saveMatch': z
    .object({
      id: nullableUuid,
      expectedRevision: revision.nullable(),
      eventId: uuid,
      roundCode,
      matchNumber: smallInt(1, 9999),
      groupLabel,
      sideA: nullableUuid,
      sideB: nullableUuid,
      scheduledAt: z.iso.datetime({ offset: true }).nullable(),
      courtId: nullableUuid,
      reason,
    })
    .strict(),
  'competition.schedule': z
    .object({
      tournamentId: uuid,
      eventIds: z.array(uuid).min(1).max(50).optional(),
      windows: z.array(z.object({ date: isoDate, start: hhmm, end: hhmm }).strict()).min(1).max(14),
      durationMinutes: smallInt(5, 300),
      restMinutes: smallInt(0, 600),
      courtIds: z.array(uuid).min(1).max(64).optional(),
      moveScheduled: z.boolean().optional(),
      save: z.boolean(),
      expected: z.record(z.uuid(), revision).optional(),
      reason,
    })
    .strict(),
  'competition.recordResult': z
    .object({
      matchId: uuid,
      expectedRevision: revision,
      status: z.enum(['completed', 'walkover', 'retired', 'abandoned']),
      games: z.array(z.object({ a: smallInt(0, 99), b: smallInt(0, 99) }).strict()).max(5),
      walkoverWinner: sideEnum.nullable(),
      retiringSide: sideEnum.nullable(),
      reason,
    })
    .strict(),
  'competition.confirmResult': z.object({ matchId: uuid, expectedRevision: revision, reason }).strict(),
  'competition.computeRanking': z.object({ label: z.string().trim().min(2).max(120), category: category.nullable(), ageGroup, asOf: isoDate, reason }).strict(),
  'competition.publishRanking': z.object({ snapshotId: uuid, reason }).strict(),
  'competition.saveVenue': z.object({ id: nullableUuid, name: z.string().max(200), city: z.string().max(100).nullable(), reason }).strict(),
  'competition.saveCourt': z.object({ id: nullableUuid, tournamentId: uuid, venueId: nullableUuid, label: z.string().max(60), sort: smallInt(0, 999), reason }).strict(),
  // 0024: an organizer's player search (3 to 80 characters, 25 a page) and a new provisional player (a name only; the age is never sent)
  'competition.searchPlayers': z.object({ tournamentId: uuid, q: z.string().trim().min(3).max(80), limit: z.number().int().min(1).max(25).default(10), offset: z.number().int().min(0).max(500).default(0) }).strict(),
  'competition.createPlayer': z.object({ tournamentId: uuid, name: z.string().trim().min(2).max(80), reason }).strict(),
  // 0037: a match's YouTube link (read by competition/match-video.ts), the paid mark, the player pages switch, the clash report
  'competition.setMatchVideo': z.object({ matchId: uuid, url: z.string().max(500).nullable(), reason }).strict(),
  'competition.setEntryPayment': z.object({ entryId: uuid, status: z.enum(ENTRY_PAYMENT_STATUSES), reason }).strict(),
  'competition.setPlayerPagesPublic': z.object({ on: z.boolean(), reason }).strict(),
  'competition.getConflicts': z.object({ tournamentId: uuid, durationMinutes: smallInt(5, 300), restMinutes: smallInt(0, 600) }).strict(),
  'competition.approvePointsTable': z
    .object({
      label: z.string().max(200),
      levels: z.record(z.string().max(30), z.record(z.string().max(10), smallInt(0, 1_000_000))),
      windowDays: smallInt(1, 100_000),
      bestN: smallInt(1, 1000),
      reason,
    })
    .strict(),
} as const;

const SCHEMAS: Record<AdminActionName, z.ZodType> = {
  ...COMPETITION_SCHEMAS,
  // platform waves 4 and 5: each area exports its own strict schemas (src/lib/admin/<area>/schemas.ts)
  ...LIVE_SCORING_SCHEMAS,
  ...ACCOUNT_SCHEMAS,
  ...REGISTRATION_ACTION_SCHEMAS,
  ...INTERNATIONAL_ACTION_SCHEMAS,
  ...NOTICES_ACTION_SCHEMAS,
  // keep-for periods of registrations and email sign-ups (0025, D-028): owner only
  ...RETENTION_ACTION_SCHEMAS,
  // the admin "Website" area (D-173, 0041): generous bounds here; the exact rules are in src/lib/site-content/rules.ts
  ...SITE_CONTENT_ACTION_SCHEMAS,
  'dashboard': empty,
  'review.list': page,
  'review.resolve': z
    .object({
      videoId,
      decision: z.enum(['approve', 'ignore', 'keep_hidden']),
      changes: z.partialRecord(fieldEnum, shortText.nullable()).optional(),
      lockFields: z.array(fieldEnum).max(10).optional(),
      reason,
    })
    .strict(),
  'review.lock': z.object({ videoId, field: fieldEnum, locked: z.boolean() }).strict(),
  'players.search': z.object({ query: z.string().trim().max(80).default(''), limit: z.number().int().min(1).max(100).default(50), offset: z.number().int().min(0).max(100_000).default(0) }).strict(),
  'players.duplicates': z.object({ limit: z.number().int().min(1).max(200).default(50) }).strict(),
  'players.participants': z.object({ playerId: uuid, limit: z.number().int().min(1).max(500).default(200) }).strict(),
  'players.dismissDuplicate': z.object({ aId: uuid, bId: uuid, reason }).strict(),
  'players.merge': z.object({ keepId: uuid, dropId: uuid, reason, overrideReason: z.string().trim().min(3).max(500).optional() }).strict(),
  'players.split': z
    .object({ playerId: uuid, newDisplayName: z.string().trim().min(1).max(120), participantIds: z.array(uuid).min(1).max(200), moveAliasIds: z.array(uuid).max(50).optional(), reason })
    .strict(),
  'players.getProfile': z.object({ playerId: uuid }).strict(),
  // generous bounds here; the exact limits (60/120/600 after trimming) are checked by validatePlayerProfile and by the SQL
  'players.updateProfile': z.object({ playerId: uuid, district: z.string().max(200).nullable(), academy: z.string().max(400).nullable(), bio: z.string().max(2000).nullable(), reason }).strict(),
  'players.create': z.object({ name: z.string().max(200), reason }).strict(),
  'players.delete': z.object({ playerId: uuid, reason }).strict(),
  'players.rename': z.object({ playerId: uuid, newDisplayName: z.string().trim().min(1).max(120), keepOldAsAlias: z.boolean().optional(), reason }).strict(),
  'players.confirmAdult': z.object({ playerIds: z.array(uuid).min(1).max(200), evidence: z.string().trim().min(3).max(500), reason }).strict(),
  'profileRequests.list': empty,
  'profileRequests.resolve': z.object({ id: uuid, decision: z.enum(['resolve', 'reject']), reason }).strict(),
  'tournaments.candidates': empty,
  'tournaments.decide': z.object({ id: uuid, decision: z.enum(['promote', 'reject', 'hide']), reason }).strict(),
  'tournaments.setStatus': z.object({ id: uuid, status: z.enum(['published', 'completed', 'cancelled']), reason }).strict(),
  'tournaments.approved': empty,
  'tournaments.previewSubmission': z.object({ leadId: uuid }).strict(),
  'tournaments.addSubmission': z.object({ leadId: uuid, reason }).strict(),
  'tournaments.decideSubmission': z.object({ leadId: uuid, decision: z.enum(['approve', 'reject']), reason: z.string().max(500).nullable().optional() }).strict(),
  'tournaments.setRegion': z.object({ id: uuid, region: z.enum(['tamil_nadu', 'unknown']), reason }).strict(),
  'tournaments.listingDetails': z.object({ tournamentId: uuid }).strict(),
  // generous bounds here; the exact rules (lengths, no phone number, email or web address, https link) are in listing-details.ts and 0031
  'tournaments.setListingDetails': z
    .object({
      tournamentId: uuid,
      details: z.object(Object.fromEntries(LISTING_DETAIL_FIELDS.map((f) => [f, z.string().max(1000).nullable().optional()])) as Record<ListingDetailField, z.ZodOptional<z.ZodNullable<z.ZodString>>>).strict(),
      reason,
    })
    .strict(),
  // a poster already uploaded privately (its 32 hex id); null takes the poster off (D-167)
  'tournaments.attachPoster': z.object({ tournamentId: uuid, posterId: z.string().regex(/^[0-9a-f]{32}$/).nullable(), reason }).strict(),
  'tournaments.rules': z.object({ tournamentId: uuid }).strict(),
  // generous bounds here; the exact rules (3000 characters, no contact details, a real date) are in tournament-rules.ts and 0037
  'tournaments.setRules': z.object({ tournamentId: uuid, rulesText: z.string().max(6000).nullable(), registrationDeadline: z.string().max(20).nullable(), reason }).strict(),
  // generous bounds here; the exact rules (the submission's rule, a real first day) are in newTournamentRecord and the SQL (0028)
  'tournaments.create': z
    .object({ name: z.string().max(200), startDate: isoDate, endDate: isoDate.nullable().optional(), venue: z.string().max(300).nullable().optional(), city: z.string().max(200).nullable().optional(), district: z.string().max(200).nullable().optional(), reason })
    .strict(),
  'tournaments.permission': z.object({ tournamentId: uuid }).strict(),
  // generous bounds here; the exact rules (statuses, granted is complete, lengths, a past date) are in validatePermission
  'tournaments.setPermission': z
    .object({
      tournamentId: uuid,
      status: z.string().max(20),
      grantedByName: z.string().max(400).nullable(),
      grantedByRole: z.string().max(400).nullable(),
      grantedOn: z.string().max(20).nullable(),
      scopeFilming: z.boolean(),
      scopeYoutube: z.boolean(),
      scopeLiveStream: z.boolean(),
      scopeSponsorOverlays: z.boolean(),
      exclusivePartner: z.string().max(20),
      documentRef: z.string().max(1000).nullable(),
      reason,
    })
    .strict(),
  'tournaments.details': z.object({ id: uuid }).strict(),
  // generous bounds here; the exact rules (lengths, levels, categories, real dates, featured until today or later) are in validateTournamentEdit
  'tournaments.update': z
    .object({
      id: uuid,
      name: z.string().max(400),
      level: z.string().max(40).nullable(),
      city: z.string().max(200).nullable(),
      district: z.string().max(200).nullable(),
      venue: z.string().max(400).nullable(),
      startDate: z.string().max(20).nullable(),
      endDate: z.string().max(20).nullable(),
      categories: z.array(z.string().max(10)).max(20),
      isFeatured: z.boolean(),
      featuredUntil: z.string().max(20).nullable(),
      coveredByPowerSmash: z.boolean(),
      reason,
      expected: z
        .object({
          name: z.string().max(400),
          level: z.enum(TOURNAMENT_LEVELS).nullable(),
          city: z.string().max(200).nullable(),
          district: z.string().max(200).nullable(),
          venue: z.string().max(400).nullable(),
          startDate: z.string().max(20).nullable(),
          endDate: z.string().max(20).nullable(),
          categories: z.array(z.enum(CATEGORIES)).max(20),
          isFeatured: z.boolean(),
          featuredUntil: z.string().max(20).nullable(),
          coveredByPowerSmash: z.boolean(),
        })
        .strict(),
    })
    .strict(),
  'leads.list': z.object({ limit: z.number().int().min(1).max(500).default(200) }).strict(),
  'leads.update': z
    .object({
      id: uuid,
      to: z.enum(LEAD_STATUSES).optional(),
      lostReason: z.string().max(600).nullable().optional(),
      notes: z.string().max(2000).nullable().optional(),
      followUpOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      valuePaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
    })
    .strict(),
  'payments.list': z.object({ leadId: uuid }).strict(),
  'payments.mark': z
    .object({
      leadId: uuid,
      provider: z.string().max(30),
      providerRef: z.string().max(120).nullable().optional(),
      paidOn: z.string().max(10),
      grossPaise: z.number().int().min(0).max(10_000_000_000),
      gatewayFeePaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
      gstOnFeePaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
      tdsPaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
      tdsCertificateReceived: z.boolean().nullable().optional(),
      tdsCertificateOn: z.string().max(10).nullable().optional(),
      documentType: z.string().max(30),
      gstRegistered: z.boolean().nullable(),
      reverseCharge: z.boolean().nullable().optional(),
      invoiceTotalPaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
    })
    .strict(),
  'submissions.list': z.object({ limit: z.number().int().min(1).max(200).default(100) }).strict(),
  'submissions.review': z
    .object({ id: uuid, action: z.enum(['approve', 'reject', 'mark_uploaded']), reason: z.string().max(600).nullable().optional(), youtubeId: z.string().max(40).nullable().optional() })
    .strict(),
  'placements.list': empty,
  'placements.create': z
    .object({
      sponsorId: uuid,
      slot: z.string().max(60),
      scopeKey: z.string().max(80).nullable().optional(),
      creativeDesktopPath: z.string().max(200).nullable().optional(),
      creativeMobilePath: z.string().max(200).nullable().optional(),
      alt: z.string().max(300),
      headline: z.string().max(120).nullable().optional(),
      targetUrl: z.string().max(500),
      goSlug: z.string().max(80),
      startDate: z.string().max(10),
      endDate: z.string().max(10),
      priority: z.number().int().min(-1000).max(1000).optional(),
      label: z.string().max(20),
    })
    .strict(),
  'placements.setStatus': z.object({ id: uuid, status: z.enum(['active', 'paused', 'ended']) }).strict(),
  'products.list': empty,
  'live.get': empty,
  // generous bounds here; the exact rules (ids or YouTube links, 20 streams, 100-character titles, real dates) are in validateLiveEdit
  'live.save': z.object({ pinned: z.string().max(300).nullable(), past: z.array(z.object({ video: z.string().max(300), title: z.string().max(400), date: z.string().max(20).nullable() }).strict()).max(40), reason }).strict(),
  'products.save': z
    .object({
      slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(80),
      name: z.string().max(200),
      summary: z.string().max(600),
      priceType: z.string().max(20),
      priceRupees: z.string().max(30).nullable().optional(),
      pricePaise: z.number().int().min(0).max(10_000_000_000).nullable().optional(),
      gstInclusive: z.boolean().nullable().optional(),
      deliveryDays: z.number().int().min(0).max(1000).nullable().optional(),
      visible: z.boolean(),
      sort: z.number().int().min(0).max(10_000).optional(),
      inclusions: z.array(z.string().max(300)).max(40).optional(),
      inclusionsApproved: z.boolean().optional(),
      quoteWordingApproved: z.boolean().optional(),
    })
    .strict(),
  'posters.list': empty,
  'settings.get': empty,
  'settings.setProtectedMode': z.object({ key: z.enum(PROTECTED_MODE_KEYS), value: modeEnum, reason }).strict(),
  'emergency.hide': z
    .object({
      kind: z.enum(SUPPRESSION_KINDS),
      value: z.string().trim().min(1).max(200),
      reason,
      receivedAt: z.iso.datetime().optional(),
      requestedBy: z.string().trim().max(120).optional(),
    })
    .strict(),
  'emergency.release': z.object({ suppressionId: uuid, reason }).strict(),
  'site.syncNow': empty,
  'site.publishNow': empty,
  'audit.list': z.object({ limit: z.number().int().min(1).max(200).default(50) }).strict(),
  'undo': z
    .object({
      descriptor: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('set_setting'), key: z.enum(PROTECTED_MODE_KEYS), value: modeEnum }).strict(),
        z.object({ kind: z.literal('release_suppression'), suppressionId: uuid }).strict(),
        z.object({ kind: z.literal('restore_age'), entries: z.array(z.object({ id: uuid, status: ageNoAdult }).strict()).min(1).max(200) }).strict(),
        z.object({ kind: z.literal('merge'), token: z.string().min(8).max(100) }).strict(),
      ]),
    })
    .strict(),
};

const BASE_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
} as const;

const STATUS: Record<AdminErrorCode, number> = {
  NOT_FOUND: 404,
  SAME_PLAYER: 422,
  ALREADY_MERGED: 409,
  SUPPRESSED: 409,
  MINOR_ADULT_MERGE_BLOCKED: 409,
  OVERRIDE_REASON_REQUIRED: 422,
  EMPTY_NAME: 422,
  ALIAS_NOT_OWNED: 422,
  REDIRECT_LOOP: 409,
  UNDO_UNAVAILABLE: 409,
  STALE: 409,
  INVALID: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  BACKEND_ERROR: 502,
};

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extra } });
}

function corsFor(request: Request, allowed: readonly string[]): { ok: boolean; headers: Record<string, string> } {
  const origin = request.headers.get('origin');
  if (origin === null) return { ok: true, headers: {} };
  let sameOrigin = false;
  try {
    sameOrigin = new URL(request.url).origin === origin;
  } catch {
    sameOrigin = false;
  }
  if (sameOrigin || allowed.includes(origin)) {
    return { ok: true, headers: { 'access-control-allow-origin': origin, vary: 'Origin', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-max-age': '600' } };
  }
  return { ok: false, headers: {} };
}

const fromStore = <T>(r: StoreResult<T>, cors: Record<string, string>): Response =>
  r.ok ? json({ ok: true, data: r.data }, 200, cors) : json({ ok: false, code: r.code, ...(r.errors ? { errors: r.errors } : {}) }, STATUS[r.code], cors);

export function createAdminHandler(deps: AdminHandlerDeps) {
  return async function handle(request: Request, actionName: string): Promise<Response> {
    const cors = corsFor(request, deps.allowedOrigins);
    if (!cors.ok) return json({ ok: false, code: 'forbidden' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...BASE_HEADERS, ...cors.headers } });
    if (request.method !== 'POST') return json({ ok: false, code: 'method' }, 405, { allow: 'POST, OPTIONS' });
    if (actionName === ENROL_CHECK_ACTION) return enrolCheck(request, deps, cors.headers);
    if (actionName === SESSION_ROLE_ACTION) return sessionRole(request, deps, cors.headers);
    if (!isAdminAction(actionName)) return json({ ok: false, code: 'not_found' }, 404, cors.headers);

    const decision = await authorizePlatform(request, actionName, platformAuth(deps));
    if (!decision.ok) return json({ ok: false, code: decision.code }, decision.status, cors.headers);

    let raw: string;
    try {
      raw = await request.text();
    } catch {
      return json({ ok: false, code: 'invalid' }, 400, cors.headers);
    }
    if (raw.length > MAX_BODY) return json({ ok: false, code: 'too_large' }, 413, cors.headers);
    let body: unknown = {};
    if (raw.trim() !== '') {
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ ok: false, code: 'invalid' }, 400, cors.headers);
      }
    }
    const parsed = SCHEMAS[actionName].safeParse(body);
    if (!parsed.success) return json({ ok: false, code: 'invalid' }, 400, cors.headers);
    return run(actionName, decision.actor, parsed.data as Record<string, never>, deps, cors.headers);
  };
}

/** S2-8: a session may enrol a factor only when the owner profile exists AND no factor exists yet. Never adds a second factor from aal1. */
const platformAuth = (deps: AdminHandlerDeps): PlatformAuthDeps => ({ ...deps.auth, organizerAccountsEnabled: deps.auth.organizerAccountsEnabled === true });

/** The admin app asks once after sign-in which role the session has (to show the right areas). aal2 only; nothing else is revealed. */
async function sessionRole(request: Request, deps: AdminHandlerDeps, cors: Record<string, string>): Promise<Response> {
  const d = await authorizeSessionRole(request, platformAuth(deps));
  if (!d.ok) return json({ ok: false, code: d.code }, d.status, cors);
  return json({ ok: true, data: { role: d.actor.role } }, 200, cors);
}

async function enrolCheck(request: Request, deps: AdminHandlerDeps, cors: Record<string, string>): Promise<Response> {
  const d = await authorizeEnrolCheckPlatform(request, platformAuth(deps));
  if (!d.ok) return json({ ok: false, code: d.code }, d.status, cors);
  if (!deps.factorCount) return json({ ok: true, data: { allowed: false } }, 200, cors);
  let count: number;
  try {
    count = await deps.factorCount(d.actor.userId);
  } catch {
    return json({ ok: false, code: 'unavailable' }, 503, cors);
  }
  return json({ ok: true, data: { allowed: count === 0 } }, 200, cors);
}

// The cast below is safe: SCHEMAS[action] validated the exact input shape the store method takes.
async function run(action: AdminActionName, actor: Actor, input: any, deps: AdminHandlerDeps, cors: Record<string, string>): Promise<Response> {
  const s = storeFor(action, actor, deps);
  if (s === null) return json({ ok: false, code: 'forbidden' }, 403, cors);
  switch (action) {
    case 'dashboard': return fromStore(await s.getDashboard(), cors);
    case 'review.list': return fromStore(await s.listReviewQueue(input), cors);
    case 'review.resolve': return fromStore(await s.resolveReview(actor, input), cors);
    case 'review.lock': return fromStore(await s.setFieldLock(actor, input), cors);
    case 'players.search': return fromStore(await s.searchPlayers(input), cors);
    case 'players.duplicates': return fromStore(await s.listDuplicates(input), cors);
    case 'players.participants': return fromStore(await s.listParticipants(input), cors);
    case 'players.dismissDuplicate': return fromStore(await s.dismissDuplicate(actor, input), cors);
    case 'players.merge': return fromStore(await s.mergePlayers(actor, input), cors);
    case 'players.split': return fromStore(await s.splitPlayer(actor, input), cors);
    case 'players.rename': return fromStore(await s.renamePlayer(actor, input), cors);
    case 'players.create': return fromStore(await s.createPlayer(actor, input), cors);
    case 'players.delete': return fromStore(await s.deletePlayer(actor, input), cors);
    case 'players.getProfile': return fromStore(await s.getPlayerProfile(input), cors);
    case 'players.updateProfile': return fromStore(await s.updatePlayerProfile(actor, input), cors);
    case 'players.confirmAdult': return fromStore(await s.confirmAdultBulk(actor, input), cors);
    case 'leads.list': return fromStore(await s.listLeads(input), cors);
    case 'leads.update': return fromStore(await s.updateLead(actor, input), cors);
    case 'payments.list': return fromStore(await s.listPayments(input), cors);
    case 'payments.mark': return fromStore(await s.markPaid(actor, input), cors);
    case 'submissions.list': return fromStore(await s.listSubmissions(input), cors);
    case 'submissions.review': return fromStore(await s.reviewSubmission(actor, input), cors);
    case 'placements.list': return fromStore(await s.listPlacements(), cors);
    case 'placements.create': return fromStore(await s.createPlacement(actor, input), cors);
    case 'placements.setStatus': return fromStore(await s.setPlacementStatus(actor, input), cors);
    case 'products.list': return fromStore(await s.listProducts(), cors);
    case 'products.save': return fromStore(await s.saveProduct(actor, input), cors);
    case 'live.get': return fromStore(await s.getLive(), cors);
    case 'live.save': return fromStore(await s.saveLive(actor, input), cors);
    case 'posters.list': return fromStore(await s.listPosterTargets(), cors);
    case 'profileRequests.list': return fromStore(await s.listProfileRequests(), cors);
    case 'profileRequests.resolve': return fromStore(await s.resolveProfileRequest(actor, input), cors);
    case 'tournaments.candidates': return fromStore(await s.listTournamentCandidates(), cors);
    case 'tournaments.decide': return fromStore(await s.decideTournament(actor, input), cors);
    case 'tournaments.setStatus': return fromStore(await s.setTournamentStatus(actor, input), cors);
    case 'tournaments.approved': return fromStore(await s.listApprovedTournaments(), cors);
    case 'tournaments.previewSubmission': return fromStore(await s.previewSubmission(input), cors);
    case 'tournaments.addSubmission': return fromStore(await s.addSubmission(actor, input), cors);
    case 'tournaments.listingDetails': return fromStore(await s.getListingDetails(input), cors);
    case 'tournaments.rules': return fromStore(await s.getTournamentRules(input), cors);
    case 'tournaments.setListingDetails':
    case 'tournaments.setRules': {
      const r: StoreResult<{ changed: string[] }> = action === 'tournaments.setRules' ? await s.setTournamentRules(actor, input) : await s.setListingDetails(actor, input);
      if (!r.ok || r.data.changed.length === 0) return fromStore(r, cors);
      // D-141: the page shows the new details after a website update (asked for like an approval; it changes nothing for a hidden one)
      const deploy = deps.dispatch ? ((await deps.dispatch('publish')).ok ? 'requested' : 'failed') : 'not_configured';
      if (deploy === 'requested') await s.recordDispatch(actor, { kind: 'publish', ok: true });
      return json({ ok: true, data: { ...r.data, deploy } }, 200, cors);
    }
    case 'tournaments.attachPoster': {
      const r = await s.attachSubmissionPoster(actor, input);
      if (!r.ok) return fromStore(r, cors);
      const deploy = deps.dispatch ? ((await deps.dispatch('publish')).ok ? 'requested' : 'failed') : 'not_configured';
      if (deploy === 'requested') await s.recordDispatch(actor, { kind: 'publish', ok: true });
      return json({ ok: true, data: { ...r.data, deploy } }, 200, cors);
    }
    case 'tournaments.setRegion': {
      const r = await s.setTournamentRegion(actor, input);
      if (!r.ok || r.data.visibility !== 'public') return fromStore(r, cors);
      // D-138: a tournament that just became public asks for a website update, like an approval (D-137)
      const deploy = deps.dispatch ? ((await deps.dispatch('publish')).ok ? 'requested' : 'failed') : 'not_configured';
      if (deploy === 'requested') await s.recordDispatch(actor, { kind: 'publish', ok: true });
      return json({ ok: true, data: { ...r.data, deploy } }, 200, cors);
    }
    case 'tournaments.decideSubmission': {
      const r = await s.decideSubmission(actor, input);
      if (!r.ok || r.data.decision !== 'approve' || !r.data.shownOnSite) return fromStore(r, cors);
      // D-137: an approval asks for a website update straight away (like an emergency hide). A failed request does not undo the
      // approval; the owner is told and can press "Update the website" later.
      const deploy = deps.dispatch ? ((await deps.dispatch('publish')).ok ? 'requested' : 'failed') : 'not_configured';
      if (deploy === 'requested') await s.recordDispatch(actor, { kind: 'publish', ok: true });
      return json({ ok: true, data: { ...r.data, deploy } }, 200, cors);
    }
    case 'tournaments.create': return fromStore(await s.createTournament(actor, input), cors);
    case 'tournaments.permission': return fromStore(await s.getFilmingPermission(input), cors);
    case 'tournaments.setPermission': return fromStore(await s.setFilmingPermission(actor, input), cors);
    case 'tournaments.details': return fromStore(await s.getTournamentDetails(input), cors);
    case 'tournaments.update': return fromStore(await s.updateTournamentDetails(actor, input), cors);
    case 'settings.get': return fromStore(await s.getProtectedModes(), cors);
    case 'settings.setProtectedMode': return fromStore(await s.setProtectedMode(actor, input), cors);
    case 'emergency.release': return fromStore(await s.releaseSuppression(actor, input), cors);
    case 'audit.list': return fromStore(await s.listAudit(input), cors);
    case 'undo': return fromStore(await s.undo(actor, input.descriptor), cors);
    case 'competition.tournaments': return fromStore(await s.competitionTournaments(), cors);
    case 'competition.event': return fromStore(await s.competitionEvent(input, actor), cors);
    case 'competition.courts': return fromStore(await s.competitionCourts(input), cors);
    case 'competition.rankings': return fromStore(await s.competitionRankings(), cors);
    case 'competition.ranking': return fromStore(await s.competitionRanking(input, actor), cors);
    case 'competition.settings': return fromStore(await s.competitionSettings(), cors);
    case 'competition.saveEvent': return fromStore(await s.competitionSaveEvent(actor, input), cors);
    case 'competition.deleteEvent': return fromStore(await s.competitionDeleteEvent(actor, input), cors);
    case 'competition.addEntry': return fromStore(await s.competitionAddEntry(actor, input), cors);
    case 'competition.withdrawEntry': return fromStore(await s.competitionWithdrawEntry(actor, input), cors);
    case 'competition.setEntry': return fromStore(await s.competitionSetEntry(actor, input), cors);
    case 'competition.generateDraw': return fromStore(await s.competitionGenerateDraw(actor, input), cors);
    case 'competition.publishDraw': return fromStore(await s.competitionPublishDraw(actor, input), cors);
    case 'competition.makeKnockout': return fromStore(await s.competitionMakeKnockout(actor, input), cors);
    case 'competition.replaceDrawEntry': return fromStore(await s.competitionReplaceDrawEntry(actor, input), cors);
    case 'competition.swapDrawPlaces': return fromStore(await s.competitionSwapDrawPlaces(actor, input), cors);
    case 'competition.syncMatches': return fromStore(await s.competitionSyncMatches(actor, input), cors);
    case 'competition.saveMatch': return fromStore(await s.competitionSaveMatch(actor, input), cors);
    case 'competition.schedule': return fromStore(await s.competitionSchedule(actor, input), cors);
    case 'competition.recordResult': return fromStore(await s.competitionRecordResult(actor, input), cors);
    case 'competition.confirmResult': return fromStore(await s.competitionConfirmResult(actor, input), cors);
    case 'competition.computeRanking': return fromStore(await s.competitionComputeRanking(actor, input), cors);
    case 'competition.publishRanking': return fromStore(await s.competitionPublishRanking(actor, input), cors);
    case 'competition.saveVenue': return fromStore(await s.competitionSaveVenue(actor, input), cors);
    case 'competition.saveCourt': return fromStore(await s.competitionSaveCourt(actor, input), cors);
    case 'competition.approvePointsTable': return fromStore(await s.competitionApprovePointsTable(actor, input), cors);
    case 'competition.searchPlayers': return fromStore(await s.competitionSearchPlayers(actor, input), cors);
    case 'competition.createPlayer': return fromStore(await s.competitionCreatePlayer(actor, input), cors);
    case 'competition.setMatchVideo': return fromStore(await s.competitionSetMatchVideo(actor, input), cors);
    case 'competition.setEntryPayment': return fromStore(await s.competitionSetEntryPayment(actor, input), cors);
    case 'competition.setPlayerPagesPublic': return fromStore(await s.competitionSetPlayerPagesPublic(actor, input), cors);
    case 'competition.getConflicts': return fromStore(await s.competitionGetConflicts(actor, input), cors);
    case 'competition.liveMatches': return fromStore(await s.liveScoringMatches(actor), cors);
    case 'competition.liveMatch': return fromStore(await s.liveScoringMatch(input, actor), cors);
    case 'competition.liveSettings': return fromStore(await s.liveScoringSettings(), cors);
    case 'competition.liveScore': return fromStore(await s.liveScoringScore(actor, input), cors);
    case 'competition.liveStatus': return fromStore(await s.liveScoringStatus(actor, input), cors);
    case 'competition.saveLiveSettings': return fromStore(await s.liveScoringSaveSettings(actor, input), cors);
    case 'accounts.list': return fromStore(await s.accountsList(), cors);
    case 'accounts.invite': return fromStore(await s.accountsInvite(actor, input), cors);
    case 'accounts.assign': return fromStore(await s.accountsAssign(actor, input), cors);
    case 'accounts.revokeAssignment': return fromStore(await s.accountsRevokeAssignment(actor, input), cors);
    case 'accounts.disable': return fromStore(await s.accountsDisable(actor, input), cors);
    case 'accounts.setAccess': return fromStore(await s.accountsSetAccess(actor, input), cors);
    case 'registrations.settings': return fromStore(await s.registrationSettings(), cors);
    case 'registrations.events': return fromStore(await s.registrationEvents(), cors);
    case 'registrations.list': return fromStore(await s.registrationList(input), cors);
    case 'registrations.saveSettings': return fromStore(await s.registrationSaveSettings(actor, input), cors);
    case 'registrations.setEvent': return fromStore(await s.registrationSetEvent(actor, input), cors);
    case 'registrations.verifyPayment': return fromStore(await s.registrationVerifyPayment(actor, input), cors);
    case 'registrations.convert': return fromStore(await s.registrationConvert(actor, input), cors);
    case 'registrations.reject': return fromStore(await s.registrationReject(actor, input), cors);
    case 'international.list': return fromStore(await s.internationalList(), cors);
    case 'international.save': return fromStore(await s.internationalSave(actor, input), cors);
    case 'international.setPublished': return fromStore(await s.internationalSetPublished(actor, input), cors);
    case 'international.saveHosts': return fromStore(await s.internationalSaveHosts(actor, input), cors);
    case 'notices.list': return fromStore(await s.noticesList(), cors);
    case 'notices.staff': return fromStore(await s.noticesStaff(), cors);
    case 'notices.save': return fromStore(await s.noticesSave(actor, input), cors);
    case 'notices.publish': return fromStore(await s.noticesPublish(actor, input), cors);
    case 'notify.summary': return fromStore(await s.notifySummary(actor), cors);
    case 'notify.saveSettings': return fromStore(await s.notifySaveSettings(actor, input), cors);
    case 'notify.queueAnnouncement': return fromStore(await s.notifyQueueAnnouncement(actor, input), cors);
    case 'notify.dispatch': return fromStore(await s.notifyDispatch(actor), cors);
    case 'retention.summary': return fromStore(await s.retentionSummary(actor), cors);
    case 'retention.save': return fromStore(await s.retentionSave(actor, input), cors);
    // the admin "Website" area (D-173): no automatic website update; the saved content shows after "Update the website"
    case 'website.content': return fromStore(await s.getSiteContent(), cors);
    case 'website.saveContent': return fromStore(await s.saveSiteContent(actor, input), cors);
    case 'website.gallery': return fromStore(await s.getGallery(), cors);
    case 'website.saveGallery': return fromStore(await s.saveGallery(actor, input), cors);
    case 'website.saveMedia': return fromStore(await s.saveSiteMedia(actor, input), cors);
    case 'site.syncNow': return dispatchAction('sync', actor, deps, cors);
    case 'site.publishNow': return dispatchAction('publish', actor, deps, cors);
    case 'emergency.hide': {
      const r = await s.emergencyHide(actor, input);
      if (!r.ok) return fromStore(r, cors);
      // D-014: hide actions call Publish now automatically. A failed dispatch does not undo the hide; the owner is told.
      const deploy = deps.dispatch ? ((await deps.dispatch('publish')).ok ? 'requested' : 'failed') : 'not_configured';
      if (deploy === 'requested') await s.recordDispatch(actor, { kind: 'publish', ok: true });
      return json({ ok: true, data: { ...r.data, deploy } }, 200, cors);
    }
  }
}

/**
 * The store this caller may use for this action. The owner (and an editor) get the store unchanged. An organizer or scorer gets ONLY
 * the per-tournament checked competition and live scoring methods (accounts/scoped-store.ts) and the staff notices; anything else is
 * refused here as well as by the policy (null = 403). Without scope deps a scoped role gets no competition action at all.
 */
function storeFor(action: AdminActionName, actor: Actor, deps: AdminHandlerDeps): AdminStore | null {
  if (!isScopedRole(actor.role)) return deps.store;
  if (isStaffWideAction(action)) return { noticesStaff: () => deps.store.noticesStaff() } as unknown as AdminStore;
  if (!action.startsWith('competition.') || !deps.scope) return null;
  return {
    ...createScopedCompetitionStore(deps.store, actor, deps.scope),
    ...createScopedLiveScoringStore(deps.store, actor, deps.scope),
  } as unknown as AdminStore;
}

async function dispatchAction(kind: DispatchKind, actor: Actor, deps: AdminHandlerDeps, cors: Record<string, string>): Promise<Response> {
  if (!deps.dispatch) return json({ ok: false, code: 'not_configured' }, 503, cors);
  const outcome = await deps.dispatch(kind);
  const audited = await deps.store.recordDispatch(actor, { kind, ok: outcome.ok });
  if (!outcome.ok) return json({ ok: false, code: outcome.reason === 'not_configured' ? 'not_configured' : 'dispatch_failed' }, outcome.reason === 'not_configured' ? 503 : 502, cors);
  return json({ ok: true, data: { dispatched: true, audited: audited.ok } }, 200, cors);
}

export { ADMIN_ACTIONS };
