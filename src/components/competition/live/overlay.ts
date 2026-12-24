// The OBS overlay's script (D-131): a transparent scorebug for one match or one court, for an OBS "Browser Source".
//   /overlay/#match=<id>   one match; after it ends it stays on screen marked "Final" until the source is refreshed
//   /overlay/#court=<id>   whatever is live on that court: the live match (or a paused one); empty and invisible between matches
// Options after the id, joined with "&": pos=bl|br|tl|tr|bc|tc (where on the screen, default bl), scale=1..3 (default 1),
// bg=1 (a dark backdrop, for checking it in a normal browser).
// The data is the same as the event page: the cached endpoint once, then Realtime messages (the public view row, checked by
// parseLiveRow, names only through publicSide), with the endpoint every 30 seconds while Realtime is down. Text only (textContent).
import { applyMessage, matchesOf, mergeAnswer, createPoller, type ClientMatch, type DocLike, type El, type LiveData } from './client';
import { createRealtime, type RealtimeState, type SocketLike } from '../../../lib/live-scores/realtime';
import { isUuid } from '../../../lib/live-scores/rules';

export type OverlayKind = 'match' | 'court';
export type OverlayPos = 'bl' | 'br' | 'tl' | 'tr' | 'bc' | 'tc';
export interface OverlayOptions {
  kind: OverlayKind;
  id: string;
  pos: OverlayPos;
  scale: number;
  backdrop: boolean;
}

const POSITIONS: readonly OverlayPos[] = ['bl', 'br', 'tl', 'tr', 'bc', 'tc'];

/** The options after "#" (null when there is no valid match or court id). */
export function parseOverlayHash(hash: string): OverlayOptions | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const match = q.get('match');
  const court = q.get('court');
  const kind: OverlayKind | null = match && isUuid(match) ? 'match' : court && isUuid(court) ? 'court' : null;
  if (!kind) return null;
  const pos = q.get('pos') as OverlayPos | null;
  const scale = Number(q.get('scale') ?? '1');
  return {
    kind,
    id: ((kind === 'match' ? match : court) as string).toLowerCase(),
    pos: pos && POSITIONS.includes(pos) ? pos : 'bl',
    scale: Number.isFinite(scale) ? Math.min(3, Math.max(0.5, scale)) : 1,
    backdrop: q.get('bg') === '1',
  };
}

/** The match a court overlay shows: a live one first (points arriving), then live, then paused; the newest point breaks ties. */
export function pickMatch(list: readonly ClientMatch[], lastUpdate: (id: string) => number): ClientMatch | null {
  const rank = (m: ClientMatch) => (m.isLive ? 0 : m.statusText === 'Paused' ? 2 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || lastUpdate(b.id) - lastUpdate(a.id))[0] ?? null;
}

/** The chip text: LIVE, PAUSED, FINAL or STARTING (the scorebug says only what the score says). */
export function chipText(m: ClientMatch, ended: boolean): string {
  if (ended || m.over) return 'Final';
  if (m.isLive) return 'Live';
  if (m.statusText === 'Paused') return 'Paused';
  if (m.statusText === 'Starting') return 'Starting';
  return 'Live';
}

