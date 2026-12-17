// The hand-written Realtime listener (D-131) against a fake socket, and how the page applies its messages. Fictional data only.
import { describe, expect, it } from 'vitest';
import { createRealtime, socketUrl, type SocketLike, type RealtimeState } from '../../src/lib/live-scores/realtime';
import { applyMessage, mergeAnswer, type LiveData } from '../../src/components/competition/live/client';
import { liveRow } from './fixtures';

const URL_OK = 'https://abcdefghijklmnop.supabase.co';
const KEY = ['sb', 'publishable', 'FAKEFAKEFAKEFAKE1234'].join('_');
const M = '0c000000-0000-4000-8000-0000000000d1';
const E = '0c000000-0000-4000-8000-0000000000e1';

class FakeSocket implements SocketLike {
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  onopen: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  constructor(public url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.readyState = 3;
    this.onclose?.({});
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(msg: unknown) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

function harness(topics = [`live:event:${E}`]) {
  const sockets: FakeSocket[] = [];
  const timers: { fn: () => void; ms: number; id: number }[] = [];
  const states: RealtimeState[] = [];
  const messages: [string, unknown, string][] = [];
  let n = 0;
  const rt = createRealtime({
    supabaseUrl: URL_OK,
    publishableKey: KEY,
    topics,
    onMessage: (e, p, t) => messages.push([e, p, t]),
    onState: (s) => states.push(s),
    open: (url) => {
      const s = new FakeSocket(url);
      sockets.push(s);
      return s;
    },
    setTimer: (fn, ms) => {
      n += 1;
      timers.push({ fn, ms, id: n });
      return n;
    },
    clearTimer: (h) => {
      const i = timers.findIndex((t) => t.id === h);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  return { rt, sockets, timers, states, messages };
}

describe('socketUrl', () => {
  it('builds the wss address with the publishable key and protocol version', () => {
    expect(socketUrl(URL_OK, KEY)).toBe(`wss://abcdefghijklmnop.supabase.co/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`);
  });
  it('refuses http (except localhost), credentials in the URL, a query, and odd keys', () => {
    expect(socketUrl('http://abc.supabase.co', KEY)).toBeNull();
    expect(socketUrl('https://user:pw@abc.supabase.co', KEY)).toBeNull();
    expect(socketUrl('https://abc.supabase.co/?x=1', KEY)).toBeNull();
    expect(socketUrl(URL_OK, 'short')).toBeNull();
    expect(socketUrl(URL_OK, 'has space in it for sure ok')).toBeNull();
    expect(socketUrl('http://localhost:54321', KEY)).toMatch(/^ws:\/\/localhost:54321\//);
  });
});

describe('createRealtime', () => {
  it('joins each public topic, reports open after the join replies, and passes broadcasts on', () => {
    const h = harness();
    h.rt.start();
    const s = h.sockets[0]!;
    s.open();
    const join = s.sent.find((m) => m.event === 'phx_join');
    expect(join).toMatchObject({ topic: `realtime:live:event:${E}`, payload: { config: { private: false, broadcast: { self: false } } } });
    expect(h.states).toEqual(['connecting']);
    s.receive({ topic: `realtime:live:event:${E}`, event: 'phx_reply', payload: { status: 'ok', response: {} }, ref: join?.ref });
    expect(h.states.at(-1)).toBe('open');
    s.receive({ topic: `realtime:live:event:${E}`, event: 'broadcast', payload: { type: 'broadcast', event: 'score', payload: { match_id: M } } });
    expect(h.messages).toEqual([['score', { match_id: M }, `live:event:${E}`]]);
  });

  it('ignores other topics, bad JSON and anything that is not a broadcast', () => {
    const h = harness();
    h.rt.start();
    const s = h.sockets[0]!;
    s.open();
    s.receive({ topic: 'realtime:live:event:other', event: 'broadcast', payload: { event: 'score', payload: {} } });
    s.onmessage?.({ data: '{not json' });
    s.receive({ topic: `realtime:live:event:${E}`, event: 'presence_state', payload: {} });
    expect(h.messages).toEqual([]);
  });

  it('sends heartbeats and reconnects with backoff after the socket closes', () => {
    const h = harness();
    h.rt.start();
    h.sockets[0]!.open();
    const beat = h.timers.find((t) => t.ms === 25_000);
    expect(beat).toBeDefined();
    beat!.fn();
    expect(h.sockets[0]!.sent.some((m) => m.topic === 'phoenix' && m.event === 'heartbeat')).toBe(true);
    h.sockets[0]!.close();
    expect(h.states.at(-1)).toBe('closed');
    const retry = h.timers.find((t) => t.ms === 1_000);
    expect(retry).toBeDefined();
    retry!.fn();
    expect(h.sockets).toHaveLength(2);
  });

  it('accepts only live:match|event|court topics with an id, and stop() closes without reconnecting', () => {
    const h = harness(['live:event:not-an-id', 'something-else']);
    h.rt.start();
    expect(h.sockets).toHaveLength(0);
    expect(h.states).toEqual(['closed']);
    const g = harness();
    g.rt.start();
    g.sockets[0]!.open();
    g.rt.stop();
    expect(g.timers.filter((t) => t.ms === 1_000)).toHaveLength(0);
  });
});

describe('applying messages on the page', () => {
  const row = (over: Record<string, unknown> = {}) => liveRow({ match_id: M, event_id: E, ...over });
  const accept = (r: { event_id: string }) => r.event_id === E;

  it('a score message adds or replaces the match, with names only through publicSide', () => {
    let d: LiveData = { matches: [] };
    d = applyMessage(d, 'score', row({ points_a: 4 }), accept);
    expect(d.matches).toHaveLength(1);
    expect(d.matches[0]).toMatchObject({ id: M, current: { a: 4, b: 5 }, sideA: 'Demo Arun' });
    d = applyMessage(d, 'score', row({ points_a: 5, last_update: '2026-11-07T05:13:00+00:00' }), accept);
    expect(d.matches).toHaveLength(1);
    expect(d.matches[0]).toMatchObject({ current: { a: 5, b: 5 } });
    d = applyMessage(d, 'score', row({ side_b_protected: true }), accept);
    // an older message after a newer one is ignored
    expect(d.matches[0]).toMatchObject({ current: { a: 5, b: 5 } });
    const masked = applyMessage({ matches: [] }, 'score', row({ side_b_protected: true }), accept);
    expect(masked.matches[0]).toMatchObject({ sideB: 'Protected player' });
  });

  it('a row that does not fit, or of another event, is not shown; gone removes the match', () => {
    expect(applyMessage({ matches: [] }, 'score', { match_id: M, junk: true }, accept).matches).toEqual([]);
    const d = applyMessage({ matches: [] }, 'score', row(), accept);
    expect(applyMessage(d, 'score', row({ event_id: '0c000000-0000-4000-8000-0000000000e9' }), accept).matches).toEqual([]);
    expect(applyMessage(d, 'gone', { match_id: M }, accept).matches).toEqual([]);
    expect(applyMessage(d, 'whatever', {}, accept)).toBe(d);
  });

  it('a cached endpoint answer never takes the page back to an older score, and keeps a match Realtime just added', () => {
    const live = applyMessage({ matches: [] }, 'score', row({ points_a: 9, last_update: '2026-11-07T05:20:00+00:00' }), accept);
    const stale = { checkedAtText: '10:42 am', matches: [{ ...(live.matches[0] as object), current: { a: 7, b: 5 }, lastUpdate: '2026-11-07T05:19:00+00:00' }] };
    expect(mergeAnswer(live, stale, new Set()).matches[0]).toMatchObject({ current: { a: 9, b: 5 } });
    expect(mergeAnswer(live, { matches: [] }, new Set([M])).matches).toHaveLength(1);
    expect(mergeAnswer(live, { matches: [] }, new Set()).matches).toHaveLength(0);
  });
});
