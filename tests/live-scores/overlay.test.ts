// The OBS overlay (D-131): the address options, which match a court shows, and the scorebug drawn as text. Fictional data only.
import { describe, expect, it } from 'vitest';
import { bug, chipText, parseOverlayHash, pickMatch } from '../../src/components/competition/live/overlay';
import type { ClientMatch, DocLike, El } from '../../src/components/competition/live/client';
import { overlayUrl, liveScoresPagePaths } from '../../src/lib/live-scores/in-build';

const ID = '0c000000-0000-4000-8000-0000000000c1';

class FakeEl implements El {
  textContent: string | null = '';
  className = '';
  hidden = false;
  attrs: Record<string, string> = {};
  children: FakeEl[] = [];
  constructor(public tag: string) {}
  setAttribute(n: string, v: string) {
    this.attrs[n] = v;
  }
  appendChild<T>(c: T): T {
    this.children.push(c as unknown as FakeEl);
    return c;
  }
  replaceChildren(...n: unknown[]) {
    this.children = n as FakeEl[];
  }
  text(): string {
    return (this.textContent ?? '') + this.children.map((c) => c.text()).join(' ');
  }
  find(cls: string): FakeEl[] {
    return [...(this.className.split(' ').includes(cls) ? [this] : []), ...this.children.flatMap((c) => c.find(cls))];
  }
}
const doc: DocLike = { createElement: (t) => new FakeEl(t) };

const match = (over: Partial<ClientMatch> = {}): ClientMatch => ({
  id: '0c000000-0000-4000-8000-0000000000d1',
  courtId: ID,
  label: 'Final · Court 1',
  isLive: true,
  statusText: 'Live',
  sideA: 'Demo Arun',
  sideB: 'Protected player',
  games: [{ a: 21, b: 18 }],
  current: { a: 7, b: 5 },
  gameNumber: 2,
  gamesWon: { a: 1, b: 0 },
  server: 'A',
  lastUpdateText: '',
  over: false,
  tournamentId: '',
  tournament: '',
  event: '',
  court: 'Court 1',
  round: 'Final',
  lastUpdate: '',
  windowSeconds: 300,
  ...over,
});

describe('parseOverlayHash', () => {
  it('reads a court or a match id and the options', () => {
    expect(parseOverlayHash(`#court=${ID}`)).toEqual({ kind: 'court', id: ID, pos: 'bl', scale: 1, backdrop: false });
    expect(parseOverlayHash(`#match=${ID.toUpperCase()}&pos=tr&scale=1.5&bg=1`)).toEqual({ kind: 'match', id: ID, pos: 'tr', scale: 1.5, backdrop: true });
  });
  it('refuses a missing or bad id and clamps odd options', () => {
    expect(parseOverlayHash('')).toBeNull();
    expect(parseOverlayHash('#court=12')).toBeNull();
    expect(parseOverlayHash(`#court=${ID}&pos=zz&scale=99`)).toMatchObject({ pos: 'bl', scale: 3 });
    expect(parseOverlayHash(`#court=${ID}&scale=abc`)).toMatchObject({ scale: 1 });
  });
});

describe('pickMatch (court overlay)', () => {
  it('prefers a match with points arriving, then live, then paused; the newest point breaks ties', () => {
    const paused = match({ id: 'p', isLive: false, statusText: 'Paused' });
    const stale = match({ id: 's', isLive: false, statusText: 'Score may be out of date' });
    const live = match({ id: 'l' });
    expect(pickMatch([paused, stale, live], () => 0)?.id).toBe('l');
    expect(pickMatch([paused, stale], () => 0)?.id).toBe('s');
    const newer = match({ id: 'n' });
    expect(pickMatch([live, newer], (id) => (id === 'n' ? 2 : 1))?.id).toBe('n');
    expect(pickMatch([], () => 0)).toBeNull();
  });
});

describe('the scorebug', () => {
  it('shows names, earlier games, the current game and the server, with a LIVE chip', () => {
    const b = bug(doc, match(), false) as unknown as FakeEl;
    expect(b.text()).toContain('Demo Arun');
    expect(b.text()).toContain('Protected player');
    expect(b.find('ob-current').map((e) => e.textContent)).toEqual(['7', '5']);
    expect(b.find('ob-game').map((e) => e.textContent)).toEqual(['21', '18']);
    expect(b.find('ob-game-won').map((e) => e.textContent)).toEqual(['21']);
    expect(b.find('ob-serve-on')).toHaveLength(1);
    expect(b.find('ob-chip')[0]?.textContent).toBe('Live');
  });
  it('after the match: Final, no current game, no server', () => {
    const b = bug(doc, match({ games: [{ a: 21, b: 18 }, { a: 21, b: 15 }], over: true, server: null }), false) as unknown as FakeEl;
    expect(b.find('ob-chip')[0]?.textContent).toBe('Final');
    expect(b.find('ob-current')).toHaveLength(0);
    expect(b.find('ob-serve-on')).toHaveLength(0);
    expect(chipText(match(), true)).toBe('Final');
    expect(chipText(match({ isLive: false, statusText: 'Paused' }), false)).toBe('Paused');
  });
});

describe('addresses and the switch', () => {
  it('builds the OBS link with the id after # (never sent to the server)', () => {
    expect(overlayUrl('https://powersmash.in/', 'court', ID.toUpperCase())).toBe(`https://powersmash.in/overlay/#court=${ID}`);
  });
  it('the overlay and /scores/ pages are built only while liveScores is on', () => {
    expect(liveScoresPagePaths({ liveScores: false })).toEqual([]);
    expect(liveScoresPagePaths({ liveScores: true })).toEqual([{ params: { page: undefined } }]);
  });
});
