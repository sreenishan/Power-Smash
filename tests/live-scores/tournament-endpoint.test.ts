// GET /api/live-scores/tournament/<id> (D-159): the live matches of one tournament and "Up next" per court, with the same guards and
// cache as the event endpoint; and the tournament names of /api/live-scores/now. Mocked fetch only; fictional data.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createLiveScoresHandler, type LiveScope, type LiveScoresHandlerDeps } from '../../src/lib/live-scores/handler';
import { EVENT, liveRow, nextEvent, nextMatch, uuid } from './fixtures';

const TOURNAMENT = '0c000000-0000-4000-8000-0000000000a1';
const URL_OK = 'https://abcdefghijklmnop.supabase.co';
const KEY = ['sb', 'publishable', 'FAKE'].join('_');
const NOW = new Date('2026-11-07T05:13:00.000Z');

type Answers = Partial<Record<'public_competition_live' | 'public_competition_events' | 'public_competition_matches' | 'public_tournaments', unknown>>;

/** An Error answer = a failed read of that view. */
function setup(answers: Answers = {}, scope: LiveScope = 'tournament', over: Partial<LiveScoresHandlerDeps> = {}) {
  const all: Answers = { public_competition_live: [liveRow()], public_competition_events: [nextEvent()], public_competition_matches: [nextMatch()], public_tournaments: [{ id: TOURNAMENT, name: 'Sample City Open' }], ...answers };
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => {
    const body = all[new URL(url).pathname.split('/').pop() as keyof Answers];
    return body instanceof Error ? new Response('{"message":"secret detail"}', { status: 500 }) : new Response(JSON.stringify(body), { status: 200 });
  });
  const handler = createLiveScoresHandler({ enabled: true, supabaseUrl: URL_OK, publishableKey: KEY, fetch: fetch as unknown as typeof globalThis.fetch, now: () => NOW, ...over }, scope);
  const get = (key: string | undefined = TOURNAMENT, query = '', method = 'GET') => handler(new Request(`https://example.test/api/live-scores/tournament/${key}${query}`, { method }), key);
  const asked = () => fetch.mock.calls.map(([u]) => decodeURIComponent(u));
  return { fetch, get, asked };
}