function el(doc: DocLike, tag: string, cls: string, text?: string): El {
  const e = doc.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** The scorebug for one match (rebuilt on every change; a few dozen nodes). */
export function bug(doc: DocLike, m: ClientMatch, ended: boolean): El {
  const box = el(doc, 'div', 'ob-bug');
  const top = box.appendChild(el(doc, 'div', 'ob-top'));
  const chip = chipText(m, ended);
  top.appendChild(el(doc, 'span', `ob-chip ob-chip-${chip.toLowerCase()}`, chip));
  if (m.label) top.appendChild(el(doc, 'span', 'ob-label', m.label));
  const table = box.appendChild(el(doc, 'table', 'ob-table'));
  table.setAttribute('aria-label', `${m.sideA} versus ${m.sideB}`);
  const body = table.appendChild(el(doc, 'tbody', ''));
  const showCurrent = !m.over && !ended;
  for (const s of ['A', 'B'] as const) {
    const k = s === 'A' ? 'a' : 'b';
    const row = body.appendChild(el(doc, 'tr', ''));
    const name = row.appendChild(el(doc, 'th', 'ob-name'));
    name.setAttribute('scope', 'row');
    const dot = name.appendChild(el(doc, 'span', m.server === s && showCurrent ? 'ob-serve ob-serve-on' : 'ob-serve'));
    dot.setAttribute('aria-hidden', 'true');
    name.appendChild(el(doc, 'span', 'ob-name-text', s === 'A' ? m.sideA : m.sideB));
    if (m.server === s && showCurrent) name.appendChild(el(doc, 'span', 'ob-sr', ' (serving)'));
    m.games.forEach((g, i) => {
      const won = g[k] > g[k === 'a' ? 'b' : 'a'];
      const td = row.appendChild(el(doc, 'td', won ? 'ob-game ob-game-won' : 'ob-game', String(g[k])));
      td.setAttribute('title', `Game ${i + 1}`);
    });
    if (showCurrent) row.appendChild(el(doc, 'td', 'ob-current', String(m.current[k])));
  }
  return box;
}

/** Wires the overlay page. */
export function startOverlay(doc: Document = document, win: Window = window): void {
  const root = doc.querySelector<HTMLElement>('[data-overlay]');
  const help = doc.querySelector<HTMLElement>('[data-overlay-help]');
  if (!root) return;
  const opts = parseOverlayHash(win.location.hash);
  if (!opts) {
    if (help) help.hidden = false;
    return;
  }
  if (help) help.hidden = true;
  root.dataset.pos = opts.pos;
  root.style.setProperty('--ob-scale', String(opts.scale));
  if (opts.backdrop) doc.documentElement.dataset.backdrop = '1';
  const endpoint = `/api/live-scores/${opts.kind}/${opts.id}`;
  const rtUrl = root.dataset.rtUrl ?? '';
  const rtKey = root.dataset.rtKey ?? '';
  let rt: RealtimeState | 'off' = rtUrl && rtKey ? 'connecting' : 'off';
  let kept: LiveData = { matches: [] };
  let last: ClientMatch | null = null; // match mode: the last score shown, kept (as "Final") after the match leaves the live list
  const recent = new Map<string, number>();
  const gone = new Map<string, number>(); // the endpoint may be cached: a match that just left must not come back from it
  const seen = new Map<string, number>();
  const lately = (times: Map<string, number>) => new Set([...times].filter(([, t]) => Date.now() - t < 60_000).map(([id]) => id));

  const draw = (): number => {
    const list = matchesOf(kept);
    for (const m of list) if (!seen.has(m.id)) seen.set(m.id, Date.now());
    const m = opts.kind === 'match' ? (list.find((x) => x.id === opts.id) ?? null) : pickMatch(list, (id) => recent.get(id) ?? seen.get(id) ?? 0);
    if (m && opts.kind === 'match') last = m;
    const show = m ?? (opts.kind === 'match' ? last : null);
    if (!show) {
      root.dataset.state = 'empty';
      root.replaceChildren();
      return 0;
    }
    root.dataset.state = 'on';
    root.replaceChildren(bug(doc as unknown as DocLike, show, m === null) as unknown as Node);
    return 1;
  };

  const poller = createPoller({
    load: async () => {
      const res = await fetch(endpoint, { headers: { accept: 'application/json' }, credentials: 'omit' });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    draw: (data) => {
      kept = mergeAnswer(kept, data, lately(recent), lately(gone));
      draw();
      // keep looking even with nothing on court: the next match starts later
      return 1;
    },
    // OBS may report a source as hidden; an overlay always keeps its score current
    visible: () => true,
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    intervalMs: 30_000,
    idleMs: 60_000,
    instant: () => rt === 'open',
  });
  poller.start();
  if (rt === 'off' || typeof WebSocket === 'undefined') return;
  createRealtime({
    supabaseUrl: rtUrl,
    publishableKey: rtKey,
    topics: [`live:${opts.kind}:${opts.id}`],
    onMessage: (event, payload) => {
      const id = (payload as { match_id?: unknown } | null)?.match_id;
      if (typeof id === 'string') {
        const [now, before] = event === 'gone' ? [gone, recent] : [recent, gone];
        now.set(id, Date.now());
        before.delete(id);
      }
      kept = applyMessage(kept, event, payload, (row) => (opts.kind === 'match' ? row.match_id === opts.id : row.court_id === opts.id));
      draw();
    },
    onState: (state) => {
      const was = rt;
      rt = state;
      if (state === 'open' && was !== 'open') poller.lookNow();
    },
    open: (url) => new WebSocket(url) as unknown as SocketLike,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  }).start();
}
