// The event page's near-live script (D-113). Progressive enhancement: without it the page is the static snapshot and never says "Live".
//   - Asks /api/live-scores/<event-id> once when the page is visible; keeps asking about every minute ONLY while the answer lists a
//     live or paused match AND the page is visible (a hidden tab asks nothing). With nothing live it stops, and checks again when the
//     tab becomes visible, at most once a minute.
//   - Writes text only (textContent, createElement): no HTML from the network ever reaches the page. Every word comes ready from the
//     server (names already masked: "Protected player").
//   - The one-line summary is aria-live="polite"; the score tables update quietly (a screen reader is not interrupted every minute).
//   - Instant updates (D-131, only when the page carries data-rt-url): a Realtime connection to the event's public topic brings every
//     point as the public view row, checked by parseLiveRow and named only through publicSide (the endpoint's own rules). While the
//     connection is open the endpoint is asked only every few minutes (a resync); while it is down the page asks every minute as above.
//   - On an event page a live match also shows inside the draw (D-159): the word "Live" and the score as text in the bracket box whose
//     data-match-db-id is that match, taken out again when the match ends, pauses or goes stale (drawBracket).
//   - "Live" never outlives its score: when no point arrives for the owner's live window, the page itself takes the word away
//     (createFreshness), even while the Realtime connection is silent.
//   - The Live courts page of a tournament (./courts.ts) uses the same connection code (follow).
// No framework, no dependency but the shared modules: it must stay tiny (JS budget 81,920 bytes gzip per page, check:js-budget).
import { LIVE_IDLE_POLL_MS, LIVE_POLL_MS, LIVE_WINDOW_SECONDS_DEFAULT } from '../../../lib/live-scores/rules';
import { parseLiveRow, toLiveMatchJson } from '../../../lib/live-scores/public';
import { createRealtime, type RealtimeState, type SocketLike } from '../../../lib/live-scores/realtime';

// ------------------------------------------------------------------ the answer, checked loosely (the server already checked it)

export interface ClientGame {
  a: number;
  b: number;
}
export interface ClientMatch {
  id: string;
  courtId: string | null;
  label: string;
  isLive: boolean;
  statusText: string;
  sideA: string;
  sideB: string;
  games: ClientGame[];
  current: ClientGame;
  gameNumber: number;
  gamesWon: ClientGame;
  server: 'A' | 'B' | null;
  lastUpdateText: string;
  over: boolean;
  /** Where the match belongs (D-159); '' when the answer does not say. */
  tournamentId: string;
  tournament: string;
  event: string;
  court: string;
  round: string;
  /** The last point's instant as sent ('' before the first point), and how long it counts as live. */
  lastUpdate: string;
  windowSeconds: number;
}

const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 99;
const words = (v: unknown): string => (typeof v === 'string' && v.length <= 200 ? v : '');
const pair = (v: unknown): v is ClientGame => typeof v === 'object' && v !== null && num((v as ClientGame).a) && num((v as ClientGame).b);

