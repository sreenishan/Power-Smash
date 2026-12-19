// One-step Approve / Reject of an organizer's tournament listing (D-137): the memory store through the real handler, the website
// update request after an approval, and the public list showing an approved tournament with no event yet. Fictional data only.
import { describe, expect, it } from 'vitest';
import { MemoryAdminStore, SEED } from '../../src/lib/admin/memory-store';
import { ADMIN_ACTIONS } from '../../src/lib/admin/policy';
import { REJECT_REASON } from '../../src/lib/admin/submission-decision';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { hrefLookup, listedTournaments } from '../../src/lib/competition/public/listing';
import type { RawCompetitionData } from '../../src/lib/competition/public/provider';
import { EDITOR_ID, makeHandler, makeKeys, NOW, req, signToken } from './_helpers';

const json = async (r: Response) => (await r.json()) as { ok: boolean; code?: string; errors?: Record<string, string>; data?: any };

async function setup(dispatch: 'ok' | 'fail' | null = null) {
  const keys = await makeKeys();
  const sent: string[] = [];
  const h = makeHandler(keys, {
    dispatch: dispatch === null ? null : async (kind) => { sent.push(kind); return dispatch === 'ok' ? { ok: true as const } : { ok: false as const, reason: 'rejected' as const }; },
  });
  const token = await signToken(keys);
  return { ...h, keys, sent, call: (action: string, body: unknown = {}, t = token) => h.handle(req(action, t, body), action) };
}
const lead = (s: { store: MemoryAdminStore }) => s.store.state.leads.find((l) => l.id === SEED.l4)!;
const added = (s: { store: MemoryAdminStore }) => s.store.state.tournaments.filter((t) => t.source === 'submitted' && t.name === 'Demo Shuttle Open 2026');

describe('Approve in one tap', () => {
  it('is owner-only and audited', () => {
    expect(ADMIN_ACTIONS['tournaments.decideSubmission']).toMatchObject({ kind: 'write', roles: ['owner'], audited: true });
  });

  it('adds the tournament, approves it (public), marks the enquiry Won and asks for a website update', async () => {
    const s = await setup('ok');
    const r = await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' });
    expect(r.status).toBe(200);
    const data = (await json(r)).data;
    expect(data).toMatchObject({ decision: 'approve', shownOnSite: true, leadUnchanged: false, deploy: 'requested' });
    expect(added(s)).toHaveLength(1);
    expect(added(s)[0]).toMatchObject({ id: data.tournamentId, status: 'published', visibility: 'public', isPromoted: true });
    expect(lead(s).status).toBe('won');
    expect(s.sent).toEqual(['publish']);
    expect(s.store.state.audit.map((a) => a.action)).toEqual(expect.arrayContaining(['tournament.add_submission', 'tournament.promote']));
    expect(JSON.stringify(s.store.state.audit)).not.toMatch(/910000000000|Demo Club Secretary/);
  });

  it('pressing Approve again changes nothing twice (one tournament, still approved)', async () => {
    const s = await setup();
    await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' });
    const again = await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' });
    expect(again.status).toBe(200);
    expect(added(s)).toHaveLength(1);
    expect(added(s)[0]!.status).toBe('published');
  });

  it('finishes a half-done listing: one added earlier (old two-step way) is approved, not added again', async () => {
    const s = await setup();
    await s.call('tournaments.addSubmission', { leadId: SEED.l4, reason: 'Organizer submission added by owner' });
    const r = await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' });
    expect(r.status).toBe(200);
    expect(added(s)).toHaveLength(1);
    expect(added(s)[0]).toMatchObject({ status: 'published', visibility: 'public' });
  });

  it('without the GitHub key the approval still stands and says the update was not sent', async () => {
    const s = await setup(null);
    const data = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data;
    expect(data.deploy).toBe('not_configured');
    expect(added(s)[0]!.status).toBe('published');
    const f = await setup('fail');
    expect((await json(await f.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data.deploy).toBe('failed');
  });

  it('a place outside Tamil Nadu is approved but not shown, and no website update is asked for', async () => {
    const s = await setup('ok');
    s.store.state.leadPayloads = { ...s.store.state.leadPayloads, [SEED.l4]: { ...s.store.state.leadPayloads?.[SEED.l4], city: 'Bengaluru', district: 'Bengaluru' } };
    const data = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data;
    expect(data).toMatchObject({ shownOnSite: false });
    expect(data.deploy).toBeUndefined();
    expect(s.sent).toEqual([]);
    expect(added(s)[0]!.visibility).toBe('listed_no_player_pages');
  });
});

describe('Reject in one tap', () => {
  it('marks the enquiry Lost and creates no tournament', async () => {
    const s = await setup('ok');
    const r = await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'reject' });
    expect(r.status).toBe(200);
    expect(lead(s)).toMatchObject({ status: 'lost', lostReason: REJECT_REASON });
    expect(added(s)).toHaveLength(0);
    expect(s.sent).toEqual([]);
  });

  it('rejects a tournament that had been added earlier', async () => {
    const s = await setup();
    await s.call('tournaments.addSubmission', { leadId: SEED.l4, reason: 'Organizer submission added by owner' });
    await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'reject' });
    expect(added(s)[0]).toMatchObject({ status: 'rejected', visibility: 'hidden' });
  });

  it('another kind of enquiry, a bad decision or an editor is refused, and nothing changes', async () => {
    const s = await setup();
    expect((await s.call('tournaments.decideSubmission', { leadId: SEED.l1, decision: 'approve' })).status).toBe(400);
    expect((await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'maybe' })).status).toBe(400);
    const editor = await signToken(s.keys, { sub: EDITOR_ID });
    expect((await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }, editor)).status).toBe(403);
    expect(added(s)).toHaveLength(0);
    expect(lead(s).status).toBe('new');
  });
});

