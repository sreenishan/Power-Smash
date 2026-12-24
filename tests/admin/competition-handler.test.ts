// The competition actions through the request handler (POST /api/admin/competition.<name>): strict validation, owner only at aal2,
// refusals as plain words in `errors`, STALE as 409; plus the policy table and the browser client's addresses. Fictional data only.
import { describe, expect, it } from 'vitest';
import { ADMIN_ACTIONS, isActionAllowed, type AdminActionName } from '../../src/lib/admin/policy';
import { createHttpAdminStore } from '../../src/lib/admin/http-store';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import { COMPETITION_STORE_METHODS } from '../../src/lib/admin/competition/types';
import { MemoryAdminStore, SEED } from '../../src/lib/admin/memory-store';
import { EDITOR_ID, makeHandler, makeKeys, NOW, req, signToken } from './_helpers';

const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; data?: any; errors?: Record<string, string> };
// the 24 actions of the competition store (22 of wave 3, plus the organizer player search and new player of 0024); the six live scoring actions (D-113, competition.live*) have their own tests (tests/live-scores)
const LIVE_ACTIONS = ['competition.liveMatches', 'competition.liveMatch', 'competition.liveSettings', 'competition.liveScore', 'competition.liveStatus', 'competition.saveLiveSettings'];
const COMPETITION_ACTIONS = (Object.keys(ADMIN_ACTIONS) as AdminActionName[]).filter((a) => a.startsWith('competition.') && !LIVE_ACTIONS.includes(a));

async function setup() {
  const keys = await makeKeys();
  const store = new MemoryAdminStore({ now: () => NOW, randomSeed: () => 77 });
  const h = makeHandler(keys, {}, store);
  const token = await signToken(keys);
  return { ...h, keys, token, call: async (action: string, body: unknown = {}, t: string | null = token) => h.handle(req(action, t, body), action) };
}

describe('competition actions: policy', () => {
  it('there are 32 (D-143 swapDrawPlaces, D-150 makeKnockout, D-155 replaceDrawEntry; 0037 setMatchVideo, setEntryPayment, setPlayerPagesPublic, getConflicts), each owner only at aal2; writes are audited; reads are reads', () => {
    expect(COMPETITION_ACTIONS).toHaveLength(32);
    for (const a of COMPETITION_ACTIONS) {
      expect(ADMIN_ACTIONS[a]).toMatchObject({ roles: ['owner'], requiresAal2: true });
      expect(isActionAllowed('editor', a, { editorsEnabled: true })).toBe(false);
    }
    const reads = COMPETITION_ACTIONS.filter((a) => ADMIN_ACTIONS[a].kind === 'read').sort();
    expect(reads).toEqual(['competition.courts', 'competition.event', 'competition.getConflicts', 'competition.ranking', 'competition.rankings', 'competition.searchPlayers', 'competition.settings', 'competition.tournaments']);
  });
  it('every action maps to one store method and the browser client posts to the same address', async () => {
    expect(COMPETITION_STORE_METHODS).toHaveLength(COMPETITION_ACTIONS.length);
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ ok: true, data: {} }), { status: 200 });
    }) as unknown as typeof fetch;
    const client = createHttpAdminStore({ getToken: () => 't', fetch: f }) as unknown as Record<string, (a: unknown, b?: unknown) => Promise<unknown>>;
    for (const m of COMPETITION_STORE_METHODS) await client[m]!({ userId: 'spoofed', role: 'owner' }, {});
    const expected = COMPETITION_STORE_METHODS.map((m) => `/api/admin/competition.${m.slice('competition'.length, 'competition'.length + 1).toLowerCase()}${m.slice('competition'.length + 1)}`);
    expect(calls).toEqual(expected);
    expect(expected.every((u) => COMPETITION_ACTIONS.includes(u.slice('/api/admin/'.length) as AdminActionName))).toBe(true);
  });
  it('the browser client keeps STALE as its own code', async () => {
    const f = (async () => new Response(JSON.stringify({ ok: false, code: 'STALE', errors: { form: 'The match changed.' } }), { status: 409 })) as unknown as typeof fetch;
    const r = await createHttpAdminStore({ getToken: () => 't', fetch: f }).competitionConfirmResult({ userId: 'x', role: 'owner' }, { matchId: 'm', expectedRevision: 1, reason: 'abc' });
    expect(r).toEqual({ ok: false, code: 'STALE', errors: { form: 'The match changed.' } });
  });
});

