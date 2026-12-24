// GET /api/live-scores/<event-id> (D-113): the near-live scores of one event, read from api.public_competition_live (0021) with the
// PUBLISHABLE key (like the archive and competition Supabase providers; never the secret key). Pure handler: the route
// (src/pages/api/live-scores/[event].ts) only builds the dependencies.
//   - Switched off (features.liveScores AND LIVE_SCORES_ENABLED exactly "true" are both needed): 200 {"live": false}, nothing read.
//   - A good answer: 200 JSON with LIVE_SCORES_CACHE_CONTROL (public, s-maxage=30, stale-while-revalidate=15).
//   - Cost guards (the data is public; these keep function calls and database reads bounded): a query string is refused (400
//     no-store; every distinct query would miss the edge cache), and an optional per-connection counter (`allow`, kept in the
//     instance's memory by the route) answers 429 no-store when one connection asks too often.
//   - Errors are never cached (no-store): 400 for an address that is not an event id, 405 for another method, 503 when the database
//     cannot be read or is not configured. Error bodies are short codes; nothing from the database is echoed.
//   - One tournament (D-159, /api/live-scores/tournament/<id>): its live matches plus the next matches of every court (./up-next.ts),
//     read from the public event and match views with the same key. If only that second read fails the scores are still answered
//     (upNext null). /api/live-scores/now adds each tournament's name, also forgiving.
// The event is addressed by its id (a uuid; the event page knows it). An event CODE such as "ms-u17" is unique only inside its
// tournament, so it is not accepted on its own.
import { isAcceptableSupabaseUrl } from '../supabase/rest';
import { formatTimeIst } from '../../components/competition/helpers';
import { LIVE_VIEW, LIVE_VIEW_COLUMNS, parseLiveRow, toLiveMatchJson, type LiveMatchJson, type LiveScoresResponse } from './public';
import { isUuid, LIVE_SCORES_CACHE_CONTROL, NO_STORE } from './rules';
import { istDateOf, istInstant } from '../dates';
import { NEXT_EVENT_COLUMNS, NEXT_MATCH_COLUMNS, NEXT_STATUSES, upNextFromRows, type UpNextJson } from './up-next';

export interface LiveScoresHandlerDeps {
  /** features.liveScores AND LIVE_SCORES_ENABLED === 'true' (see liveScoresServerOn in ./in-build.ts). */
  enabled: boolean;
  supabaseUrl: string | null | undefined;
  /** The PUBLISHABLE key (PUBLIC_SUPABASE_PUBLISHABLE_KEY). Never the secret key. */
  publishableKey: string | null | undefined;
  fetch: typeof fetch;
  now: () => Date;
  allowLocalUrl?: boolean;
  timeoutMs?: number;
  /** Per-connection counter (the route keys it on src/lib/security/client-ip.ts). false = too many requests. */
  allow?: (request: Request) => boolean;
}

/** A small in-memory counter per connection key for one function instance: at most `max` requests per `windowMs`. */
export function createInstanceLimiter(o: { max: number; windowMs: number; now: () => number; maxKeys?: number }): (key: string) => boolean {
  const hits = new Map<string, { start: number; n: number }>();
  const cap = o.maxKeys ?? 5000;
  return (key) => {
    const t = o.now();
    const h = hits.get(key);
    if (!h || t - h.start >= o.windowMs) {
      if (!h && hits.size >= cap) hits.clear(); // bounded memory: forget everyone rather than grow
      hits.set(key, { start: t, n: 1 });
      return true;
    }
    h.n += 1;
    return h.n <= o.max;
  };
}

/** At most this many matches of one event are read (an event never has this many live at once). */
export const LIVE_ROW_LIMIT = 100;
/** At most this many events of one tournament, and this many of its next matches (in time order), are read for "Up next". */
export const NEXT_EVENT_LIMIT = 60;
export const NEXT_ROW_LIMIT = 300;

const BASE_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex, nofollow' } as const;

function json(body: unknown, status: number, cacheControl: string, head: boolean, extra: Record<string, string> = {}): Response {
  return new Response(head ? null : JSON.stringify(body), { status, headers: { ...BASE_HEADERS, 'cache-control': cacheControl, ...extra } });
}

function hasQuery(url: string): boolean {
  try {
    return new URL(url).search !== '';
  } catch {
    return true;
  }
}

/** What an address names (D-131): an event (the event page), a court or a match (the OBS overlays), a tournament (its Live courts
 * page, D-159), or every live match (/scores/). */
export type LiveScope = 'event' | 'court' | 'match' | 'tournament' | 'all';
const SCOPE_COLUMN: Readonly<Record<Exclude<LiveScope, 'all'>, 'event_id' | 'court_id' | 'match_id' | 'tournament_id'>> = {
  event: 'event_id',
  court: 'court_id',
  match: 'match_id',
  tournament: 'tournament_id',
};

type ReadView = (view: string, query: string) => Promise<unknown[]>;

