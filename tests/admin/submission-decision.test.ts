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

describe('the organizer poster on Approve (D-139)', () => {
  it('attaches the poster when the listing is approved, and not on Reject', async () => {
    const s = await setup('ok');
    const ref = `${'0a'.repeat(16)}.k1.${'b'.repeat(32)}`;
    s.store.state.leadPayloads = { ...s.store.state.leadPayloads, [SEED.l4]: { ...s.store.state.leadPayloads?.[SEED.l4], posterUpload: ref } };
    const preview = (await json(await s.call('tournaments.previewSubmission', { leadId: SEED.l4 }))).data;
    expect(preview.poster).toEqual({ id: '0a'.repeat(16), viewUrl: null });
    const data = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data;
    expect(data.poster).toBe('attached');
    expect(s.store.state.tournamentPosters?.[data.tournamentId as string]).toBe(`${'0a'.repeat(16)}.jpg`);
  });

  it('says none when no poster was sent, and a rejected listing gets none', async () => {
    const s = await setup('ok');
    expect((await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'reject' }))).data.poster).toBe('none');
    expect(s.store.state.tournamentPosters ?? {}).toEqual({});
  });
});

describe('"It is in Tamil Nadu" (D-138)', () => {
  const offSite = async (dispatch: 'ok' | null = 'ok') => {
    const s = await setup(dispatch);
    s.store.state.leadPayloads = { ...s.store.state.leadPayloads, [SEED.l4]: { ...s.store.state.leadPayloads?.[SEED.l4], city: 'Demo Town', district: null } };
    const id = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data.tournamentId as string;
    s.sent.length = 0;
    return { s, id };
  };

  it('is owner-only and audited', () => {
    expect(ADMIN_ACTIONS['tournaments.setRegion']).toMatchObject({ kind: 'write', roles: ['owner'], audited: true });
  });

  it('puts an approved tournament of an unrecognised place on the site and asks for a website update', async () => {
    const { s, id } = await offSite();
    expect(added(s)[0]).toMatchObject({ region: 'unknown', visibility: 'listed_no_player_pages' });
    // the card reads the stored state: approved, not in Tamil Nadu
    expect((await json(await s.call('tournaments.previewSubmission', { leadId: SEED.l4 }))).data.addedAs).toEqual({ tournamentId: id, status: 'published', region: 'unknown' });
    const r = await s.call('tournaments.setRegion', { id, region: 'tamil_nadu', reason: 'Owner confirmed the place is in Tamil Nadu' });
    expect(r.status).toBe(200);
    expect((await json(r)).data).toMatchObject({ region: 'tamil_nadu', visibility: 'public', deploy: 'requested' });
    expect(s.sent).toEqual(['publish']);
    expect(added(s)[0]).toMatchObject({ region: 'tamil_nadu', visibility: 'public' });
    expect((await json(await s.call('tournaments.previewSubmission', { leadId: SEED.l4 }))).data.addedAs).toMatchObject({ region: 'tamil_nadu' });
    // approving again now reports it as shown
    expect((await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data.shownOnSite).toBe(true);
  });

  it('a hidden tournament stays hidden, and no update is asked for', async () => {
    const { s, id } = await offSite();
    await s.call('tournaments.decide', { id, decision: 'hide', reason: 'Owner hid it' });
    const data = (await json(await s.call('tournaments.setRegion', { id, region: 'tamil_nadu', reason: 'Owner confirmed the place' }))).data;
    expect(data).toMatchObject({ visibility: 'hidden' });
    expect(data.deploy).toBeUndefined();
    expect(s.sent).toEqual([]);
  });

  it('refuses a tournament read from video titles, international, no reason, and an editor', async () => {
    const { s, id } = await offSite();
    const parsed = s.store.state.tournaments.find((t) => t.source === 'parsed')!;
    expect((await s.call('tournaments.setRegion', { id: parsed.id, region: 'tamil_nadu', reason: 'Owner confirmed the place' })).status).toBe(400);
    expect((await s.call('tournaments.setRegion', { id, region: 'international', reason: 'Owner confirmed the place' })).status).toBe(400);
    expect((await s.call('tournaments.setRegion', { id, region: 'tamil_nadu' })).status).toBe(400);
    const editor = await signToken(s.keys, { sub: EDITOR_ID });
    expect((await s.call('tournaments.setRegion', { id, region: 'tamil_nadu', reason: 'Owner confirmed the place' }, editor)).status).toBe(403);
    expect(added(s)[0]!.region).toBe('unknown');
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

  it('lists it with its dates and place, linking to its own page (D-140)', () => {
    const site = buildCompetitionSite(raw({ listOnly: [row()] }), { source: 'supabase' });
    expect(site.tournaments).toEqual([]);
    expect(site.listOnly).toEqual([{ slug: 'demo-shuttle-open-2026-coimbatore', name: 'Demo Shuttle Open 2026', startDate: '2026-12-05', endDate: '2026-12-06', city: 'Coimbatore', venue: 'Demo Indoor Hall', district: 'Coimbatore', status: 'published', posterUrl: null, path: '/competitions/demo-shuttle-open-2026-coimbatore/', level: null, categories: [], details: null, rulesText: null, registrationDeadline: null }]);
    const listed = listedTournaments([], site);
    expect(listed).toHaveLength(1);
    expect(listed[0]!.href).toBe('/competitions/demo-shuttle-open-2026-coimbatore/');
    expect(listed[0]!.tournament).toMatchObject({ name: 'Demo Shuttle Open 2026', district: 'Coimbatore', status: 'scheduled', categories: [] });
    expect(hrefLookup(listed)(listed[0]!.tournament)).toBe('/competitions/demo-shuttle-open-2026-coimbatore/');
  });

  it('keeps only the nine known category codes and the owner\'s level for the page (D-140)', () => {
    const site = buildCompetitionSite(raw({ listOnly: [row({ level: 'state', categories: ['MS', 'XD', 'Under 15 boys', 42] as unknown as string[] })] }), { source: 'supabase' });
    expect(site.listOnly[0]).toMatchObject({ level: 'state', categories: ['MS', 'XD'] });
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

describe('the organizer details on Approve and the reject reason (D-141)', () => {
  it('puts the safe details on the page, holds back a phone number, and names the organizer only with the consent tick', async () => {
    const s = await setup('ok');
    s.store.state.leadPayloads = {
      ...s.store.state.leadPayloads,
      [SEED.l4]: { ...s.store.state.leadPayloads?.[SEED.l4], organization: 'Fake Association', entryFee: 'Rs 500 per player', registrationDetails: 'Call 90000 00000', registrationLink: 'https://forms.example.com/fake' },
    };
    const data = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data;
    expect(data.details.outcome).toBe('set');
    expect(data.details.held).toEqual([{ field: 'organization', reason: 'no_consent' }, { field: 'registrationDetails', reason: 'phone' }]);
    expect(s.store.state.tournamentListingDetails?.[data.tournamentId as string]).toMatchObject({ organization: null, entryFee: 'Rs 500 per player', registrationDetails: null, registrationLink: 'https://forms.example.com/fake' });
  });

  it('the owner edits the details; a phone number is refused with a plain message', async () => {
    const s = await setup('ok');
    const id = (await json(await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'approve' }))).data.tournamentId as string;
    const bad = await json(await s.call('tournaments.setListingDetails', { tournamentId: id, details: { registrationDetails: 'WhatsApp 90000 00000' }, reason: 'Owner edit' }));
    expect(bad.ok).toBe(false);
    expect(bad.errors?.registrationDetails).toContain('phone number');
    const ok = await json(await s.call('tournaments.setListingDetails', { tournamentId: id, details: { organization: 'Fake Association', entryFee: 'Rs 300' }, reason: 'Owner edit' }));
    expect(ok.data.changed).toEqual(['organization', 'entryFee']);
    expect((await json(await s.call('tournaments.listingDetails', { tournamentId: id }))).data).toMatchObject({ organization: 'Fake Association', entryFee: 'Rs 300' });
  });

  it('the owner writes the rules and the last day to register, and the website is updated (0037)', async () => {
    const s = await setup('ok');
    const save = (body: object) => s.call('tournaments.setRules', { tournamentId: SEED.t1, registrationDeadline: null, reason: 'Owner edit', ...body });
    const bad = await json(await save({ rulesText: 'WhatsApp 90000 00000' }));
    expect(bad.ok).toBe(false);
    expect(bad.errors?.rulesText).toContain('phone number');
    const ok = await json(await save({ rulesText: 'Feather shuttles only.', registrationDeadline: '2026-11-01' }));
    expect(ok).toMatchObject({ ok: true, data: { changed: ['rulesText', 'registrationDeadline'], deploy: 'requested' } });
    expect((await json(await s.call('tournaments.rules', { tournamentId: SEED.t1 }))).data).toEqual({ rulesText: 'Feather shuttles only.', registrationDeadline: '2026-11-01' });
  });

  it('the owner sets a poster and takes it off again; the website is updated each time (D-167)', async () => {
    const s = await setup('ok');
    expect(ADMIN_ACTIONS['tournaments.attachPoster']).toMatchObject({ kind: 'write', roles: ['owner'], audited: true });
    const id = '0a'.repeat(16);
    const save = (posterId: unknown, t?: string) => s.call('tournaments.attachPoster', { tournamentId: SEED.t1, posterId, reason: 'Poster set by owner' }, t);
    expect(await json(await save(id))).toMatchObject({ ok: true, data: { posterPath: `${id}.jpg`, deploy: 'requested' } });
    expect(s.store.state.tournamentPosters?.[SEED.t1]).toBe(`${id}.jpg`);
    expect(await json(await save(null))).toMatchObject({ ok: true, data: { posterPath: null, deploy: 'requested' } });
    expect(s.store.state.tournamentPosters?.[SEED.t1]).toBeUndefined();
    expect(s.sent).toEqual(['publish', 'publish']);
    for (const bad of ['../x', `${id}.jpg`, '', undefined]) expect((await save(bad)).status).toBe(400);
    expect((await save(id, await signToken(s.keys, { sub: EDITOR_ID }))).status).toBe(403);
    expect(s.sent).toHaveLength(2);
  });

  it('keeps the owner\'s reject reason on the enquiry', async () => {
    const s = await setup('ok');
    await s.call('tournaments.decideSubmission', { leadId: SEED.l4, decision: 'reject', reason: 'Dates missing' });
    expect(s.store.state.leads.find((l) => l.id === SEED.l4)?.lostReason).toBe('Tournament not approved: Dates missing');
  });
});