describe('competition actions: request validation', () => {
  it('unknown fields, wrong types and missing reasons are 400 and never reach the store', async () => {
    const s = await setup();
    const before = s.store.state.audit.length;
    const bad: [string, unknown][] = [
      ['competition.event', { eventId: 'not-a-uuid' }],
      ['competition.event', { eventId: COMP_SEED.eventMs, phone: '910000000000' }],
      ['competition.addEntry', { eventId: COMP_SEED.eventMs, players: [COMP_SEED.anand, COMP_SEED.bala, COMP_SEED.eswar], seed: null, status: 'pending', reason: 'demo' }],
      ['competition.addEntry', { eventId: COMP_SEED.eventMs, players: [COMP_SEED.anand], seed: null, status: 'withdrawn', reason: 'demo' }],
      ['competition.setEntry', { entryId: COMP_SEED.eventMs, status: 'confirmed', seed: 0, reason: 'demo' }],
      ['competition.generateDraw', { eventId: COMP_SEED.eventMs, separateClubs: false, seeds: 2 }],
      ['competition.generateDraw', { eventId: COMP_SEED.eventMs, seed: -1, separateClubs: false, seeds: 2, reason: 'demo' }],
      ['competition.recordResult', { matchId: COMP_SEED.eventMs, expectedRevision: 1, status: 'won', games: [], walkoverWinner: null, retiringSide: null, reason: 'demo' }],
      ['competition.recordResult', { matchId: COMP_SEED.eventMs, expectedRevision: 1, status: 'completed', games: [{ a: 21, b: 1 }, { a: 21, b: 1 }, { a: 21, b: 1 }, { a: 21, b: 1 }, { a: 21, b: 1 }, { a: 21, b: 1 }], walkoverWinner: null, retiringSide: null, reason: 'demo' }],
      ['competition.recordResult', { matchId: COMP_SEED.eventMs, expectedRevision: 0, status: 'completed', games: [], walkoverWinner: null, retiringSide: null, reason: 'demo' }],
      ['competition.saveMatch', { id: null, expectedRevision: null, eventId: COMP_SEED.eventMs, roundCode: 'F', matchNumber: 1, groupLabel: null, sideA: null, sideB: null, scheduledAt: '2026-11-07 10:00', courtId: null, reason: 'demo' }],
      ['competition.schedule', { tournamentId: SEED.t1, windows: [{ date: '2026-11-07', start: '9am', end: '18:00' }], durationMinutes: 40, restMinutes: 20, save: false, reason: 'demo' }],
      ['competition.computeRanking', { label: 'Demo', category: 'XX', ageGroup: null, asOf: '2026-10-22', reason: 'demo' }],
      ['competition.schedule', { tournamentId: SEED.t1, windows: [{ date: '2026-11-07', start: '09:00', end: '18:00' }], durationMinutes: 40, restMinutes: 20, moveScheduled: 'yes', save: false, reason: 'demo' }],
      ['competition.setMatchVideo', { matchId: COMP_SEED.eventMs, reason: 'demo' }],
      ['competition.setMatchVideo', { matchId: COMP_SEED.eventMs, url: null }],
      ['competition.setEntryPayment', { entryId: COMP_SEED.eventMs, status: 'refunded', reason: 'demo' }],
      ['competition.setEntryPayment', { entryId: COMP_SEED.eventMs, status: 'paid', amount: 500, reason: 'demo' }],
      ['competition.setPlayerPagesPublic', { on: 'true', reason: 'demo' }],
      ['competition.getConflicts', { tournamentId: SEED.t1, durationMinutes: 0, restMinutes: 20 }],
      ['tournaments.rules', { tournamentId: 'x' }],
      ['tournaments.setRules', { tournamentId: SEED.t1, rulesText: 'Demo', reason: 'demo' }],
      ['competition.approvePointsTable', { label: 'Demo', levels: { district: { W: 1.5 } }, windowDays: 364, bestN: 4, reason: 'demo' }],
    ];
    for (const [action, body] of bad) {
      const r = await s.call(action, body);
      expect(r.status, `${action} ${JSON.stringify(body)}`).toBe(400);
      expect((await json(r)).code).toBe('invalid');
    }
    expect(s.store.state.audit.length).toBe(before);
  });
  it('an editor (even when signed in at aal2) is refused', async () => {
    const s = await setup();
    const editor = await signToken(s.keys, { sub: EDITOR_ID });
    expect((await s.call('competition.tournaments', {}, editor)).status).toBe(403);
    expect((await s.call('competition.tournaments', {}, null)).status).toBe(401);
  });
});

