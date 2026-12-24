// The Live courts page of one tournament and the live score inside the draw (D-159): what is drawn, what is ignored, and when "Live"
// goes away again. A small fake document stands in for the DOM (none is installed in the test runner). Fictional data only.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMessage, bracketScore, createFreshness, drawBracket, matchesOf, mergeAnswer, startLiveScores } from '../../src/components/competition/live/client';
import { courtsSummary, courtViews, nextOf, startLiveCourts } from '../../src/components/competition/live/courts';
import { parseLiveRow, toLiveMatchJson, type LiveViewRow } from '../../src/lib/live-scores/public';
import { liveRow } from './fixtures';

const TOURNAMENT = '0c000000-0000-4000-8000-0000000000a1';
const OTHER = '0c000000-0000-4000-8000-0000000000a2';
const id = (n: number): string => `aa000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const live = (over: Parameters<typeof liveRow>[0] = {}) => toLiveMatchJson(parseLiveRow(liveRow(over)) as LiveViewRow);
const clientMatch = (over: Parameters<typeof liveRow>[0] = {}) => matchesOf({ matches: [live(over)] })[0]!;
const next = (n: number, over: object = {}) => ({ id: id(n), court: 'Court 2', when: '11:00 am IST', today: true, title: "Men's singles · Final", sideA: `Demo A${n}`, sideB: `Demo B${n}`, ...over });

/** Just enough of an element: a tree, classes, data attributes and the four selectors the scripts use. */
class Node {
  own = '';
  className = '';
  hidden = false;
  dataset: Record<string, string> = {};
  attrs: Record<string, string> = {};
  children: Node[] = [];
  parent: Node | null = null;
  constructor(readonly tag = 'div', init: { cls?: string; data?: Record<string, string>; text?: string; children?: Node[] } = {}) {
    this.className = init.cls ?? '';
    this.dataset = init.data ?? {};
    this.own = init.text ?? '';
    for (const c of init.children ?? []) this.appendChild(c);
  }
  get textContent(): string {
    return this.own + this.children.map((c) => c.textContent).join('');
  }
  set textContent(v: string) {
    this.own = v;
    this.children = [];
  }
  get lastElementChild(): Node | null {
    return this.children.at(-1) ?? null;
  }
  setAttribute(n: string, v: string) {
    this.attrs[n] = v;
    if (n.startsWith('data-')) this.dataset[n.slice(5).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = v;
  }
  appendChild(c: Node) {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  replaceChildren(...n: Node[]) {
    this.children = [];
    for (const c of n) this.appendChild(c);
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
  }
  private is(sel: string): boolean {
    if (sel.startsWith('.')) return this.className.split(' ').includes(sel.slice(1));
    const key = sel.slice(6, -1).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()); // [data-x-y]
    return key in this.dataset;
  }
  querySelectorAll(sel: string): Node[] {
    return this.children.flatMap((c) => [...(c.is(sel) ? [c] : []), ...c.querySelectorAll(sel)]);
  }
  querySelector(sel: string): Node | null {
    return this.querySelectorAll(sel)[0] ?? null;
  }
}
const docOf = (...children: Node[]) =>
  Object.assign(new Node('body', { children }), { visibilityState: 'visible', addEventListener: () => undefined, createElement: (t: string) => new Node(t) }) as unknown as Document;

/** One match of the draw as BracketView.astro prints it (only the parts the script reads). */
const box = (n: number, top: string, bottom: string, data: Record<string, string> = {}) =>
  new Node('li', {
    data: { matchDbId: id(n), ...data },
    children: [new Node('div', { cls: 'ps-bracket-match', children: [new Node('span', { cls: 'ps-bracket-name', text: top }), new Node('span', { cls: 'ps-bracket-name', text: bottom }), new Node('p', { cls: 'ps-bracket-note', text: 'Scheduled' })] })],
  });
const lineOf = (b: Node) => b.querySelector('[data-bracket-live]')?.textContent ?? null;

describe('courts', () => {
  it('one card per court in natural order: a match with points first, then paused; at most three next', () => {
    const matches = matchesOf({
      matches: [live({ match_id: id(1), status: 'paused' }), live({ match_id: id(2) }), live({ match_id: id(3), court_label: '10' }), live({ match_id: id(4), court_label: null })],
    });
    const views = courtViews(matches, [next(11, { court: 'Court 1' }), next(12), next(13), next(14), next(15)]);
    expect(views.map((v) => v.court)).toEqual(['Court 1', 'Court 2', 'Court 10', 'Court to be confirmed']);
    expect(views[1]!.matches.map((m) => m.id)).toEqual([id(2), id(1)]);
    expect(views[1]!.next.map((n) => n.id)).toEqual([id(12), id(13), id(14)]);
    expect(views[0]!.matches).toEqual([]);
  });
  it('keeps only complete next matches', () => {
    expect(nextOf(null)).toEqual([]);
    expect(nextOf([next(1), null, 'x', { ...next(2), sideA: 4 }, { ...next(3), today: undefined }]).map((n) => n.id)).toEqual([id(1)]);
  });
  it('the calm line when nothing is on court', () => {
    expect(courtsSummary([], [next(1)])).toBe('No match is being scored right now. The next matches are listed below.');
    expect(courtsSummary([], [])).toBe('No match is being scored right now, and no more matches are planned.');
    expect(courtsSummary([clientMatch()], [])).toBe('Live now: 1 match.');
  });
});

describe('"Live" ends by itself when no point arrives', () => {
  it('counts from the server\'s own age of the last point, not from the phone\'s clock', () => {
    let now = 5_000_000; // a clock that knows nothing of 2026
    const fresh = createFreshness(() => now);
    const m = clientMatch({ last_update: '2026-11-07T05:12:00Z' });
    const checked = '2026-11-07T05:15:00Z'; // three minutes after the last point; the window is five
    expect(fresh.apply([m], checked)[0]!.isLive).toBe(true);
    now += 119_000;
    expect(fresh.apply([m], checked)[0]!.isLive).toBe(true);
    now += 2_000;
    expect(fresh.apply([m], checked)[0]).toMatchObject({ isLive: false, statusText: 'Score may be out of date' });
    // the next point starts a new window
    const point = clientMatch({ last_update: '2026-11-07T05:17:05Z' });
    expect(fresh.apply([point])[0]!.isLive).toBe(true);
    now += 301_000;
    expect(fresh.apply([point])[0]!.isLive).toBe(false);
  });
});

describe('messages and cached answers', () => {
  it('a message of another tournament changes nothing (the same answer object: nothing is redrawn)', () => {
    const kept = { matches: [live()] };
    const accept = (row: { tournament_id: string }) => row.tournament_id === TOURNAMENT;
    expect(applyMessage(kept, 'score', liveRow({ match_id: id(9), tournament_id: OTHER }), accept)).toBe(kept);
    expect(applyMessage(kept, 'gone', { match_id: id(9) }, accept)).toBe(kept);
    expect(applyMessage(kept, 'score', liveRow({ match_id: id(9) }), accept).matches).toHaveLength(2);
  });
  it('a match that just ended does not come back from a cached answer', () => {
    expect(mergeAnswer({ matches: [] }, { matches: [live()] }, new Set(), new Set([id(1)])).matches).toEqual([]);
  });
  it('a failed read of the next matches keeps the ones shown', () => {
    expect(mergeAnswer({ matches: [], upNext: [next(1)] }, { matches: [], upNext: null }, new Set()).upNext).toHaveLength(1);
    expect(mergeAnswer({ matches: [], upNext: [next(1)] }, { matches: [], upNext: [] }, new Set()).upNext).toEqual([]);
  });
  it('a newer score from Realtime keeps the tournament name of the endpoint', () => {
    const newer = live({ last_update: '2026-11-07T05:20:00Z', points_a: 9 });
    const merged = mergeAnswer({ matches: [newer] }, { matches: [{ ...live(), tournament: 'Sample City Open' }] }, new Set());
    expect(merged.matches[0]).toMatchObject({ tournament: 'Sample City Open', current: { a: 9, b: 5 } });
  });
});

describe('the live score inside the draw', () => {
  it('writes the word Live and the score into the box of that match only, and takes it out again', () => {
    const [one, two] = [box(1, 'Demo Arun', 'Demo Bala'), box(2, 'Demo Chitra', 'Demo Devi')];
    const doc = docOf(one, two);
    expect(drawBracket(doc, [clientMatch()])).toBe(1);
    expect(lineOf(one)).toBe('Live 21-19, 7-5');
    expect(one.dataset.liveNow).toBe('true');
    expect(lineOf(two)).toBeNull();
    // the next point changes the same line
    drawBracket(doc, [clientMatch({ points_a: 8 })]);
    expect(lineOf(one)).toBe('Live 21-19, 8-5');
    expect(one.querySelectorAll('[data-bracket-live]')).toHaveLength(1);
    for (const ended of [[], [clientMatch({ status: 'paused' })], [clientMatch({ is_live: false })], [clientMatch({ finished_games: [{ a: 21, b: 19 }, { a: 21, b: 5 }], points_a: 0, points_b: 0 })]]) {
      drawBracket(doc, [clientMatch()]);
      drawBracket(doc, ended);
      expect(lineOf(one)).toBeNull();
      expect(one.dataset).not.toHaveProperty('liveNow');
    }
  });
  it('the top line of the box comes first, whichever way round the score sheet lists the sides', () => {
    const turned = box(1, 'Demo Bala', 'Demo Arun');
    drawBracket(docOf(turned), [clientMatch()]);
    expect(lineOf(turned)).toBe('Live 19-21, 5-7');
    // a pair prints a no-break space before the slash
    const pair = box(1, 'Demo Dev\u00a0/ Demo Eli', 'Demo Arun\u00a0/ Demo Bala');
    drawBracket(docOf(pair), [clientMatch({ category: 'MD', side_a_player2_name: 'Demo Bala', side_b_player1_name: 'Demo Dev', side_b_player2_name: 'Demo Eli' })]);
    expect(lineOf(pair)).toBe('Live 19-21, 5-7');
  });
  it('two protected sides read the same: no score against a side unless the page says which way round', () => {
    const m = clientMatch({ is_junior: true });
    const plain = box(1, 'Protected player', 'Protected player');
    drawBracket(docOf(plain), [m]);
    expect(lineOf(plain)).toBe('Live Game 2');
    const told = box(1, 'Protected player', 'Protected player', { dbSwapped: 'true' });
    drawBracket(docOf(told), [m]);
    expect(lineOf(told)).toBe('Live 19-21, 5-7');
    expect(bracketScore(m, false)).toBe('21-19, 7-5');
  });
});

describe('the wired pages', () => {
  const sockets: { url: string; sent: string[]; socket: FakeSocket }[] = [];
  let answers: unknown[] = [];
  let asked: string[] = [];
  class FakeSocket {
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose = null;
    onerror = null;
    sent: string[] = [];
    constructor(url: string) {
      sockets.push({ url, sent: this.sent, socket: this });
    }
    send(s: string) {
      this.sent.push(s);
    }
    close() {}
  }
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(0);
  };
  const broadcast = (event: string, payload: unknown) => sockets[0]!.socket.onmessage!({ data: JSON.stringify({ topic: 'realtime:live:all', event: 'broadcast', payload: { event, payload } }) });
  const join = () => {
    sockets[0]!.socket.onopen!();
    sockets[0]!.socket.onmessage!({ data: JSON.stringify({ topic: 'realtime:live:all', event: 'phx_reply', payload: { status: 'ok' } }) });
  };
  beforeEach(() => {
    vi.useFakeTimers();
    sockets.length = 0;
    asked = [];
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      const a = answers.length > 1 ? answers.shift() : answers[0];
      return Promise.resolve({ ok: true, json: () => Promise.resolve(a) });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const region = (kind: 'liveCourts' | 'liveScores', endpoint: string, data: Record<string, string> = {}) => {
    const parts = { summary: new Node('p', { data: { liveSummary: '' } }), checked: new Node('p', { data: { liveChecked: '' } }), list: new Node('ul', { data: { liveList: '' }, children: [new Node('li', { text: 'printed' })] }) };
    const root = new Node('div', { data: { [kind]: '', endpoint, rtUrl: 'https://example-project.supabase.co', rtKey: ['sb', 'publishable', 'FAKE', 'TEST', 'KEY'].join('_'), ...data }, children: Object.values(parts) });
    return { root, ...parts };
  };
  const answer = (matches: unknown[], upNext?: unknown) => ({ live: matches.length > 0, checkedAt: '2026-11-07T05:12:10Z', checkedAtText: '10:42 am IST', matches, upNext });
  const courtsPage = (printed: unknown[] = []) => region('liveCourts', `/api/live-scores/tournament/${TOURNAMENT}`, { rtLazy: 'true', next: JSON.stringify(printed) });

  it('Live courts: the match on court with server and score, then "Up next"; other tournaments are ignored; the end clears the court', async () => {
    answers = [answer([live()], [next(11), next(12, { court: 'Court 3' })])];
    const p = courtsPage();
    startLiveCourts(docOf(p.root));
    await settle();
    expect(asked[0]).toBe(`/api/live-scores/tournament/${TOURNAMENT}`);
    expect(p.summary.textContent).toBe('Live now: 1 match.');
    const [two, three] = p.list.querySelectorAll('[data-court]');
    expect(two!.textContent).toContain('Court 2');
    expect(two!.textContent).toContain("Men's singles · Final");
    expect(two!.textContent).toContain('Demo Arun (serving)');
    expect(two!.textContent).toContain('Up next');
    expect(two!.textContent).toContain('Demo A11 versus Demo B11');
    expect(three!.textContent).toContain('No match now');
    join();
    broadcast('score', liveRow({ points_a: 8, last_update: '2026-11-07T05:12:30Z' }));
    broadcast('score', liveRow({ match_id: id(9), tournament_id: OTHER, side_a_player1_name: 'Demo Elsewhere', last_update: '2026-11-07T05:12:31Z' }));
    expect(p.list.textContent).toContain('Last point at 10:42 am IST.');
    expect(p.list.querySelectorAll('[data-live-match]')).toHaveLength(1);
    expect(p.list.textContent).not.toContain('Demo Elsewhere');
    // match 11 is called onto Court 2 and then ends: it never returns to "Up next", although the cached answer still lists it
    broadcast('score', liveRow({ match_id: id(11), last_update: null }));
    expect(p.list.textContent).not.toContain('Demo A11');
    broadcast('gone', { match_id: id(1) });
    broadcast('gone', { match_id: id(11) });
    expect(p.summary.textContent).toBe('No match is being scored right now. The next matches are listed below.');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(p.list.textContent).not.toContain('Demo A11');
  });
  it('Live courts: a playing day connects and looks every minute; a finished tournament does neither', async () => {
    answers = [answer([], [next(11)])];
    startLiveCourts(docOf(courtsPage().root));
    await settle();
    expect(sockets).toHaveLength(1);
    join();
    await settle();
    const before = asked.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked.length).toBe(before + 1);

    vi.clearAllTimers(); // the first page is closed
    sockets.length = 0;
    asked = [];
    answers = [answer([], [])];
    const p = courtsPage();
    startLiveCourts(docOf(p.root));
    await settle();
    expect(sockets).toHaveLength(0);
    expect(p.summary.textContent).toBe('No match is being scored right now, and no more matches are planned.');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toHaveLength(1);
  });
  it('Live courts: switched off, the printed page stays; a failed read of the next matches keeps the printed ones', async () => {
    answers = [{ live: false }];
    const off = courtsPage([next(11)]);
    startLiveCourts(docOf(off.root));
    await settle();
    expect(off.list.textContent).toBe('printed');
    answers = [answer([], null)];
    const p = courtsPage([next(11)]);
    startLiveCourts(docOf(p.root));
    await settle();
    expect(p.list.textContent).toContain('Demo A11 versus Demo B11');
  });
  it('refuses any other endpoint', async () => {
    for (const e of ['', '/api/live-scores/now', `https://evil.example.test/api/live-scores/tournament/${TOURNAMENT}`, '/api/live-scores/tournament/x']) startLiveCourts(docOf(region('liveCourts', e).root));
    await settle();
    expect(asked).toEqual([]);
  });

  it('/scores/ says the event and the tournament, also for a tournament first heard of through Realtime', async () => {
    answers = [answer([{ ...live(), tournament: 'Sample City Open' }]), answer([{ ...live(), tournament: 'Sample City Open' }]), answer([{ ...live(), tournament: 'Sample City Open' }, { ...live({ match_id: id(9), tournament_id: OTHER }), tournament: 'Demo Cup' }])];
    const p = region('liveScores', '/api/live-scores/now');
    startLiveScores(docOf(p.root));
    await settle();
    expect(p.list.textContent).toContain("Men's singles · Sample City Open");
    join();
    await settle();
    broadcast('score', liveRow({ match_id: id(9), tournament_id: OTHER, last_update: '2026-11-07T05:12:30Z' }));
    await settle();
    expect(p.list.textContent).toContain("Men's singles · Demo Cup");
  });
  it('an event page: the score shows in the draw too, and leaves it when the points stop', async () => {
    answers = [answer([live()])];
    const b = box(1, 'Demo Arun', 'Demo Bala');
    const p = region('liveScores', '/api/live-scores/ab000000-0000-4000-8000-000000000001', { rtUrl: '' });
    startLiveScores(docOf(b, p.root));
    await settle();
    expect(lineOf(b)).toBe('Live 21-19, 7-5');
    expect(p.list.textContent).not.toContain('Sample City Open');
    await vi.advanceTimersByTimeAsync(330_000);
    expect(lineOf(b)).toBeNull();
    expect(p.list.textContent).toContain('Score may be out of date');
  });
});