describe('an approved tournament with no event yet is on the public list (no link)', () => {
  const raw = (over: Partial<RawCompetitionData> = {}): RawCompetitionData => ({
    tournaments: [], events: [], draws: [], slots: [], matches: [], games: [], rankings: [], generatedAt: NOW.toISOString(), ...over,
  });
  const row = (over: object = {}) => ({ id: 't1', slug: 'demo-shuttle-open-2026-coimbatore', name: 'Demo Shuttle Open 2026', start_date: '2026-12-05', end_date: '2026-12-06', city: 'Coimbatore', venue: 'Demo Indoor Hall', status: 'published', district: 'Coimbatore', match_count: 0, ...over });

  it('lists it with its dates and place, without a link', () => {
    const site = buildCompetitionSite(raw({ listOnly: [row()] }), { source: 'supabase' });
    expect(site.tournaments).toEqual([]);
    expect(site.listOnly).toEqual([{ slug: 'demo-shuttle-open-2026-coimbatore', name: 'Demo Shuttle Open 2026', startDate: '2026-12-05', endDate: '2026-12-06', city: 'Coimbatore', venue: 'Demo Indoor Hall', district: 'Coimbatore', status: 'published' }]);
    const listed = listedTournaments([], site);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.href).toBeNull();
    expect(listed[0]!.tournament).toMatchObject({ name: 'Demo Shuttle Open 2026', district: 'Coimbatore', status: 'scheduled', categories: [] });
    expect(hrefLookup(listed)(listed[0]!.tournament)).toBeNull();
  });

  it('leaves out a bad address, a missing name or first day, and never lists the fictional seed', () => {
    const site = buildCompetitionSite(raw({ listOnly: [row({ slug: '../x' }), row({ id: 't2', slug: 'demo-b', name: ' ' }), row({ id: 't3', slug: 'demo-c', start_date: null })] }), { source: 'supabase' });
    expect(site.listOnly).toEqual([]);
    const seed = buildCompetitionSite(raw({ listOnly: [row()] }), { source: 'seed' });
    expect(listedTournaments([], seed)).toEqual([]);
  });

  it('the owner\'s own record of the same tournament wins (listed once)', () => {
    const site = buildCompetitionSite(raw({ listOnly: [row()] }), { source: 'supabase' });
    const owner = [{ slug: 'demo-shuttle-open-2026-coimbatore', startDate: '2026-12-05' }] as never;
    expect(listedTournaments(owner, site)).toHaveLength(1);
  });
});