/** The matches of an answer that have every field; anything else is ignored. */
export function matchesOf(data: unknown): ClientMatch[] {
  const list = (data as { matches?: unknown } | null)?.matches;
  if (!Array.isArray(list)) return [];
  const out: ClientMatch[] = [];
  for (const m of list.slice(0, 50)) {
    const x = m as Record<string, unknown>;
    if (!str(x.id) || !str(x.label) || typeof x.isLive !== 'boolean' || !str(x.statusText) || !str(x.sideA) || !str(x.sideB)) continue;
    if (!Array.isArray(x.games) || !x.games.every(pair) || !pair(x.current) || !num(x.gameNumber) || !pair(x.gamesWon)) continue;
    const games = (x.games as ClientGame[]).slice(0, 5);
    out.push({
      id: x.id,
      courtId: str(x.courtId) ? x.courtId : null,
      label: x.label,
      isLive: x.isLive,
      statusText: x.statusText,
      sideA: x.sideA,
      sideB: x.sideB,
      games,
      current: x.current as ClientGame,
      gameNumber: x.gameNumber as number,
      gamesWon: x.gamesWon as ClientGame,
      server: x.server === 'A' || x.server === 'B' ? x.server : null,
      lastUpdateText: str(x.lastUpdateText) ? x.lastUpdateText : '',
      // the game in progress is shown only while one is being played (after the last rally of a won match there is none)
      over: (x.gameNumber as number) <= games.length,
      tournamentId: words(x.tournamentId),
      tournament: words(x.tournament),
      event: words(x.event),
      court: words(x.court),
      round: words(x.round),
      lastUpdate: words(x.lastUpdate),
      windowSeconds: typeof x.windowSeconds === 'number' && x.windowSeconds > 0 ? x.windowSeconds : LIVE_WINDOW_SECONDS_DEFAULT,
    });
  }
  return out;
}

/** The polite one-line summary. */
export function summaryText(matches: readonly ClientMatch[]): string {
  const live = matches.filter((m) => m.isLive).length;
  const rest = matches.length - live;
  const n = (k: number) => `${k} match${k === 1 ? '' : 'es'}`;
  if (live > 0 && rest > 0) return `Live now: ${n(live)}. ${n(rest)} paused or waiting for the next point.`;
  if (live > 0) return `Live now: ${n(live)}.`;
  return `${n(rest)} in progress, paused or waiting for the next point.`;
}

// ------------------------------------------------------------------ drawing (text only)

/** The few DOM features used, so tests can pass a small fake document. */
export interface El {
  textContent: string | null;
  className: string;
  hidden: boolean;
  setAttribute(name: string, value: string): void;
  appendChild<T>(child: T): T;
  replaceChildren(...nodes: unknown[]): void;
}
export interface DocLike {
  createElement(tag: string): El;
}