describe('the tournament endpoint', () => {
  it('answers the live matches and the next ones, with the event endpoint\'s cache', async () => {
    const { get, asked, fetch } = setup();
    const res = await get(TOURNAMENT.toUpperCase());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, s-maxage=30, stale-while-revalidate=15');
    const body = await res.json();
    expect(body).toMatchObject({ live: true, scope: 'tournament', key: TOURNAMENT });
    expect(body.matches[0]).toMatchObject({ court: 'Court 2', event: "Men's singles", round: 'Final', server: 'A' });
    expect(body.upNext).toEqual([expect.objectContaining({ id: uuid(1), court: 'Court 2', when: '10:30 am IST' })]);
    // only this tournament, only its own events, only from the start of the India day, never select *
    const [live, events, matches] = ['live', 'events', 'matches'].map((v) => asked().find((u) => u.includes(`/public_competition_${v}?`))!);
    expect(live).toContain(`&tournament_id=eq.${TOURNAMENT}&`);
    expect(events).toContain(`&tournament_id=eq.${TOURNAMENT}&`);
    expect(matches).toContain(`&event_id=in.(${EVENT})&status=in.(scheduled,ready)&scheduled_at=gte.2026-11-07T00:00:00+05:30&`);
    for (const u of asked()) expect(u).not.toContain('*');
    for (const [, init] of fetch.mock.calls) expect(init?.headers).toEqual({ apikey: KEY, accept: 'application/json', 'accept-profile': 'api' });
  });
  it('the "+" of the India offset is encoded (a bare plus would read as a space)', async () => {
    const { get, fetch } = setup();
    await get();
    expect(fetch.mock.calls.map(([u]) => u).find((u) => u.includes('scheduled_at=gte.'))).toContain('%2B05%3A30');
  });
  it('drops rows of another tournament', async () => {
    const { get } = setup({ public_competition_live: [liveRow({ tournament_id: '0c000000-0000-4000-8000-0000000000a2' })] });
    expect((await (await get()).json()).matches).toEqual([]);
  });
  it('a failed read of the next matches keeps the scores (upNext null); nothing is echoed', async () => {
    for (const bad of [{ public_competition_events: new Error('x') }, { public_competition_matches: new Error('x') }, { public_competition_matches: { not: 'a list' } }]) {
      const res = await setup(bad).get();
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(JSON.parse(text)).toMatchObject({ live: true, upNext: null });
      expect(text).not.toContain('secret detail');
    }
  });
  it('a failed read of the scores is 503, never cached', async () => {
    const res = await setup({ public_competition_live: new Error('x') }).get();
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
  it('a tournament with no public event asks for no matches', async () => {
    const { get, asked } = setup({ public_competition_live: [], public_competition_events: [] });
    expect(await (await get()).json()).toMatchObject({ live: false, matches: [], upNext: [] });
    expect(asked().some((u) => u.includes('public_competition_matches'))).toBe(false);
  });
  it('the same refusals: a slug, a query string, another method, too many requests, switched off', async () => {
    for (const [key, query, method, status] of [['sample-city-open', '', 'GET', 400], [TOURNAMENT, '?x=1', 'GET', 400], [TOURNAMENT, '', 'POST', 405]] as const) {
      const { get, fetch } = setup();
      const res = await get(key, query, method);
      expect(res.status).toBe(status);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(fetch).not.toHaveBeenCalled();
    }
    expect((await setup({}, 'tournament', { allow: () => false }).get()).status).toBe(429);
    const off = setup({}, 'tournament', { enabled: false });
    expect(await (await off.get()).json()).toEqual({ live: false });
    expect(off.fetch).not.toHaveBeenCalled();
  });
  it('masks protected players in both lists', async () => {
    const { get } = setup({ public_competition_live: [liveRow({ is_junior: true })], public_competition_events: [nextEvent({ is_junior: true })] });
    const text = await (await get()).text();
    expect(text).toContain('Protected player');
    expect(text).not.toMatch(/Demo (Arun|Bala)/);
  });
});

describe('/api/live-scores/now names the tournament', () => {
  it('reads only the names of the tournaments on court', async () => {
    const { get, asked } = setup({}, 'all');
    expect((await (await get()).json()).matches[0]).toMatchObject({ tournament: 'Sample City Open', event: "Men's singles" });
    expect(asked().find((u) => u.includes('/public_tournaments?'))).toContain(`select=id,name&id=in.(${TOURNAMENT})`);
  });
  it('without a readable name the match is still shown; nothing live reads no name', async () => {
    const body = await (await setup({ public_tournaments: new Error('x') }, 'all').get()).json();
    expect(body.matches).toHaveLength(1);
    expect(body.matches[0]).not.toHaveProperty('tournament');
    const idle = setup({ public_competition_live: [] }, 'all');
    await idle.get();
    expect(idle.fetch).toHaveBeenCalledTimes(1);
  });
  it('the event endpoint still makes one read', async () => {
    const { fetch, get } = setup({}, 'event');
    await get(EVENT);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('the route file', () => {
  const src = readFileSync('src/pages/api/live-scores/tournament/[id].ts', 'utf8');
  it('is the event route with the tournament scope: on demand, limited, publishable key only', () => {
    expect(src).toContain('export const prerender = false;');
    expect(src).toContain("'tournament',\n  );");
    expect(src).toContain('createInstanceLimiter({ max: 30, windowMs: 60_000');
    expect(src).toContain('liveScoresServerOn(');
    expect(src).not.toMatch(/process\.env|SECRET/);
  });
});
