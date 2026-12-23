// D-155: a replacement takes the place of an entry that dropped out of a PUBLISHED draw, while that place is unplayed. Fictional names.
import { describe, expect, it } from 'vitest';
import { replacementChoices } from '../../src/admin/screens/competition/Draw';
import { MemoryAdminStore, SEED } from '../../src/lib/admin/memory-store';
import { makeHandler, makeKeys, NOW, req, signToken } from './_helpers';

const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; data?: any; errors?: Record<string, string> };
const RULES = { gamesToWin: 2, pointsToWin: 21, winBy: 2, pointCap: 30, intervalAt: 11, changeEndsInDecidingGameAt: 11 };

async function setup() {
  const keys = await makeKeys();
  const store = new MemoryAdminStore({ now: () => NOW, randomSeed: () => 77 });
  const h = makeHandler(keys, {}, store);
  const token = await signToken(keys);
  const call = async (action: string, body: unknown = {}) => json(await h.handle(req(action, token, body), action));
  const ev = await call('competition.saveEvent', { id: null, tournamentId: SEED.t1, category: 'MD', ageGroup: null, format: 'knockout', ruleset: RULES, capacity: 5, status: 'open', reason: 'demo event' });
  const eventId = ev.data.id as string;
  const player = async (name: string) => (await call('competition.createPlayer', { tournamentId: SEED.t1, name: `Demo ${name}`, reason: 'demo player' })).data.id as string;
  const entry = async (name: string, status: 'confirmed' | 'waitlisted') =>
    (await call('competition.addEntry', { eventId, players: [await player(`${name} One`), await player(`${name} Two`)], seed: null, status, reason: 'demo entry' })).data.id as string;
  const confirmed = [await entry('Asha Kumar', 'confirmed'), await entry('Bala Murugan', 'confirmed'), await entry('Chitra Devi', 'confirmed'), await entry('Deepa Raj', 'confirmed')];
  const reserve = await entry('Ezhil Arasu', 'waitlisted');
  const event = async () => (await call('competition.event', { eventId })).data;
  return { call, eventId, confirmed, reserve, event };
}

describe('replace a player in a published draw (D-155)', () => {
  it('is refused on a draft draw, then puts the reserve into the place and its unplayed match', async () => {
    const s = await setup();
    const draw = await s.call('competition.generateDraw', { eventId: s.eventId, seed: 9, separateClubs: false, seeds: 0, reason: 'demo draw' });
    expect(draw.ok).toBe(true);
    const leaving = s.confirmed[0]!;
    const draft = await s.call('competition.replaceDrawEntry', { eventId: s.eventId, oldEntryId: leaving, newEntryId: s.reserve, reason: 'demo' });
    expect(draft.ok).toBe(false);
    expect(JSON.stringify(draft.errors)).toContain('not published');

    expect((await s.call('competition.publishDraw', { eventId: s.eventId, drawId: draw.data.drawId, reason: 'demo publish' })).ok).toBe(true);
    const before = await s.event();
    const match = before.matches.find((m: any) => m.sideA === leaving || m.sideB === leaving);
    expect(match).toBeDefined();
    const choices = replacementChoices(before);
    expect(choices.places.map((p) => p.entryId)).toContain(leaving);
    expect(choices.replacements).toEqual([s.reserve]);

    const r = await s.call('competition.replaceDrawEntry', { eventId: s.eventId, oldEntryId: leaving, newEntryId: s.reserve, reason: 'demo replacement' });
    expect(r.ok).toBe(true);
    expect(r.data).toMatchObject({ oldEntryId: leaving, newEntryId: s.reserve, oldWithdrawn: true, matchesChanged: 1 });

    const after = await s.event();
    expect(after.draw.slots.some((x: any) => x.entryId === leaving)).toBe(false);
    expect(after.draw.slots.some((x: any) => x.entryId === s.reserve)).toBe(true);
    expect(after.entries.find((e: any) => e.id === leaving).status).toBe('withdrawn');
    expect(after.entries.find((e: any) => e.id === s.reserve).status).toBe('confirmed');
    const m = after.matches.find((x: any) => x.id === match.id);
    expect([m.sideA, m.sideB]).toContain(s.reserve);
    expect(m.revision).toBe(match.revision + 1);
  });

  it('refuses an entry already in the draw and a place that has played', async () => {
    const s = await setup();
    const draw = await s.call('competition.generateDraw', { eventId: s.eventId, seed: 9, separateClubs: false, seeds: 0, reason: 'demo draw' });
    await s.call('competition.publishDraw', { eventId: s.eventId, drawId: draw.data.drawId, reason: 'demo publish' });
    const [a, b] = s.confirmed as [string, string];
    expect((await s.call('competition.replaceDrawEntry', { eventId: s.eventId, oldEntryId: a, newEntryId: b, reason: 'demo' })).ok).toBe(false);

    // a result on the leaving entry's match: too late, a walkover is the way
    const detail = await s.event();
    const m = detail.matches.find((x: any) => x.sideA === a || x.sideB === a);
    const rec = await s.call('competition.recordResult', { matchId: m.id, status: 'completed', games: [{ a: 21, b: 10 }, { a: 21, b: 12 }], walkoverWinner: null, retiringSide: null, expectedRevision: m.revision, reason: 'demo result' });
    expect(rec.ok).toBe(true);
    expect(replacementChoices(await s.event()).places.map((p) => p.entryId)).not.toContain(a);
    const late = await s.call('competition.replaceDrawEntry', { eventId: s.eventId, oldEntryId: a, newEntryId: s.reserve, reason: 'demo' });
    expect(late.ok).toBe(false);
    expect(JSON.stringify(late.errors)).toContain('walkover');
  });
});