/** The next matches of one tournament, court by court: its public events first (they say who may be named), then their matches from today on. */
async function readUpNext(read: ReadView, tournamentId: string, now: Date): Promise<UpNextJson[]> {
  const events = await read(
    'public_competition_events',
    `select=${encodeURIComponent(NEXT_EVENT_COLUMNS.join(','))}&tournament_id=eq.${encodeURIComponent(tournamentId)}&order=id.asc&limit=${NEXT_EVENT_LIMIT}`,
  );
  const ids = events.map((e) => (e as { id?: unknown } | null)?.id).filter(isUuid);
  const today = istDateOf(now) ?? '';
  const from = istInstant(today, '00:00');
  if (ids.length === 0 || !from) return [];
  const matches = await read(
    'public_competition_matches',
    `select=${encodeURIComponent(NEXT_MATCH_COLUMNS.join(','))}&event_id=in.(${ids.join(',')})&status=in.(${NEXT_STATUSES.join(',')})` +
      `&scheduled_at=gte.${encodeURIComponent(from)}&order=scheduled_at.asc,id.asc&limit=${NEXT_ROW_LIMIT}`,
  );
  return upNextFromRows(events, matches, today);
}

/** /scores/ says which tournament a match belongs to: the public name, or nothing when it cannot be read. */
async function withTournamentNames(read: ReadView, matches: LiveMatchJson[]): Promise<LiveMatchJson[]> {
  const ids = [...new Set(matches.map((m) => m.tournamentId))];
  try {
    const rows = (await read('public_tournaments', `select=id,name&id=in.(${ids.join(',')})&limit=${LIVE_ROW_LIMIT}`)) as ({ id?: unknown; name?: unknown } | null)[];
    const names = new Map(rows.map((r) => [r?.id, typeof r?.name === 'string' ? r.name.trim() : '']));
    return matches.map((m) => {
      const tournament = names.get(m.tournamentId);
      return tournament ? { ...m, tournament } : m;
    });
  } catch {
    return matches;
  }
}

export function createLiveScoresHandler(deps: LiveScoresHandlerDeps, scope: LiveScope = 'event'): (request: Request, eventKey: string | undefined) => Promise<Response> {
  const column = scope === 'all' ? null : SCOPE_COLUMN[scope];
  return async (request, eventKey) => {
    const head = request.method === 'HEAD';
    if (request.method !== 'GET' && !head) return json({ live: false, error: 'method' }, 405, NO_STORE, false, { allow: 'GET, HEAD' });
    if (!deps.enabled) return json({ live: false } satisfies LiveScoresResponse, 200, LIVE_SCORES_CACHE_CONTROL, head);
    if ((column !== null && !isUuid(eventKey)) || hasQuery(request.url)) return json({ live: false, error: 'bad_request' }, 400, NO_STORE, head);
    if (deps.allow && !deps.allow(request)) return json({ live: false, error: 'rate_limited' }, 429, NO_STORE, head, { 'retry-after': '60' });
    const url = (deps.supabaseUrl ?? '').trim();
    const key = (deps.publishableKey ?? '').trim();
    if (url === '' || key === '' || !isAcceptableSupabaseUrl(url, deps.allowLocalUrl === true)) {
      return json({ live: false, error: 'unavailable' }, 503, NO_STORE, head);
    }
    const id = (eventKey ?? 'all').toLowerCase();
    const query =
      `select=${encodeURIComponent(LIVE_VIEW_COLUMNS.join(','))}${column ? `&${column}=eq.${encodeURIComponent(id)}` : ''}` +
      `&order=match_number.asc,match_id.asc&limit=${LIVE_ROW_LIMIT}`;
    /** One read of an api view with the publishable key; throws on anything but a list. */
    const read = async (view: string, q: string): Promise<unknown[]> => {
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(deps.timeoutMs ?? 5000) : undefined;
      const res = await deps.fetch(`${url.replace(/\/+$/, '')}/rest/v1/${view}?${q}`, {
        method: 'GET',
        headers: { apikey: key, accept: 'application/json', 'accept-profile': 'api' },
        signal,
      });
      const body: unknown = res.ok ? await res.json() : null;
      if (!Array.isArray(body)) throw new Error(`live_read_failed_${view}`);
      return body;
    };
    const now = deps.now();
    let rows: unknown[];
    let upNext: UpNextJson[] | null = null;
    try {
      [rows, upNext] = await Promise.all([read(LIVE_VIEW, query), scope === 'tournament' ? readUpNext(read, id, now).catch(() => null) : null]);
    } catch {
      return json({ live: false, error: 'unavailable' }, 503, NO_STORE, head);
    }
    const parsed = rows.map(parseLiveRow).filter((r): r is NonNullable<typeof r> => r !== null && (column === null || r[column] === id));
    let matches = parsed.map(toLiveMatchJson);
    if (scope === 'all' && matches.length > 0) matches = await withTournamentNames(read, matches);
    const body: LiveScoresResponse = {
      live: matches.some((m) => m.isLive),
      eventId: scope === 'event' ? id : (parsed[0]?.event_id ?? null),
      ...(scope === 'event' ? {} : { scope, key: id }),
      windowSeconds: parsed[0]?.live_window_seconds ?? null,
      checkedAt: now.toISOString(),
      checkedAtText: formatTimeIst(now) ?? '',
      matches,
      ...(scope === 'tournament' ? { upNext } : {}),
    };
    return json(body, 200, LIVE_SCORES_CACHE_CONTROL, head);
  };
}
