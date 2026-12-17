// The owner sets up a tournament without an organizer form (tournament management step 1, migration 0028): a new tournament, a new
// player, deleting an unused player or event. Through the request handler with the memory store, and over Supabase with a fake fetch.
// Fictional data only.
import { describe, expect, it } from 'vitest';
import { OWNER_ONLY_COMPETITION_ACTIONS, scopedNeed } from '../../src/lib/admin/accounts/access';
import { COMP_SEED } from '../../src/lib/admin/competition/memory-backend';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import { newPlayerRecord, newTournamentRecord } from '../../src/lib/admin/owner-setup';
import { ADMIN_ACTIONS } from '../../src/lib/admin/policy';
import { competitionDetail, createSupabaseAdminStore } from '../../src/lib/admin/supabase-store';
import type { Actor } from '../../src/lib/admin/types';
import { makeHandler, makeKeys, NOW, OWNER_ID, req, signToken } from './_helpers';

const R = 'fake setup reason';
const OWNER: Actor = { userId: OWNER_ID, role: 'owner' };
const URL_OK = 'https://fakeref.supabase.co';
const SECRET = ['sb', 'secret', 'FAKE', 'setup'].join('_');
const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; data?: any; errors?: Record<string, string> };
const ACTIONS = ['tournaments.create', 'players.create', 'players.delete', 'competition.deleteEvent'] as const;

type Handle = (r: Request, action: string) => Promise<Response>;
const caller = (handle: Handle) => (action: string, token: string, body: unknown) => handle(req(action, token, body), action);

function memStore() {
  let n = 0;
  return new MemoryAdminStore({ now: () => NOW, newId: () => `97000000-0000-4000-8000-${String(++n).padStart(12, '0')}` });
}

describe('the rules', () => {
  it('builds the tournament like a submission and sends a refused field back to the form', () => {
    const ok = newTournamentRecord({ name: 'Fake Setup Cup', startDate: '2026-12-20', endDate: '2026-12-21', city: 'Coimbatore', venue: 'Fake Hall' }, () => false);
    expect(ok).toMatchObject({ ok: true, record: { name: 'Fake Setup Cup', editionYear: 2026, region: 'tamil_nadu', startDate: '2026-12-20', endDate: '2026-12-21' } });
    if (ok.ok) expect(ok.record.slug).toMatch(/^fake-setup-cup-2026/);
    expect(newTournamentRecord({ name: 'Fake Setup Cup', startDate: '' }, () => false)).toMatchObject({ ok: false, errors: { startDate: expect.any(String) } });
    expect(newTournamentRecord({ name: 'Fake Setup Cup', startDate: '2026-12-20', endDate: '2026-12-01' }, () => false)).toMatchObject({ ok: false, errors: { endDate: expect.any(String) } });
    expect(newTournamentRecord({ name: 'X', startDate: '2026-12-20' }, () => false)).toMatchObject({ ok: false, errors: { name: expect.any(String) } });
    // the next free address is taken when the first is used
    const second = newTournamentRecord({ name: 'Fake Setup Cup', startDate: '2026-12-20' }, (s) => s === 'fake-setup-cup-2026');
    expect(second.ok && second.record.slug).toBe('fake-setup-cup-2026-2');
  });
  it('a player is a name only: no phone number or email', () => {
    expect(newPlayerRecord('  Fake  Person ')).toEqual({ ok: true, record: { name: 'Fake  Person', nameNormalized: 'fake person' } });
    expect(newPlayerRecord('Fake 9100000000').ok).toBe(false);
    expect(newPlayerRecord('fake@example.test').ok).toBe(false);
    expect(newPlayerRecord('F').ok).toBe(false);
  });
});