describe('sources', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  it('the page is built only while live scores are on, carries the tab bar and the notices, and says no names itself', () => {
    const src = read('src/pages/competitions/[tournament]/live.astro');
    expect(src).toContain('if (!liveScoresInBuild()) return [];');
    expect(src).toContain('<TournamentTabs tournament={t} current="live" />');
    expect(src).toContain("noindex={source === 'seed'}");
    expect(src).toContain('canonicalPath={competitionLivePath(t.slug)}');
    expect(src).toContain('updated={updatedText(generatedAt)}');
    expect(src).not.toMatch(/<script|set:html/);
  });
  it('the component: polite summary, no endpoint for a tournament without a database id, text only', () => {
    const src = read('src/components/competition/live/LiveCourts.astro');
    expect(src).toContain('liveScoresInBuild() && isUuid(tournamentId)');
    expect(src).toContain('aria-live="polite" data-live-summary');
    expect(src).not.toMatch(/set:html|is:inline/);
    expect(read('src/components/competition/live/courts.ts')).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|localStorage|document\.cookie/);
  });
  it('the script stays small (the page budget is 81,920 bytes gzip)', async () => {
    const out = await build({
      stdin: { contents: "import { startLiveCourts } from './courts'; startLiveCourts();", resolveDir: 'src/components/competition/live', loader: 'ts' },
      bundle: true, minify: true, format: 'esm', write: false, target: 'es2022', logLevel: 'silent',
    });
    expect(gzipSync(out.outputFiles[0]!.contents).length).toBeLessThan(10_240);
  });
});

describe('the draw and the live script name a match the same way', () => {
  it('BracketView prints the attribute drawBracket looks for', () => {
    const read = (p: string) => readFileSync(new URL(`../../src/components/competition/${p}`, import.meta.url), 'utf8');
    expect(read('live/client.ts')).toContain("'[data-match-db-id]'");
    expect(read('BracketView.astro')).toMatch(/class="ps-bracket-slot"[^>]*data-match-db-id=\{/);
  });
});
