// The made-up "Demo Tamil Nadu State Open": what the engines made is a tournament that could have been played, nobody protected is
// named on the public pages, and the admin preview can open and use it.
import { describe, expect, it } from 'vitest';
import { addStateOpenDemo } from '../../src/lib/admin/preview-demo';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import { buildStateOpenDemo, STATE_OPEN, stateOpenPublicData } from '../../src/lib/competition/demo';
import { PROTECTED_CLUB, PROTECTED_DISTRICT } from '../../src/lib/competition/demo/data';
import { withStateOpenDemo } from '../../src/lib/competition/demo/merge';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { competitionSeedProvider } from '../../src/lib/competition/public/seed';
import { validateMatch } from '../../src/lib/competition/scoring';

const DAY = '2026-12-24';
const demo = buildStateOpenDemo(DAY);
const event = new Map(demo.events.map((e) => [e.id, e]));
const players = new Map(demo.events.flatMap((e) => e.entries).map((e) => [e.id, e.players]));
const OWNER = { userId: 'preview-owner', role: 'owner' as const };

describe('the tournament itself', () => {
  it('is the same every time, and shows every situation', () => {
    expect(buildStateOpenDemo(DAY)).toEqual(demo);
    const statuses = new Set(demo.matches.map((m) => m.status));
    for (const s of ['scheduled', 'live', 'completed', 'walkover', 'retired'] as const) expect(statuses, s).toContain(s);
    expect(demo.events.map((e) => e.category).sort()).toEqual(['BS', 'MD', 'MS', 'WS', 'XD']);
    expect(demo.matches.filter((m) => m.status === 'live')).toHaveLength(2);
    expect(demo.events.some((e) => e.draw.slots.some((s) => s.entryId === null))).toBe(true);
  });
  it('every winner stands in the next match on the right side', () => {
    for (const m of demo.matches) {
      for (const f of m.feeders) {
        const from = demo.matches.find((x) => x.eventId === m.eventId && x.number === f.number)!;
        const won = from.winner === null ? null : from.winner === 'A' ? from.a : from.b;
        expect(f.side === 'A' ? m.a : m.b, `${m.eventId} ${m.number}`).toBe(won);
      }
    }
  });
  it('every completed score is legal under the rules of its event', () => {
    for (const m of demo.matches.filter((x) => x.status === 'completed')) {
      const v = validateMatch(m.games, event.get(m.eventId)!.ruleset);
      expect([v.valid, v.winner], JSON.stringify(m.games)).toEqual([true, m.winner]);
    }
  });
  it('no player and no court is used twice at one time, and everybody rests at least 20 minutes', () => {
    const last = new Map<string, number>();
    const court = new Map<string, number>();
    for (const m of [...demo.matches].sort((x, y) => x.startsAt.localeCompare(y.startsAt))) {
      const [start, end] = [Date.parse(m.startsAt), Date.parse(m.endsAt)];
      expect(start, `${m.court} ${m.startsAt}`).toBeGreaterThanOrEqual(court.get(m.court) ?? 0);
      court.set(m.court, end);
      for (const p of [m.a, m.b].flatMap((id) => (id ? players.get(id)! : []))) {
        expect(start - (last.get(p) ?? 0), `${p} ${m.startsAt}`).toBeGreaterThanOrEqual(20 * 60_000);
        last.set(p, end);
      }
    }
  });
});

describe('on the public pages', () => {
  const hidden = demo.people.filter((p) => p.ageStatus !== 'adult_confirmed' || p.visibility !== 'public').map((p) => p.name);
  it('no protected name, club, district or video leaves the adapter, player pages on or off', () => {
    for (const playerPages of [true, false]) {
      const raw = stateOpenPublicData(demo, { playerPages });
      const text = JSON.stringify(raw);
      expect(hidden.length).toBeGreaterThan(5);
      for (const word of [...hidden, PROTECTED_CLUB, PROTECTED_DISTRICT]) expect(text, word).not.toContain(word);
      expect(raw.publicPlayers!.length > 0).toBe(playerPages);
      expect(raw.matchVideos!.length).toBeLessThan(demo.videos.length);
    }
  });
  it('joins the seed as one more tournament with every event, and drops nothing', async () => {
    const seed = await competitionSeedProvider.load();
    const before = buildCompetitionSite(seed, { source: 'seed' });
    const site = buildCompetitionSite(withStateOpenDemo(seed), { source: 'seed' });
    expect(site.tournaments).toHaveLength(before.tournaments.length + 1);
    expect(site.dropped).toEqual(before.dropped);
    expect(site.tournaments.find((t) => t.slug === STATE_OPEN.slug)!.events).toHaveLength(5);
  });
});

describe('in the admin preview', () => {
  it('opens every event, and a second call adds nothing', async () => {
    const s = new MemoryAdminStore();
    addStateOpenDemo(s.state, DAY);
    const size = JSON.stringify(s.state).length;
    addStateOpenDemo(s.state, DAY);
    expect(JSON.stringify(s.state)).toHaveLength(size);
    for (const e of demo.events) {
      const r = await s.competitionEvent({ eventId: e.id }, OWNER);
      if (!r.ok) throw new Error(JSON.stringify(r));
      expect(r.data.matches).toHaveLength(demo.matches.filter((m) => m.eventId === e.id).length);
      // the stored matches follow the draw: "Update matches" finds nothing to do and nothing wrong
      const sync = await s.competitionSyncMatches(OWNER, { eventId: e.id, reason: 'test' });
      expect(sync, e.key).toMatchObject({ ok: true, data: { created: 0, updated: 0, problems: [] } });
    }
  });
});
