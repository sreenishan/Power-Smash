// Browser-side AdminStore: calls the Worker (`POST /api/admin/<action>`) with the Supabase session token as a bearer header. The actor
// argument of the interface is ignored on purpose: the Worker takes the actor ONLY from the verified token, never from the browser.
import {
  failResult,
  okResult,
  type AdminErrorCode,
  type AdminStore,
  type StoreResult,
} from './types';

/** Shown when the GitHub key (REBUILD_DISPATCH_TOKEN) or the repository name is not stored in Vercel yet. */
export const DISPATCH_NOT_SET_UP = 'The website update button is not set up yet: the GitHub key is not stored in Vercel. Nothing was sent. Ask Claude for the setup steps.';
/** GitHub refused or did not answer (an expired or wrong key, or GitHub down). */
export const DISPATCH_FAILED = 'GitHub did not accept the update request. Nothing was changed. Try again in a few minutes; if it keeps failing, the GitHub key may have expired.';

export interface AdminClient extends AdminStore {
  syncNow(): Promise<StoreResult<{ dispatched: boolean }>>;
  publishNow(): Promise<StoreResult<{ dispatched: boolean }>>;
}

export interface HttpStoreOptions {
  /** Default `/api/admin`. */
  baseUrl?: string;
  getToken: () => string | null;
  fetch: typeof fetch;
}

const CODES: readonly AdminErrorCode[] = ['NOT_FOUND', 'SAME_PLAYER', 'ALREADY_MERGED', 'SUPPRESSED', 'MINOR_ADULT_MERGE_BLOCKED', 'OVERRIDE_REASON_REQUIRED', 'EMPTY_NAME', 'ALIAS_NOT_OWNED', 'REDIRECT_LOOP', 'UNDO_UNAVAILABLE', 'STALE', 'INVALID', 'UNAUTHORIZED', 'FORBIDDEN'];


/** S2-8: asks the Worker whether a first TOTP factor may be enrolled for this (aal1) session. Anything but an explicit yes is a no. */
export async function canEnrolTotp(opts: { baseUrl?: string; token: string; fetch: typeof fetch }): Promise<boolean> {
  try {
    const res = await opts.fetch(`${(opts.baseUrl ?? '/api/admin').replace(/\/+$/, '')}/session.enrolCheck`, { method: 'POST', headers: { authorization: `Bearer ${opts.token}`, 'content-type': 'application/json' }, body: '{}' });
    if (!res.ok) return false;
    const json = (await res.json()) as { ok?: boolean; data?: { allowed?: boolean } };
    return json.ok === true && json.data?.allowed === true;
  } catch {
    return false;
  }
}

/**
 * D-108: which role this session has (aal2, or the owner's password-only session while D-169 allows it), so the app shows the right areas. null = no usable role (or no answer): the app then signs
 * out. The server decides every action again; this only chooses what to show.
 */
export async function sessionRole(opts: { baseUrl?: string; token: string; fetch: typeof fetch }): Promise<'owner' | 'editor' | 'organizer' | 'scorer' | null> {
  try {
    const res = await opts.fetch(`${(opts.baseUrl ?? '/api/admin').replace(/\/+$/, '')}/session.role`, { method: 'POST', headers: { authorization: `Bearer ${opts.token}`, 'content-type': 'application/json' }, body: '{}' });
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; data?: { role?: unknown } };
    const role = json.ok === true ? json.data?.role : undefined;
    return role === 'owner' || role === 'editor' || role === 'organizer' || role === 'scorer' ? role : null;
  } catch {
    return null;
  }
}