export function el(doc: DocLike, tag: string, cls = '', text?: string): El {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** One match card, in the same shape as MatchScoreboard.astro (a real table, side A first, the status always as words). */
export function card(doc: DocLike, m: ClientMatch, context = false): El {
  const article = el(doc, 'article', 'ps-card p-4 sm:p-5');
  article.setAttribute('data-live-match', m.id);
  article.setAttribute('data-live', m.isLive ? 'true' : 'false');
  const top = article.appendChild(el(doc, 'div', 'flex flex-wrap items-center justify-between gap-2'));
  top.appendChild(el(doc, 'p', 'text-small font-bold uppercase tracking-wider text-fg-muted', m.label));
  top.appendChild(el(doc, 'span', `ps-chip ${m.isLive ? 'ps-chip-live' : 'ps-chip-ink'}`, m.statusText));
  const h = article.appendChild(el(doc, 'h3', 'mt-2 text-h4'));
  h.textContent = `${m.sideA} versus ${m.sideB}`;

  // which event and tournament (the pages that show every tournament: /scores/ and the home page)
  const where = context ? [m.event, m.tournament].filter(Boolean).join(' · ') : '';
  if (where) article.appendChild(el(doc, 'p', 'mt-1 text-small text-fg-muted', where));
  scoreTable(doc, article, m);
  return article;
}

/** The score as a real table (side A first, the server in words) and the time of the last point. */
export function scoreTable(doc: DocLike, parent: El, m: ClientMatch): void {
  const wrap = parent.appendChild(el(doc, 'div', 'mt-3 overflow-x-auto'));
  const table = wrap.appendChild(el(doc, 'table', 'ps-scoretable ps-num'));
  table.appendChild(el(doc, 'caption', 'sr-only', `Score: ${m.sideA} versus ${m.sideB}`));
  const headRow = table.appendChild(el(doc, 'thead')).appendChild(el(doc, 'tr'));
  const th = (row: El, text: string, scope: 'col' | 'row') => {
    const c = row.appendChild(el(doc, 'th', '', text));
    c.setAttribute('scope', scope);
    return c;
  };
  th(headRow, 'Side', 'col');
  m.games.forEach((_, i) => th(headRow, `Game ${i + 1}`, 'col'));
  if (!m.over) th(headRow, `Game ${m.gameNumber} (now)`, 'col');
  th(headRow, 'Games won', 'col');
  const body = table.appendChild(el(doc, 'tbody'));
  for (const s of ['A', 'B'] as const) {
    const row = body.appendChild(el(doc, 'tr'));
    const name = s === 'A' ? m.sideA : m.sideB;
    th(row, m.server === s ? `${name} (serving)` : name, 'row');
    const k = s === 'A' ? 'a' : 'b';
    for (const g of m.games) row.appendChild(el(doc, 'td', '', String(g[k])));
    if (!m.over) row.appendChild(el(doc, 'td', 'font-extrabold', String(m.current[k])));
    row.appendChild(el(doc, 'td', '', String(m.gamesWon[k])));
  }
  if (m.lastUpdateText) parent.appendChild(el(doc, 'p', 'mt-2 text-caption text-fg-muted', `Last point at ${m.lastUpdateText}.`));
}

/** When the scores were checked and how often they move. */
export function paceText(data: unknown, rt: RealtimeState | 'off'): string {
  const at = (data as { checkedAtText?: unknown } | null)?.checkedAtText;
  const pace =
    rt === 'open'
      ? 'Scores update as each point is played.'
      : rt === 'off'
        ? 'Scores refresh about every minute while this page is open.'
        : 'Reconnecting. Meanwhile scores refresh about every minute.';
  return `${str(at) && at && rt !== 'open' ? `Checked at ${at}. ` : ''}${pace} Results count only once the organiser confirms them.`;
}

export interface LiveParts {
  root: El;
  summary: El;
  checked: El;
  list: El;
}

/** Draws an answer; returns how many matches are shown (0 hides the whole region). `context`: name the event and tournament. */
export function render(parts: LiveParts, data: unknown, doc: DocLike, rt: RealtimeState | 'off' = 'off', matches: readonly ClientMatch[] = matchesOf(data), context = false): number {
  if (matches.length === 0) {
    parts.root.hidden = true;
    parts.list.replaceChildren();
    if (parts.summary.textContent !== '') parts.summary.textContent = '';
    return 0;
  }
  parts.root.hidden = false;
  const text = summaryText(matches);
  // only a real change is announced
  if (parts.summary.textContent !== text) parts.summary.textContent = text;
  parts.checked.textContent = paceText(data, rt);
  parts.list.replaceChildren(
    ...matches.map((m) => {
      const li = el(doc, 'li');
      li.appendChild(card(doc, m, context));
      return li;
    }),
  );
  return matches.length;
}

// ------------------------------------------------------------------ "Live" only while points arrive

export interface Freshness {
  /** The matches as they should read now: one whose last point is older than its live window is not live any more. */
  apply(matches: readonly ClientMatch[], checkedAt?: unknown): ClientMatch[];
}

/**
 * Counts the time since each last point on THIS device from when the page learned of it, so a phone with a wrong clock changes nothing:
 * the age at that moment comes from the server's own two times (checkedAt minus the last point), or is zero for a Realtime message.
 */
export function createFreshness(now: () => number): Freshness {
  const seen = new Map<string, { point: string; since: number }>();
  return {
    apply(matches, checkedAt) {
      const checked = str(checkedAt) ? Date.parse(checkedAt) : NaN;
      return matches.map((m) => {
        const known = seen.get(m.id);
        let since = known?.since ?? now();
        if (known?.point !== m.lastUpdate) {
          const age = checked - Date.parse(m.lastUpdate);
          since = now() - (age > 0 ? age : 0);
          seen.set(m.id, { point: m.lastUpdate, since });
        }
        return m.isLive && now() - since > m.windowSeconds * 1000 ? { ...m, isLive: false, statusText: 'Score may be out of date' } : m;
      });
    },
  };
}

// ------------------------------------------------------------------ the live score inside the draw (D-159)

const plain = (e: Element | undefined): string => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

/**
 * Is the box's top line the live match's side B? The draw puts a side on the line it came from, the score sheet may list it the other way
 * round. data-db-swapped ("true" or "false") says so when the page knows; otherwise the two printed names decide. null = cannot tell
 * (two protected sides read the same): the score is then left out rather than shown against the wrong side.
 */
function topIsSideB(box: HTMLElement, m: ClientMatch): boolean | null {
  const flag = box.dataset.dbSwapped;
  if (flag === 'true' || flag === 'false') return flag === 'true';
  const [top, bottom] = [...box.querySelectorAll('.ps-bracket-name')].map(plain);
  if (m.sideA === m.sideB) return null;
  if (top === m.sideA && bottom === m.sideB) return false;
  if (top === m.sideB && bottom === m.sideA) return true;
  return null;
}

/** "21-19, 7-5" with the box's top line first; the game number alone when the lines cannot be told apart. */
export function bracketScore(m: ClientMatch, swapped: boolean | null): string {
  if (swapped === null) return `Game ${m.gameNumber}`;
  return [...m.games, m.current].map((g) => (swapped ? `${g.b}-${g.a}` : `${g.a}-${g.b}`)).join(', ');
}

/** Writes "Live" and the score into the draw's box of every live match and clears every other box. Returns how many boxes are live. */
export function drawBracket(doc: Document, matches: readonly ClientMatch[]): number {
  const live = new Map(matches.filter((m) => m.isLive && !m.over).map((m) => [m.id.toLowerCase(), m]));
  let shown = 0;
  for (const box of doc.querySelectorAll<HTMLElement>('[data-match-db-id]')) {
    const m = live.get((box.dataset.matchDbId ?? '').toLowerCase());
    const old = box.querySelector('[data-bracket-live]');
    if (!m) {
      old?.remove();
      delete box.dataset.liveNow;
      continue;
    }
    shown += 1;
    const score = bracketScore(m, topIsSideB(box, m));
    // the box's own status line ("Scheduled") steps aside while the match is live (LiveScoresRegion.astro)
    box.dataset.liveNow = 'true';
    const line = old ?? (box.querySelector('.ps-bracket-match') ?? box).appendChild(doc.createElement('p'));
    if (!old) {
      line.className = 'ps-bracket-live';
      line.setAttribute('data-bracket-live', '');
      const chip = line.appendChild(doc.createElement('span'));
      chip.className = 'ps-chip ps-chip-live';
      chip.textContent = 'Live';
      line.appendChild(doc.createElement('span')).className = 'ps-num';
    }
    const text = line.lastElementChild;
    if (text && text.textContent !== ` ${score}`) text.textContent = ` ${score}`;
  }
  return shown;
}

// ------------------------------------------------------------------ instant updates (D-131)

/** The answer the page keeps: the endpoint's shape, updated by Realtime messages in between. */
export interface LiveData {
  matches: unknown[];
  checkedAtText?: string;
  checkedAt?: string;
  /** The Live courts page only: the next matches of every court (./courts.ts reads them). */
  upNext?: unknown[];
}

const idOf = (m: unknown): string | null => {
  const id = (m as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : null;
};
const timeOf = (m: unknown): number => {
  const t = (m as { lastUpdate?: unknown } | null)?.lastUpdate;
  const n = typeof t === 'string' ? Date.parse(t) : NaN;
  return Number.isNaN(n) ? -Infinity : n;
};

/**
 * One Realtime message applied to the kept answer. 'score' carries one public view row: checked field by field and named only through
 * toLiveMatchJson (publicSide), exactly like the endpoint; a row that does not fit is ignored. 'gone' removes the match.
 * `accept` filters rows by scope (the event page keeps only its event; the court overlay only its court).
 */
export function applyMessage(data: LiveData, event: string, payload: unknown, accept: (row: { event_id: string; court_id: string | null; match_id: string; tournament_id: string }) => boolean): LiveData {
  if (event === 'gone') {
    const id = (payload as { match_id?: unknown } | null)?.match_id;
    return data.matches.some((m) => typeof id === 'string' && idOf(m) === id) ? { ...data, matches: data.matches.filter((m) => idOf(m) !== id) } : data;
  }
  if (event !== 'score') return data;
  const row = parseLiveRow(payload);
  if (!row) return data;
  if (!accept(row)) {
    // a match that moved to another court or event leaves this page; a message about somebody else's match changes nothing
    if (!data.matches.some((m) => idOf(m) === row.match_id)) return data;
    return { ...data, matches: data.matches.filter((m) => idOf(m) !== row.match_id) };
  }
  const json = toLiveMatchJson(row);
  const at = data.matches.findIndex((m) => idOf(m) === json.id);
  const matches = [...data.matches];
  if (at >= 0) {
    if (timeOf(matches[at]) > timeOf(json)) return data; // an older message after a newer one
    matches[at] = json;
  } else matches.push(json);
  return { ...data, matches };
}

/**
 * A fresh endpoint answer merged with what Realtime brought: the endpoint is cached for up to about 45 seconds, so a match the page
 * holds with a newer point keeps the newer score, and a match Realtime added within the last minute is kept even if the cached answer
 * does not list it yet. `gone`: matches Realtime took away within the last minute; the cached answer may still list them.
 */
export function mergeAnswer(kept: LiveData, fresh: unknown, recent: ReadonlySet<string>, gone: ReadonlySet<string> = new Set()): LiveData {
  const list = (fresh as { matches?: unknown } | null)?.matches;
  const at = (fresh as { checkedAtText?: unknown } | null)?.checkedAtText;
  if (!Array.isArray(list)) return kept;
  const byId = new Map(kept.matches.map((m) => [idOf(m), m] as const));
  const out: unknown[] = list.filter((m) => !gone.has(idOf(m) ?? '')).map((m) => {
    const mine = byId.get(idOf(m));
    // the newer score, plus what only the endpoint knows (the tournament's name)
    return mine !== undefined && timeOf(mine) > timeOf(m) ? { ...(m as object), ...(mine as object) } : m;
  });
  const ids = new Set(out.map(idOf));
  for (const m of kept.matches) if (!ids.has(idOf(m)) && recent.has(idOf(m) ?? '')) out.push(m);
  const checked = (fresh as { checkedAt?: unknown }).checkedAt;
  const next = (fresh as { upNext?: unknown }).upNext;
  return {
    matches: out,
    checkedAtText: typeof at === 'string' ? at : kept.checkedAtText,
    checkedAt: typeof checked === 'string' ? checked : undefined,
    // a failed read of the next matches (null) keeps the ones already shown
    upNext: Array.isArray(next) ? next : kept.upNext,
  };
}

// ------------------------------------------------------------------ polling

export interface PollerDeps {
  load: () => Promise<unknown>;
  /** Draws the answer; returns the number of matches shown. */
  draw: (data: unknown) => number;
  visible: () => boolean;
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  intervalMs?: number;
  /** How often a visible page looks again while nothing is live (default 5 minutes). */
  idleMs?: number;
  /** While this says true (an open Realtime connection), the page looks again only every idle period (a resync). */
  instant?: () => boolean;
}

export interface Poller {
  /** The first look (when the page is visible). */
  start: () => void;
  /** Call on every visibilitychange. */
  visibilityChanged: () => void;
  /** For tests: is a next look planned? */
  planned: () => boolean;
  /** Look at once (after a Realtime reconnect: catch up on what was missed). */
  lookNow: () => void;
}

export function createPoller(d: PollerDeps): Poller {
  const idle = d.idleMs ?? LIVE_IDLE_POLL_MS;
  const pace = () => (d.instant?.() ? idle : (d.intervalMs ?? LIVE_POLL_MS));
  let timer: unknown = null;
  let busy = false;
  let active = false;
  let last = -Infinity;

  const cancel = () => {
    if (timer !== null) d.clearTimer(timer);
    timer = null;
  };
  const plan = (ms: number) => {
    cancel();
    timer = d.setTimer(() => {
      timer = null;
      look();
    }, Math.max(0, ms));
  };
  function look(): void {
    if (busy || !d.visible()) return;
    busy = true;
    last = d.now();
    d.load()
      .then((data) => {
        active = d.draw(data) > 0;
      })
      // a failed look keeps what is shown; the next look comes at the same pace as before
      .catch(() => undefined)
      .finally(() => {
        busy = false;
        // every minute while something is live; every few minutes otherwise, so a match that starts later is picked up
        if (d.visible()) plan(active ? pace() : idle);
      });
  }
  return {
    start: () => look(),
    visibilityChanged: () => {
      if (!d.visible()) {
        cancel();
        return;
      }
      if (timer === null && !busy) plan(last + (active ? pace() : idle) - d.now());
    },
    planned: () => timer !== null,
    lookNow: () => {
      cancel();
      look();
    },
  };
}

// ------------------------------------------------------------------ wiring

/** How long a Realtime message outweighs an endpoint answer that may come from the edge cache. */
const RECENT_MS = 60_000;
/** How often a page with a live match checks that its last point is still inside the live window. */
export const FRESH_CHECK_MS = 30_000;

export interface FollowOptions {
  /** The page's region: data-endpoint, data-rt-url, data-rt-key, data-rt-lazy. */
  root: HTMLElement;
  topic: string;
  accept: (row: { event_id: string; tournament_id: string }) => boolean;
  start?: LiveData;
  /** Draws; returns how many matches keep the page asking every minute (0 = the slow pace). */
  draw: (data: LiveData, matches: ClientMatch[], rt: RealtimeState | 'off') => number;
  /** Keep the one-minute look even while Realtime is open (the next matches of a court arrive only through the endpoint). */
  everyMinute?: boolean;
}

/** Follows one endpoint and one Realtime topic and hands every change to `draw`. Returns a way to look again at once. */
export function follow(doc: Document, o: FollowOptions): { lookNow: () => void } {
  const endpoint = o.root.dataset.endpoint ?? '';
  const rtUrl = o.root.dataset.rtUrl ?? '';
  const rtKey = o.root.dataset.rtKey ?? '';
  // data-rt-lazy (the home page): open the Realtime connection only once the endpoint shows a live or paused match, so a visitor who
  // just passes by never holds one of the plan's concurrent connections (VF-RT1: 200 on Free).
  const lazy = o.root.dataset.rtLazy === 'true';
  const rtWanted = Boolean(rtUrl && rtKey) && typeof WebSocket !== 'undefined';
  let rt: RealtimeState | 'off' = rtWanted && !lazy ? 'connecting' : 'off';
  let rtStarted = false;
  let startRealtime: () => void = () => undefined;
  let kept: LiveData = o.start ?? { matches: [] };
  const recent = new Map<string, number>();
  const gone = new Map<string, number>();
  const lately = (seen: Map<string, number>) => new Set([...seen].filter(([, t]) => Date.now() - t < RECENT_MS).map(([id]) => id));
  const fresh = createFreshness(() => Date.now());
  let freshTimer: ReturnType<typeof setTimeout> | null = null;
  const draw = (): number => {
    const matches = fresh.apply(matchesOf(kept), kept.checkedAt);
    // a match that stops getting points loses the word "Live" without waiting for the next answer
    if (freshTimer !== null) clearTimeout(freshTimer);
    freshTimer = matches.some((m) => m.isLive)
      ? setTimeout(() => {
          freshTimer = null;
          draw();
        }, FRESH_CHECK_MS)
      : null;
    return o.draw(kept, matches, rt);
  };
  const poller = createPoller({
    load: async () => {
      const res = await fetch(endpoint, { headers: { accept: 'application/json' }, credentials: 'omit' });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    draw: (data) => {
      kept = mergeAnswer(kept, data, lately(recent), lately(gone));
      const shown = draw();
      if (shown > 0) startRealtime();
      return shown;
    },
    visible: () => doc.visibilityState === 'visible',
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    instant: () => rt === 'open' && o.everyMinute !== true,
  });
  doc.addEventListener('visibilitychange', poller.visibilityChanged);
  poller.start();
  if (!rtWanted) return poller;
  const realtime = createRealtime({
    supabaseUrl: rtUrl,
    publishableKey: rtKey,
    topics: [o.topic],
    onMessage: (event, payload) => {
      const id = (payload as { match_id?: unknown } | null)?.match_id;
      if (typeof id === 'string') {
        const [now, before] = event === 'gone' ? [gone, recent] : [recent, gone];
        now.set(id, Date.now());
        before.delete(id);
      }
      const next = applyMessage(kept, event, payload, o.accept);
      if (next === kept) return;
      // the server's check time belongs to the endpoint's answer, not to a message that arrived later
      kept = { ...next, checkedAt: undefined };
      draw();
    },
    onState: (state) => {
      const was = rt;
      rt = state;
      if (state === 'open' && was !== 'open') poller.lookNow(); // catch up on anything missed while connecting
      else if (kept.matches.length > 0) draw();
    },
    open: (url) => new WebSocket(url) as unknown as SocketLike,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  startRealtime = () => {
    if (rtStarted) return;
    rtStarted = true;
    if (rt === 'off') rt = 'connecting';
    realtime.start();
  };
  if (!lazy) startRealtime();
  return poller;
}

/** Wires the region of the page, if there is one. Called once by the page's module script. */
export function startLiveScores(doc: Document = document): void {
  const root = doc.querySelector<HTMLElement>('[data-live-scores]');
  const endpoint = root?.dataset.endpoint ?? '';
  const summary = root?.querySelector<HTMLElement>('[data-live-summary]');
  const checked = root?.querySelector<HTMLElement>('[data-live-checked]');
  const list = root?.querySelector<HTMLElement>('[data-live-list]');
  if (!root || !summary || !checked || !list || !/^\/api\/live-scores\/(?:[0-9a-f-]{36}|now)$/i.test(endpoint)) return;
  // /api/live-scores/now is the live courts page (every live match, topic live:all); otherwise one event
  const all = endpoint.endsWith('/now');
  const eventId = all ? '' : endpoint.slice(-36).toLowerCase();
  const parts = { root, summary, checked, list } as unknown as LiveParts;
  // A Realtime message carries the tournament's id, not its name: names come from the endpoint. A new tournament's first match asks for
  // an answer, at most once in 45 seconds (the edge cache may still hold one without it).
  const names = new Map<string, string>();
  let askedAt = -Infinity;
  const line = follow(doc, {
    root,
    topic: all ? 'live:all' : `live:event:${eventId}`,
    accept: (row) => all || row.event_id === eventId,
    draw: (data, matches, rt) => {
      for (const m of matches) if (m.tournament) names.set(m.tournamentId, m.tournament);
      const shown = all ? matches.map((m) => ({ ...m, tournament: names.get(m.tournamentId) ?? '' })) : matches;
      if (all && shown.some((m) => m.tournamentId && !m.tournament) && Date.now() - askedAt > 45_000) {
        askedAt = Date.now();
        setTimeout(() => line.lookNow(), 0);
      }
      if (!all) drawBracket(doc, matches);
      return render(parts, data, doc as unknown as DocLike, rt, shown, all);
    },
  });
}
