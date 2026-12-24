// The endpoint's two database calls (src/lib/registration/store.ts) against migration 0038: the request has exactly the keys
// registration_submit_group asks for, and its answers are read defensively. Also the build-time loader when the registration data
// cannot be read. Fictional data only.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRegistrationStore, parseLookupOutcome, parseSubmitOutcome, submitGroupRequest, type SubmitGroupRecord } from '../../src/lib/registration/store';
import type { SupabaseRest } from '../../src/lib/supabase/rest';
import { EVENT_ID, EVENT_XD, uuid } from './helpers';

const SQL = readFileSync(new URL('../../supabase/migrations/0038_registration_groups.sql', import.meta.url), 'utf8');
const SUBMIT = SQL.slice(SQL.indexOf('create or replace function public.registration_submit_group('), SQL.indexOf('create or replace function public.registration_lookup_group('));
const keysIn = (sql: string) => [...sql.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1] as string).sort();

const record: SubmitGroupRecord = {
  ref: 'PSG-2026-ABCDEF', eventRefs: ['PSR-2026-AAAAAA', 'PSR-2026-BBBBBB'], idempotencyKey: uuid(1), player1Name: 'Fake Reg Alpha', club: 'Fake Smashers', district: null,
  events: [{ eventId: EVENT_ID, partnerName: null, partnerClub: null, partnerDistrict: null }, { eventId: EVENT_XD, partnerName: 'Fake Reg Bravo', partnerClub: null, partnerDistrict: 'Erode' }],
  phone: ['91', '9000000001'].join(''), email: null, whatsappOk: true, paymentReference: null, consentId: 'n', consentVersion: 'v', consentText: 'Fake consent text for the test.', ipHash: null,
};

describe('the request', () => {
  it('has exactly the keys of 0038 (every one present, none unknown)', () => {
    const req = submitGroupRequest(record);
    const top = /v_allowed constant text\[\] := array\[([\s\S]*?)\]/.exec(SUBMIT)?.[1] ?? '';
    expect(Object.keys(req).sort()).toEqual(keysIn(top));
    const item = /competition_keys\(x, array\[([^\]]*)\], 'event'\)/.exec(SUBMIT)?.[1] ?? '';
    for (const i of req.items as object[]) expect(Object.keys(i).sort()).toEqual(keysIn(item));
    expect((req.items as Array<{ ref: string }>).map((i) => i.ref)).toEqual(record.eventRefs);
  });

  it('calls the two functions with the argument names of 0038', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [];
    const db = { rpc: async (name: string, args: Record<string, unknown>) => (calls.push([name, args]), { outcome: name.includes('lookup') ? 'none' : 'conflict' }) } as unknown as SupabaseRest;
    const store = createRegistrationStore(db);
    await store.lookup(uuid(1), [EVENT_ID, EVENT_XD], 'p');
    await store.submit(record);
    expect(calls.map(([n]) => n)).toEqual(['registration_lookup_group', 'registration_submit_group']);
    expect(SQL).toContain('function public.registration_lookup_group(p_key uuid, p_events uuid[], p_phone text)');
    expect(Object.keys(calls[0]?.[1] ?? {})).toEqual(['p_key', 'p_events', 'p_phone']);
    expect(Object.keys(calls[1]?.[1] ?? {})).toEqual(['p_request']);
  });
});

describe('the answer', () => {
  const group = { groupRef: 'PSG-2026-ABCDEF', items: [{ eventId: EVENT_ID, reference: 'PSR-2026-AAAAAA', feePaise: 50_000, category: 'MS', ageGroup: null }, { eventId: EVENT_XD, feePaise: null, category: '<b>', ageGroup: 'U19' }], totalPaise: null };
  it('created, replay and same carry the code, the events and the total', () => {
    const want = { ref: 'PSG-2026-ABCDEF', items: [{ eventId: EVENT_ID, feePaise: 50_000, category: 'MS', ageGroup: null }, { eventId: EVENT_XD, feePaise: null, category: null, ageGroup: 'U19' }], totalPaise: null };
    expect(parseSubmitOutcome({ outcome: 'created', ...group })).toEqual({ outcome: 'created', ...want });
    expect(parseSubmitOutcome({ outcome: 'replay', ...group })).toEqual({ outcome: 'replay', ...want });
    expect(parseLookupOutcome({ outcome: 'same', ...group })).toEqual({ outcome: 'same', ...want });
  });
  it('a refusal names its event and a known reason; the switch being off names none', () => {
    expect(parseSubmitOutcome({ outcome: 'closed', eventId: EVENT_ID, reason: 'tournament_over' })).toEqual({ outcome: 'closed', eventId: EVENT_ID, reason: 'tournament_over' });
    expect(parseSubmitOutcome({ outcome: 'closed', reason: 'something new' })).toEqual({ outcome: 'closed', eventId: null, reason: null });
  });
  it('anything unexpected is an error, never a guessed success', () => {
    for (const raw of [null, {}, 'created', { outcome: 'created' }, { outcome: 'created', groupRef: 'x', items: [] }, { outcome: 'other' }]) expect(() => parseSubmitOutcome(raw)).toThrow(/unexpected answer/);
    for (const raw of [null, { outcome: 'same' }, { outcome: 'closed' }]) expect(() => parseLookupOutcome(raw)).toThrow(/unexpected answer/);
  });
});

describe('the build when the registration data cannot be read', () => {
  afterEach(() => {
    vi.doUnmock('../../src/lib/competition/public/load');
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const load = async (source: 'seed' | 'supabase') => {
    vi.resetModules();
    const { buildCompetitionSite } = await import('../../src/lib/competition/public/model');
    const { competitionSeedProvider } = await import('../../src/lib/competition/public/seed');
    const site = buildCompetitionSite(await competitionSeedProvider.load(), { source });
    vi.doMock('../../src/lib/competition/public/load', () => ({ loadCompetitionSite: async () => site }));
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { loadRegistrationSite } = await import('../../src/lib/registration/public/load');
    const out = await loadRegistrationSite({ PS_COMPETITION_SOURCE: 'supabase', PUBLIC_SUPABASE_URL: 'https://fakeproject.supabase.co', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    return out;
  };
  it('real tournaments: no registration page at all (never sample fees beside a real tournament)', async () => {
    expect(await load('supabase')).toEqual({ source: 'supabase', tournaments: [], pages: [] });
  });
  it('sample tournaments: the sample pages, marked as the seed', async () => {
    const out = await load('seed');
    expect(out.source).toBe('seed');
    expect(out.pages.length).toBeGreaterThan(0);
  });
});
