// A tiny Supabase Realtime client for PUBLIC broadcast topics only (D-131). Why hand-written: @supabase/supabase-js would add tens of
// kilobytes to every live page (JS budget 81,920 bytes gzip per page, check:js-budget); the pages only LISTEN to public topics, which
// needs the Phoenix channel protocol (vsn 1.0.0, JSON) and nothing else: join, heartbeat, broadcast, reconnect.
//   - Connects with the PUBLISHABLE key (a public build variable). Never sends anything but joins and heartbeats.
//   - Every message is handed to onMessage as unknown data: callers check it field by field (parseLiveRow) before drawing.
//   - Reconnects with backoff (1, 2, 5, 10, then every 30 seconds) and tells the caller its state, so the page can fall back to the
//     cached endpoint while the socket is down.
// Pure apart from the injected socket and timers, so tests drive it with a fake socket.

export type RealtimeState = 'connecting' | 'open' | 'closed';

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onopen: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
}

export interface RealtimeDeps {
  /** https://<ref>.supabase.co (the PUBLIC Supabase URL). */
  supabaseUrl: string;
  /** The PUBLISHABLE key. */
  publishableKey: string;
  /** Topic names without the "realtime:" prefix, e.g. "live:match:<uuid>" or "live:all". At most 5. */
  topics: readonly string[];
  /** A broadcast arrived: its event name ("score", "gone") and payload (unchecked). */
  onMessage: (event: string, payload: unknown, topic: string) => void;
  onState: (state: RealtimeState) => void;
  open: (url: string) => SocketLike;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  heartbeatMs?: number;
}

export interface RealtimeClient {
  start(): void;
  stop(): void;
}

export const HEARTBEAT_MS = 25_000;
const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const TOPIC_RE = /^live:(?:(?:match|event|court):[0-9a-f-]{36}|all)$/;

/** The websocket address for a Supabase project URL, or null when the URL is not an https Supabase-style address. */
export function socketUrl(supabaseUrl: string, publishableKey: string): string | null {
  let u: URL;
  try {
    u = new URL(supabaseUrl);
  } catch {
    return null;
  }
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if ((u.protocol !== 'https:' && !(local && u.protocol === 'http:')) || u.username || u.password || u.search || u.hash) return null;
  if (!/^[A-Za-z0-9_.-]{20,200}$/.test(publishableKey)) return null;
  const proto = u.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${u.host}/realtime/v1/websocket?apikey=${encodeURIComponent(publishableKey)}&vsn=1.0.0`;
}

interface Frame {
  topic?: unknown;
  event?: unknown;
  payload?: unknown;
}

function parseFrame(data: unknown): Frame | null {
  if (typeof data !== 'string') return null;
  try {
    const v: unknown = JSON.parse(data);
    return typeof v === 'object' && v !== null ? (v as Frame) : null;
  } catch {
    return null;
  }
}

export function createRealtime(d: RealtimeDeps): RealtimeClient {
  const topics = d.topics.filter((t) => TOPIC_RE.test(t)).slice(0, 5);
  let sock: SocketLike | null = null;
  let beat: unknown = null;
  let retry: unknown = null;
  let tries = 0;
  let ref = 0;
  let stopped = true;
  const joined = new Set<string>();

  const send = (topic: string, event: string, payload: unknown, joinRef?: string) => {
    if (!sock || sock.readyState !== 1) return;
    ref += 1;
    sock.send(JSON.stringify({ topic, event, payload, ref: String(ref), ...(joinRef ? { join_ref: joinRef } : {}) }));
  };
  const clearAll = () => {
    if (beat !== null) d.clearTimer(beat);
    if (retry !== null) d.clearTimer(retry);
    beat = null;
    retry = null;
  };
  const scheduleBeat = () => {
    beat = d.setTimer(() => {
      send('phoenix', 'heartbeat', {});
      scheduleBeat();
    }, d.heartbeatMs ?? HEARTBEAT_MS);
  };
  const reconnect = () => {
    if (stopped) return;
    const wait = BACKOFF_MS[Math.min(tries, BACKOFF_MS.length - 1)] ?? 30_000;
    tries += 1;
    retry = d.setTimer(() => {
      retry = null;
      connect();
    }, wait);
  };

  function connect(): void {
    const url = socketUrl(d.supabaseUrl, d.publishableKey);
    if (!url || topics.length === 0) {
      d.onState('closed');
      return;
    }
    d.onState('connecting');
    joined.clear();
    let s: SocketLike;
    try {
      s = d.open(url);
    } catch {
      d.onState('closed');
      reconnect();
      return;
    }
    sock = s;
    s.onopen = () => {
      for (const t of topics) {
        const joinRef = String(ref + 1);
        send(`realtime:${t}`, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } }, joinRef);
      }
      scheduleBeat();
    };
    s.onmessage = (ev) => {
      const msg = parseFrame(ev.data);
      if (!msg || typeof msg.topic !== 'string' || typeof msg.event !== 'string') return;
      const topic = msg.topic.startsWith('realtime:') ? msg.topic.slice(9) : msg.topic;
      if (msg.event === 'phx_reply' && topics.includes(topic)) {
        const ok = (msg.payload as { status?: unknown } | null)?.status === 'ok';
        if (ok) {
          joined.add(topic);
          if (joined.size === topics.length) {
            tries = 0;
            d.onState('open');
          }
        }
        return;
      }
      if (msg.event === 'broadcast' && topics.includes(topic)) {
        const p = msg.payload as { event?: unknown; payload?: unknown } | null;
        if (p && typeof p.event === 'string') d.onMessage(p.event, p.payload, topic);
        return;
      }
      if ((msg.event === 'phx_error' || msg.event === 'phx_close') && topics.includes(topic)) s.close();
    };
    const down = () => {
      if (sock !== s) return;
      sock = null;
      clearAll();
      d.onState('closed');
      reconnect();
    };
    s.onclose = down;
    s.onerror = () => {
      try {
        s.close();
      } catch {
        down();
      }
    };
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      tries = 0;
      connect();
    },
    stop() {
      stopped = true;
      clearAll();
      const s = sock;
      sock = null;
      if (s) {
        s.onclose = null;
        try {
          s.close();
        } catch {
          // already closed
        }
      }
      d.onState('closed');
    },
  };
}
