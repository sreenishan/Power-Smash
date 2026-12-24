// The home page's "On court now" strip (data-rt-lazy): the Realtime socket opens only once the endpoint shows a match, so most home page
// visitors never hold one of the plan's concurrent connections (VF-RT1). Pages without the attribute connect at once, as before.
// A small fake document stands in for the DOM (none is installed in the test runner). Fictional data only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startLiveScores, type El } from '../../src/components/competition/live/client';

class FakeEl implements El {
  textContent: string | null = '';
  className = '';
  hidden = true;
  dataset: Record<string, string> = {};
  children: unknown[] = [];
  constructor(private readonly parts: Record<string, FakeEl> = {}) {}
  setAttribute() {}
  appendChild<T>(c: T): T {
    this.children.push(c);
    return c;
  }
  replaceChildren(...n: unknown[]) {
    this.children = n;
  }
  querySelector(sel: string) {
    return this.parts[sel] ?? null;
  }
}

function page(lazy: boolean) {
  const root = new FakeEl({ '[data-live-summary]': new FakeEl(), '[data-live-checked]': new FakeEl(), '[data-live-list]': new FakeEl() });
  root.dataset = { endpoint: '/api/live-scores/now', rtUrl: 'https://example-project.supabase.co', rtKey: ['sb', 'publishable', 'FAKE', 'TEST', 'KEY'].join('_'), ...(lazy ? { rtLazy: 'true' } : {}) };
  const doc = {
    visibilityState: 'visible',
    querySelector: (sel: string) => (sel === '[data-live-scores]' ? root : null),
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    createElement: () => new FakeEl(),
  };
  return { root, doc: doc as unknown as Document };
}

const liveMatch = {
  id: 'aa000000-0000-4000-8000-000000000001',
  label: 'Final · Court 2',
  status: 'live',
  isLive: true,
  statusText: 'Live',
  sideA: 'Demo Arun',
  sideB: 'Protected player',
  games: [{ a: 21, b: 19 }],
  current: { a: 7, b: 5 },
  gameNumber: 2,
  gamesWon: { a: 1, b: 0 },
  server: 'A',
  lastUpdate: '2026-11-07T05:12:00Z',
  lastUpdateText: '10:42 am IST',
};

function stubs(answer: unknown) {
  const sockets: string[] = [];
  class FakeSocket {
    readyState = 0;
    constructor(url: string) {
      sockets.push(url);
    }
    send() {}
    close() {}
    addEventListener() {}
    set onopen(_: unknown) {}
    set onmessage(_: unknown) {}
    set onclose(_: unknown) {}
    set onerror(_: unknown) {}
  }
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('fetch', () => Promise.resolve({ ok: true, json: () => Promise.resolve(answer) }));
  return sockets;
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

describe('lazy Realtime on the home page', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('nothing on court: no socket is opened and the strip stays hidden', async () => {
    const sockets = stubs({ live: false, matches: [] });
    const { root, doc } = page(true);
    startLiveScores(doc);
    await settle();
    expect(sockets).toHaveLength(0);
    expect(root.hidden).toBe(true);
  });

  it('a match on court: the strip shows and ONE socket opens', async () => {
    const sockets = stubs({ live: true, matches: [liveMatch] });
    const { root, doc } = page(true);
    startLiveScores(doc);
    await settle();
    expect(root.hidden).toBe(false);
    expect(sockets).toHaveLength(1);
  });

  it('without the attribute (event pages, /scores/) the socket opens at once, as before', async () => {
    const sockets = stubs({ live: false, matches: [] });
    const { doc } = page(false);
    startLiveScores(doc);
    await settle();
    expect(sockets).toHaveLength(1);
  });
});