describe('competition actions: through the handler', () => {
  it('reads, makes and publishes a draw, and returns the engine refusal as words', async () => {
    const s = await setup();
    const list = await json(await s.call('competition.tournaments'));
    expect(list.ok).toBe(true);
    expect(list.data.find((t: { id: string }) => t.id === SEED.t1).events).toHaveLength(2);
    const refused = await s.call('competition.generateDraw', { eventId: COMP_SEED.eventMs, separateClubs: false, seeds: 4, reason: 'demo draw' });
    expect(refused.status).toBe(400);
    expect(await json(refused)).toEqual({ ok: false, code: 'INVALID', errors: { form: 'A draw of 4 lines can have at most 2 seeds.' } });
    const made = await json(await s.call('competition.generateDraw', { eventId: COMP_SEED.eventMs, separateClubs: true, seeds: 2, reason: 'demo draw' }));
    expect(made.data).toMatchObject({ seed: 77, status: 'draft', format: 'knockout' });
    const pub = await json(await s.call('competition.publishDraw', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, reason: 'demo publish' }));
    expect(pub.data).toMatchObject({ status: 'published', created: 3 });
  });
  it('a stale result form is 409 STALE; an impossible score is 400 with the reason', async () => {
    const s = await setup();
    const made = await json(await s.call('competition.generateDraw', { eventId: COMP_SEED.eventMs, seed: 5, separateClubs: false, seeds: 2, reason: 'demo draw' }));
    await s.call('competition.publishDraw', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, reason: 'demo publish' });
    const ev = await json(await s.call('competition.event', { eventId: COMP_SEED.eventMs }));
    const m = ev.data.matches[0];
    const impossible = await s.call('competition.recordResult', { matchId: m.id, expectedRevision: m.revision, status: 'completed', games: [{ a: 21, b: 20 }, { a: 21, b: 3 }], walkoverWinner: null, retiringSide: null, reason: 'demo result' });
    expect(impossible.status).toBe(400);
    expect((await json(impossible)).errors?.['games']).toMatch(/21-20|lead|over/i);
    const stale = await s.call('competition.recordResult', { matchId: m.id, expectedRevision: m.revision + 5, status: 'completed', games: [{ a: 21, b: 3 }, { a: 21, b: 3 }], walkoverWinner: null, retiringSide: null, reason: 'demo result' });
    expect(stale.status).toBe(409);
    expect((await json(stale)).code).toBe('STALE');
  });
  it('an unknown event is 404', async () => {
    const s = await setup();
    const r = await s.call('competition.event', { eventId: '00000000-0000-4000-8000-000000000000' });
    expect(r.status).toBe(404);
  });
});

describe('changing a draft draw by hand (D-143)', () => {
  it('swaps two places of a draft draw through the handler, and refuses once the draw is published', async () => {
    const s = await setup();
    const made = await json(await s.call('competition.generateDraw', { eventId: COMP_SEED.eventMs, seed: 5, separateClubs: false, seeds: 0, reason: 'demo draw' }));
    const slots = made.data.slots as { position: number; entryId: string | null }[];
    const filled = slots.filter((x) => x.entryId !== null);
    const [p1, p2] = [filled[0]!, filled[1]!];
    const swapped = await json(await s.call('competition.swapDrawPlaces', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, a: p1.position, b: p2.position, reason: 'demo swap' }));
    expect(swapped.ok).toBe(true);
    const after = swapped.data.slots as { position: number; entryId: string | null }[];
    expect(after.find((x) => x.position === p1.position)?.entryId).toBe(p2.entryId);
    expect(after.find((x) => x.position === p2.position)?.entryId).toBe(p1.entryId);
    const same = await json(await s.call('competition.swapDrawPlaces', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, a: p1.position, b: p1.position, reason: 'demo swap' }));
    expect(same.ok).toBe(false);
    await s.call('competition.publishDraw', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, reason: 'demo publish' });
    const late = await json(await s.call('competition.swapDrawPlaces', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, a: p1.position, b: p2.position, reason: 'demo swap' }));
    expect(late).toMatchObject({ ok: false, errors: { form: expect.stringContaining('published') } });
  });
});

describe('moving a match by hand (D-145, D-148)', () => {
  it('refuses the same court within 30 minutes, and a later-round side that has not won', async () => {
    const s = await setup();
    const made = await json(await s.call('competition.generateDraw', { eventId: COMP_SEED.eventMs, seed: 5, separateClubs: false, seeds: 0, reason: 'demo draw' }));
    await s.call('competition.publishDraw', { eventId: COMP_SEED.eventMs, drawId: made.data.drawId, reason: 'demo publish' });
    const ev = await json(await s.call('competition.event', { eventId: COMP_SEED.eventMs }));
    const matches = ev.data.matches as { id: string; revision: number; roundCode: string; matchNumber: number; sideA: string | null; sideB: string | null }[];
    const playable = matches.filter((m) => m.sideA && m.sideB);
    const [m1, m2] = [playable[0]!, playable[1]!];
    const save = (m: typeof m1, at: string, court: string, sides: { sideA: string | null; sideB: string | null } = m) =>
      s.call('competition.saveMatch', { id: m.id, expectedRevision: m.revision, eventId: COMP_SEED.eventMs, roundCode: m.roundCode, matchNumber: m.matchNumber, groupLabel: null, sideA: sides.sideA, sideB: sides.sideB, scheduledAt: at, courtId: court, reason: 'demo move' });
    expect((await json(await save(m1, '2026-11-07T04:30:00.000Z', COMP_SEED.court1))).ok).toBe(true);
    const clash = await json(await save(m2, '2026-11-07T04:50:00.000Z', COMP_SEED.court1));
    expect(clash).toMatchObject({ ok: false, errors: { courtId: expect.stringContaining('within 30 minutes') } });
    expect((await json(await save(m2, '2026-11-07T04:50:00.000Z', COMP_SEED.court2))).ok).toBe(true);
    // the final: nobody has won a semi-final yet, so nobody may be put in it by hand
    const final = matches.find((m) => m.roundCode === 'F')!;
    const late = await json(await save(final, '2026-11-08T04:30:00.000Z', COMP_SEED.court1, { sideA: m1.sideA, sideB: null }));
    expect(late).toMatchObject({ ok: false, errors: { form: expect.stringContaining('winner') } });
  });
});