export function createHttpAdminStore(opts: HttpStoreOptions): AdminClient {
  const base = (opts.baseUrl ?? '/api/admin').replace(/\/+$/, '');
  async function post<T>(action: string, body: object = {}): Promise<StoreResult<T>> {
    const token = opts.getToken();
    if (!token) return failResult('UNAUTHORIZED');
    let res: Response;
    try {
      res = await opts.fetch(`${base}/${action}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      return failResult('BACKEND_ERROR');
    }
    let json: { ok?: boolean; data?: T; code?: string; errors?: Record<string, string> } = {};
    try {
      json = (await res.json()) as typeof json;
    } catch {
      // not JSON
    }
    if (res.ok && json.ok === true) return okResult(json.data as T);
    if (res.status === 401) return failResult('UNAUTHORIZED');
    if (res.status === 403) return failResult('FORBIDDEN');
    const code = (json.code ?? '').toString();
    // the two answers of "Update the website" / "Sync videos now" (handler dispatchAction) get their own sentence
    if (code === 'not_configured') return failResult('BACKEND_ERROR', { form: DISPATCH_NOT_SET_UP });
    if (code === 'dispatch_failed') return failResult('BACKEND_ERROR', { form: DISPATCH_FAILED });
    const upper = CODES.find((c) => c === code);
    return failResult(upper ?? 'BACKEND_ERROR', json.errors && typeof json.errors === 'object' ? json.errors : undefined);
  }
  const noActor = <I>(action: string) => (_actor: unknown, input: I) => post<never>(action, input as object);
  return {
    getDashboard: () => post('dashboard'),
    listReviewQueue: (o) => post('review.list', o),
    resolveReview: noActor('review.resolve'),
    setFieldLock: noActor('review.lock'),
    searchPlayers: (o) => post('players.search', o),
    listDuplicates: (o) => post('players.duplicates', o),
    listParticipants: (o) => post('players.participants', o),
    dismissDuplicate: noActor('players.dismissDuplicate'),
    mergePlayers: noActor('players.merge'),
    splitPlayer: noActor('players.split'),
    renamePlayer: noActor('players.rename'),
    createPlayer: noActor('players.create'),
    deletePlayer: noActor('players.delete'),
    getPlayerProfile: (o) => post('players.getProfile', o),
    updatePlayerProfile: noActor('players.updateProfile'),
    confirmAdultBulk: noActor('players.confirmAdult'),
    listLeads: (o) => post('leads.list', o),
    updateLead: noActor('leads.update'),
    listPayments: (o) => post('payments.list', o),
    markPaid: noActor('payments.mark'),
    listSubmissions: (o) => post('submissions.list', o),
    reviewSubmission: noActor('submissions.review'),
    listPlacements: () => post('placements.list'),
    createPlacement: noActor('placements.create'),
    setPlacementStatus: noActor('placements.setStatus'),
    listProducts: () => post('products.list'),
    saveProduct: noActor('products.save'),
    listPosterTargets: () => post('posters.list'),
    getLive: () => post('live.get'),
    saveLive: noActor('live.save'),
    listProfileRequests: () => post('profileRequests.list'),
    resolveProfileRequest: noActor('profileRequests.resolve'),
    listTournamentCandidates: () => post('tournaments.candidates'),
    decideTournament: noActor('tournaments.decide'),
    setTournamentStatus: noActor('tournaments.setStatus'),
    listApprovedTournaments: () => post('tournaments.approved'),
    previewSubmission: (o) => post('tournaments.previewSubmission', o),
    addSubmission: noActor('tournaments.addSubmission'),
    decideSubmission: noActor('tournaments.decideSubmission'),
    setTournamentRegion: noActor('tournaments.setRegion'),
    getListingDetails: (o) => post('tournaments.listingDetails', o),
    setListingDetails: noActor('tournaments.setListingDetails'),
    getTournamentRules: (o) => post('tournaments.rules', o),
    setTournamentRules: noActor('tournaments.setRules'),
    attachSubmissionPoster: noActor('tournaments.attachPoster'),
    createTournament: noActor('tournaments.create'),
    getFilmingPermission: (o) => post('tournaments.permission', o),
    setFilmingPermission: noActor('tournaments.setPermission'),
    getTournamentDetails: (o) => post('tournaments.details', o),
    updateTournamentDetails: noActor('tournaments.update'),
    getProtectedModes: () => post('settings.get'),
    setProtectedMode: noActor('settings.setProtectedMode'),
    emergencyHide: noActor('emergency.hide'),
    releaseSuppression: noActor('emergency.release'),
    recordDispatch: async () => okResult({ recorded: true as const }), // the Worker records dispatches itself
    listAudit: (o) => post('audit.list', o),
    undo: (_actor, descriptor) => post('undo', { descriptor }),
    // competitions (D-108 to D-114)
    competitionTournaments: () => post('competition.tournaments'),
    competitionEvent: (o) => post('competition.event', o),
    competitionCourts: (o) => post('competition.courts', o),
    competitionRankings: () => post('competition.rankings'),
    competitionRanking: (o) => post('competition.ranking', o),
    competitionSettings: () => post('competition.settings'),
    competitionSaveEvent: noActor('competition.saveEvent'),
    competitionDeleteEvent: noActor('competition.deleteEvent'),
    competitionAddEntry: noActor('competition.addEntry'),
    competitionWithdrawEntry: noActor('competition.withdrawEntry'),
    competitionSetEntry: noActor('competition.setEntry'),
    competitionGenerateDraw: noActor('competition.generateDraw'),
    competitionPublishDraw: noActor('competition.publishDraw'),
    competitionSwapDrawPlaces: noActor('competition.swapDrawPlaces'),
    competitionMakeKnockout: noActor('competition.makeKnockout'),
    competitionReplaceDrawEntry: noActor('competition.replaceDrawEntry'),
    competitionSyncMatches: noActor('competition.syncMatches'),
    competitionSaveMatch: noActor('competition.saveMatch'),
    competitionSchedule: noActor('competition.schedule'),
    competitionRecordResult: noActor('competition.recordResult'),
    competitionConfirmResult: noActor('competition.confirmResult'),
    competitionComputeRanking: noActor('competition.computeRanking'),
    competitionPublishRanking: noActor('competition.publishRanking'),
    competitionSaveVenue: noActor('competition.saveVenue'),
    competitionSaveCourt: noActor('competition.saveCourt'),
    competitionApprovePointsTable: noActor('competition.approvePointsTable'),
    competitionSearchPlayers: noActor('competition.searchPlayers'),
    competitionCreatePlayer: noActor('competition.createPlayer'),
    competitionSetMatchVideo: noActor('competition.setMatchVideo'),
    competitionSetEntryPayment: noActor('competition.setEntryPayment'),
    competitionSetPlayerPagesPublic: noActor('competition.setPlayerPagesPublic'),
    competitionGetConflicts: noActor('competition.getConflicts'),
    // live scoring (D-113): a network failure comes back as BACKEND_ERROR with no errors.form, which the console treats as "send again"
    liveScoringMatches: () => post('competition.liveMatches'),
    liveScoringMatch: (o) => post('competition.liveMatch', o),
    liveScoringSettings: () => post('competition.liveSettings'),
    liveScoringScore: noActor('competition.liveScore'),
    liveScoringStatus: noActor('competition.liveStatus'),
    liveScoringSaveSettings: noActor('competition.saveLiveSettings'),
    // organizer and scorer accounts (D-108)
    accountsList: () => post('accounts.list'),
    accountsInvite: noActor('accounts.invite'),
    accountsAssign: noActor('accounts.assign'),
    accountsRevokeAssignment: noActor('accounts.revokeAssignment'),
    accountsDisable: noActor('accounts.disable'),
    accountsSetAccess: noActor('accounts.setAccess'),
    // registrations (D-111)
    registrationSettings: () => post('registrations.settings'),
    registrationEvents: () => post('registrations.events'),
    registrationList: (o) => post('registrations.list', o),
    registrationSaveSettings: noActor('registrations.saveSettings'),
    registrationSetEvent: noActor('registrations.setEvent'),
    registrationVerifyPayment: noActor('registrations.verifyPayment'),
    registrationConvert: noActor('registrations.convert'),
    registrationReject: noActor('registrations.reject'),
    // international events (D-112)
    internationalList: () => post('international.list'),
    internationalSave: noActor('international.save'),
    internationalSetPublished: noActor('international.setPublished'),
    internationalSaveHosts: noActor('international.saveHosts'),
    // site notices and the email updates list (D-114)
    noticesList: () => post('notices.list'),
    noticesStaff: () => post('notices.staff'),
    noticesSave: noActor('notices.save'),
    noticesPublish: noActor('notices.publish'),
    notifySummary: () => post('notify.summary'),
    notifySaveSettings: noActor('notify.saveSettings'),
    notifyQueueAnnouncement: noActor('notify.queueAnnouncement'),
    notifyDispatch: () => post('notify.dispatch'),
    // keep-for periods (D-028, 0025)
    retentionSummary: () => post('retention.summary'),
    retentionSave: noActor('retention.save'),
    // the admin "Website" area (D-173, 0041)
    getSiteContent: () => post('website.content'),
    saveSiteContent: noActor('website.saveContent'),
    getGallery: () => post('website.gallery'),
    saveGallery: noActor('website.saveGallery'),
    saveSiteMedia: noActor('website.saveMedia'),
    syncNow: () => post('site.syncNow'),
    publishNow: () => post('site.publishNow'),
  };
}