describe('policy', () => {
  it('all four are owner-only writes at aal2; an organizer can never delete an event', () => {
    for (const a of ACTIONS) expect(ADMIN_ACTIONS[a]).toMatchObject({ roles: ['owner'], requiresAal2: true, kind: 'write' });
    expect(OWNER_ONLY_COMPETITION_ACTIONS).toContain('competition.deleteEvent');
    expect(scopedNeed('organizer', 'competition.deleteEvent')).toBeNull();
    expect(scopedNeed('scorer', 'competition.deleteEvent')).toBeNull();
  });
  it("the database's refusal sentences reach the owner", () => {
    expect(competitionDetail('rpc/admin_delete_event', 'INVALID: this event already has entries, a draw, matches or registrations, so it cannot be deleted')).toMatch(/^This event already has entries/);
    expect(competitionDetail('rpc/admin_delete_player', 'INVALID: this player is in entries, matches, rankings or requests')).toMatch(/^This player/);
    expect(competitionDetail('rpc/admin_create_player', 'INVALID: a player with this name is already in the list')).toMatch(/already in the list/);
    expect(competitionDetail('rpc/admin_create_tournament', 'INVALID: the tournament address is taken')).toMatch(/address is taken/);
  });
});

describe('through the handler with the memory store', () => {
  it('a new tournament is pending and hidden; the same name and year again is refused', async () => {
    const keys = await makeKeys();
    const { handle, store } = makeHandler(keys, {}, memStore());
    const call = caller(handle);
    const t = await signToken(keys, { sub: OWNER_ID });
    const body = { name: 'Fake Setup Cup', startDate: '2026-12-20', endDate: null, venue: 'Fake Hall', city: 'Coimbatore', district: null, reason: R };
    const r = await json(await call('tournaments.create', t, body));
    expect(r).toMatchObject({ ok: true, data: { slug: 'fake-setup-cup-2026-coimbatore' } });
    const row = store.state.tournaments.find((x) => x.id === r.data.tournamentId);
    expect(row).toMatchObject({ source: 'admin', status: 'pending', visibility: 'hidden' });
    expect(store.state.audit[0]).toMatchObject({ action: 'tournament.create', reason: R });
    const again = await json(await call('tournaments.create', t, body));
    expect(again).toMatchObject({ ok: false, code: 'INVALID', errors: { name: expect.stringMatching(/already in the list/) } });
    // unknown fields are refused by the request schema
    expect((await call('tournaments.create', t, { ...body, phone: '910000000000' })).status).toBe(400);
  });

  it('a new player starts protected; an unused one can be deleted, one in an entry cannot', async () => {
    const keys = await makeKeys();
    const { handle, store } = makeHandler(keys, {}, memStore());
    const call = caller(handle);
    const t = await signToken(keys, { sub: OWNER_ID });
    const made = await json(await call('players.create', t, { name: 'Fake Setup Player', reason: R }));
    expect(made.ok).toBe(true);
    const p = store.state.identity.players.find((x) => x.id === made.data.playerId)!;
    expect(p).toMatchObject({ ageStatus: 'unknown', visibility: 'hidden', provisional: true });
    expect(p.slug).toMatch(/^p-/);
    expect(await json(await call('players.create', t, { name: 'fake setup player', reason: R }))).toMatchObject({ ok: false, code: 'INVALID' });

    const used = await json(await call('players.delete', t, { playerId: COMP_SEED.anand, reason: R }));
    expect(used).toMatchObject({ ok: false, code: 'INVALID', errors: { form: expect.stringMatching(/cannot be deleted/) } });
    expect(store.state.identity.players.some((x) => x.id === COMP_SEED.anand)).toBe(true);

    expect(await json(await call('players.delete', t, { playerId: p.id, reason: R }))).toMatchObject({ ok: true });
    expect(store.state.identity.players.some((x) => x.id === p.id)).toBe(false);
    expect(await json(await call('players.delete', t, { playerId: p.id, reason: R }))).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('an event with entries is refused; an empty one is deleted', async () => {
    const keys = await makeKeys();
    const { handle, store } = makeHandler(keys, {}, memStore());
    const call = caller(handle);
    const t = await signToken(keys, { sub: OWNER_ID });
    const refused = await json(await call('competition.deleteEvent', t, { eventId: COMP_SEED.eventMs, reason: R }));
    expect(refused).toMatchObject({ ok: false, code: 'INVALID' });
    const tournamentId = store.state.competition!.events.find((e) => e.id === COMP_SEED.eventMs)!.tournamentId;
    const saved = await store.competitionSaveEvent(OWNER, { id: null, tournamentId, category: 'XD', ageGroup: null, format: 'knockout', ruleset: store.state.competition!.events[0]!.ruleset, capacity: 8, status: 'draft', reason: R });
    expect(saved.ok).toBe(true);
    const id = saved.ok ? saved.data.id : '';
    expect(await json(await call('competition.deleteEvent', t, { eventId: id, reason: R }))).toMatchObject({ ok: true, data: { id, tournamentId } });
    expect(store.state.competition!.events.some((e) => e.id === id)).toBe(false);
  });
});

describe('over Supabase', () => {
  it('sends the computed record and ids to the four RPCs', async () => {
    const calls: { url: string; body: any }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body as string) : undefined });
      if (url.includes('/rpc/admin_create_tournament')) return new Response(JSON.stringify({ id: 't-new', slug: 'fake-setup-cup-2026' }), { status: 200 });
      if (url.includes('/rpc/admin_create_player')) return new Response(JSON.stringify({ id: 'p-new', displayName: 'Fake Setup Player' }), { status: 200 });
      if (url.includes('/rpc/')) return new Response(JSON.stringify({ id: 'x' }), { status: 200 });
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;
    const store = createSupabaseAdminStore({ url: URL_OK, secretKey: SECRET, fetch: f, now: () => NOW });
    expect(await store.createTournament(OWNER, { name: 'Fake Setup Cup', startDate: '2026-12-20', reason: R })).toMatchObject({ ok: true, data: { tournamentId: 't-new' } });
    expect(await store.createPlayer(OWNER, { name: ' Fake Setup Player ', reason: R })).toMatchObject({ ok: true, data: { playerId: 'p-new' } });
    expect((await store.deletePlayer(OWNER, { playerId: COMP_SEED.anand, reason: R })).ok).toBe(true);
    expect((await store.competitionDeleteEvent(OWNER, { eventId: COMP_SEED.eventWs, reason: R })).ok).toBe(true);
    const rpcs = calls.filter((c) => c.url.includes('/rpc/')).map((c) => [c.url.split('/rpc/')[1], c.body]);
    expect(rpcs).toEqual([
      ['admin_create_tournament', { p_actor: OWNER_ID, p_record: { slug: 'fake-setup-cup-2026', name: 'Fake Setup Cup', seriesKey: expect.any(String), editionYear: 2026, region: 'unknown', city: null, district: null, venue: null, startDate: '2026-12-20', endDate: null }, p_reason: R }],
      ['admin_create_player', { p_actor: OWNER_ID, p_record: { name: 'Fake Setup Player', nameNormalized: 'fake setup player' }, p_reason: R }],
      ['admin_delete_player', { p_actor: OWNER_ID, p_player: COMP_SEED.anand, p_reason: R }],
      ['admin_delete_event', { p_actor: OWNER_ID, p_event: COMP_SEED.eventWs, p_reason: R }],
    ]);
  });
  it("a refusal from the database comes back with its own sentence for the form", async () => {
    const f = (async () => new Response(JSON.stringify({ message: 'INVALID: this player is in entries, matches, rankings or requests, so they cannot be deleted. Rename or merge them instead' }), { status: 400 })) as unknown as typeof fetch;
    const store = createSupabaseAdminStore({ url: URL_OK, secretKey: SECRET, fetch: f, now: () => NOW });
    expect(await store.deletePlayer(OWNER, { playerId: COMP_SEED.anand, reason: R })).toMatchObject({ ok: false, code: 'INVALID', errors: { form: expect.stringMatching(/^This player is in entries/) } });
  });
  it('a bad name or missing first day never reaches the database', async () => {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      return new Response('[]', { status: 200 });
    }) as unknown as typeof fetch;
    const store = createSupabaseAdminStore({ url: URL_OK, secretKey: SECRET, fetch: f, now: () => NOW });
    expect(await store.createPlayer(OWNER, { name: 'Fake 9100000000', reason: R })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(await store.createTournament(OWNER, { name: 'Fake Setup Cup', startDate: '', reason: R })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(calls.filter((u) => u.includes('/rpc/'))).toEqual([]);
  });
});
