// The admin "Website" area (0041, D-173): the policy, the memory store through the real handler (auth, aal2, role, schema), and the
// Supabase store against a fake PostgREST and Storage. Fictional text, links and video ids only.
import { describe, expect, it } from 'vitest';
import { ADMIN_ACTIONS } from '../../src/lib/admin/policy';
import { PHOTO_NOT_COPIED, SITE_CONTENT_UPDATE_NEEDED } from '../../src/lib/admin/site-content/service';
import { createSupabaseAdminStore, DATABASE_UPDATE_NEEDED } from '../../src/lib/admin/supabase-store';
import { defaultSiteContent } from '../../src/content/site-content';
import { SITE_CONTENT_MESSAGES as M } from '../../src/lib/site-content/rules';
import { SERVICE_KEYS } from '../../src/lib/site-content/types';
import { EDITOR_ID, makeHandler, makeKeys, req, signToken } from '../admin/_helpers';

type Json = { ok: boolean; code?: string; errors?: Record<string, string>; data?: any };
const json = async (r: Response) => (await r.json()) as Json;

const ACTIONS = ['website.content', 'website.saveContent', 'website.gallery', 'website.saveGallery', 'website.saveMedia'] as const;
const SERVICES = SERVICE_KEYS.map((key, i) => ({ key, title: `Fake service ${i + 1}`, summary: `Fake summary ${i + 1}.`, receives: [`Fake line ${i + 1}`] }));
const PRICING = { dayChargeMinPaise: 100000, dayChargeMaxPaise: 150000, dayChargeBasis: 'fake basis words', travelNote: 'Fake travel note', foodNote: 'Fake food note', estimateNote: 'Fake estimate note.' };
const CONTACT = { youtubeUrl: 'https://www.youtube.com/@FakeChannel', instagramUrl: 'https://www.instagram.com/fake_profile/', facebookUrl: 'https://www.facebook.com/FakePage', whatsappCommunityUrl: null };
const VIDEO = { video: 'https://youtu.be/FAKEgal0001?si=FAKE', title: ' Fake Cup 2026 Final - a fictional video ', label: 'final', tournament: 'Fake Cup', year: '2026', isShort: false, featured: true };
const ID = '0123456789abcdef0123456789abcdef';
const R = 'Website edited by owner';

async function setup() {
  const keys = await makeKeys();
  const h = makeHandler(keys);
  const token = await signToken(keys);
  return { ...h, keys, call: async (action: string, body: unknown = {}, t = token) => h.handle(req(action, t, body), action) };
}

describe('the policy', () => {
  it('every Website action is owner-only at aal2, and the writes are audited', () => {
    for (const a of ACTIONS) {
      const p = ADMIN_ACTIONS[a];
      expect(p, a).toMatchObject({ roles: ['owner'], requiresAal2: true });
      expect(p.kind, a).toBe(a === 'website.content' || a === 'website.gallery' ? 'read' : 'write');
      if (p.kind === 'write') expect(p.audited, a).toBe(true);
    }
  });
});

describe('memory store through the handler', () => {
  it('starts with the website\'s default wording, no photo, and the fictional gallery', async () => {
    const s = await setup();
    const c = (await json(await s.call('website.content'))).data;
    expect(c.services).toEqual(defaultSiteContent.services);
    expect(c.pricing).toEqual(defaultSiteContent.pricing);
    expect(c.contact).toEqual(defaultSiteContent.contact);
    expect(c.saved).toEqual({ services: false, pricing: false, contact: false });
    expect(c.heroImage).toBeNull();
    const g = (await json(await s.call('website.gallery'))).data as { videoId: string; title: string }[];
    expect(g.length).toBeGreaterThan(0);
    for (const v of g) {
      expect(v.videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(v.title).toMatch(/Demo/);
    }
  });

  it('saves one part, keeps the others, audits the part names only and marks the site dirty', async () => {
    const s = await setup();
    s.store.state.siteDirty = false;
    const r = await s.call('website.saveContent', { services: SERVICES, reason: R });
    expect(r.status).toBe(200);
    const body = (await json(r)).data;
    expect(body.fields).toEqual(['services']);
    expect(body.content.services).toEqual(SERVICES);
    expect(body.content.saved).toEqual({ services: true, pricing: false, contact: false });
    expect(body.content.pricing).toEqual(defaultSiteContent.pricing);
    const row = s.store.state.audit[0]!;
    expect(row).toMatchObject({ action: 'website.save_content', entity: 'site_content', entityId: '1' });
    expect(row.reason).toContain('services');
    expect(JSON.stringify(s.store.state.audit)).not.toContain('Fake summary');
    expect(s.store.state.siteDirty).toBe(true);
    // then the contact links only: the services stay saved
    const c = (await json(await s.call('website.saveContent', { contact: { ...CONTACT, youtubeUrl: 'youtube.com/@FakeChannel?si=x' }, reason: R }))).data;
    expect(c.fields).toEqual(['contact']);
    expect(c.content.contact).toEqual(CONTACT);
    expect(c.content.saved).toEqual({ services: true, pricing: false, contact: true });
    expect(JSON.stringify(s.store.state.audit)).not.toContain('FakeChannel');
  });

  it('an unchanged save writes nothing; null goes back to the default wording', async () => {
    const s = await setup();
    await s.call('website.saveContent', { pricing: PRICING, reason: R });
    const n = s.store.state.audit.length;
    s.store.state.siteDirty = false;
    const again = await json(await s.call('website.saveContent', { pricing: { ...PRICING, travelNote: '  Fake travel note ' }, reason: R }));
    expect(again.data.fields).toEqual([]);
    expect(s.store.state.audit).toHaveLength(n);
    expect(s.store.state.siteDirty).toBe(false);
    const reset = await json(await s.call('website.saveContent', { pricing: null, reason: R }));
    expect(reset.data.fields).toEqual(['pricing']);
    expect(reset.data.content.saved.pricing).toBe(false);
    expect(reset.data.content.pricing).toEqual(defaultSiteContent.pricing);
  });

  it('a bad edit is refused with the field errors; nothing is stored or audited', async () => {
    const s = await setup();
    const r = await s.call('website.saveContent', { pricing: { ...PRICING, dayChargeMaxPaise: 99999 }, contact: { ...CONTACT, whatsappCommunityUrl: 'https://wa.me/910000000000' }, reason: R });
    expect(r.status).toBe(400);
    expect((await json(r)).errors).toEqual({ 'pricing.dayChargeMaxPaise': M.dayChargeOrder, 'contact.whatsappCommunityUrl': M.whatsappCommunityUrl });
    expect(s.store.state.audit).toHaveLength(0);
    expect((await json(await s.call('website.content'))).data.saved).toEqual({ services: false, pricing: false, contact: false });
  });

  it('the gallery: ids read from links, titles trimmed, reordered, counts audited but never a title', async () => {
    const s = await setup();
    const second = { ...VIDEO, video: 'https://www.youtube.com/shorts/FAKEgal0002', title: 'Fake rally clip', label: 'rally', tournament: null, year: null, isShort: true, featured: false };
    const r = await json(await s.call('website.saveGallery', { videos: [VIDEO, second], reason: R }));
    expect(r.data.fields).toEqual(['videos']);
    expect(r.data.gallery.map((v: { videoId: string }) => v.videoId)).toEqual(['FAKEgal0001', 'FAKEgal0002']);
    expect(r.data.gallery[0].title).toBe('Fake Cup 2026 Final - a fictional video');
    expect(r.data.gallery[0].year).toBe(2026);
    expect(s.store.state.audit[0]).toMatchObject({ action: 'website.save_gallery', entity: 'gallery_videos' });
    expect(s.store.state.audit[0]!.reason).toContain('2 videos');
    expect(JSON.stringify(s.store.state.audit)).not.toContain('fictional video');
    const n = s.store.state.audit.length;
    expect((await json(await s.call('website.saveGallery', { videos: [VIDEO, second], reason: R }))).data.fields).toEqual([]);
    expect(s.store.state.audit).toHaveLength(n);
    const swapped = await json(await s.call('website.saveGallery', { videos: [second, VIDEO], reason: R }));
    expect(swapped.data.fields).toEqual(['videos']);
    expect((await json(await s.call('website.gallery'))).data.map((v: { videoId: string }) => v.videoId)).toEqual(['FAKEgal0002', 'FAKEgal0001']);
    const bad = await s.call('website.saveGallery', { videos: [VIDEO, VIDEO], reason: R });
    expect(bad.status).toBe(400);
    expect((await json(bad)).errors).toEqual({ 'videos.1.video': M.videoTwice });
  });

  it('the photo: set (the preview stores no picture), the description changed, taken off', async () => {
    const s = await setup();
    const set = await json(await s.call('website.saveMedia', { posterId: ID, alt: 'Fake players shaking hands', reason: R }));
    expect(set.data).toEqual({ heroImage: { path: `${ID}.jpg`, alt: 'Fake players shaking hands', viewUrl: null }, fields: ['media'] });
    expect(JSON.stringify(s.store.state.audit)).not.toContain('shaking hands');
    expect((await json(await s.call('website.content'))).data.heroImage).toEqual({ path: `${ID}.jpg`, alt: 'Fake players shaking hands', viewUrl: null });
    expect((await json(await s.call('website.saveMedia', { posterId: ID, alt: 'Fake players at the net', reason: R }))).data.fields).toEqual(['media']);
    expect((await json(await s.call('website.saveMedia', { posterId: ID, alt: 'Fake players at the net', reason: R }))).data.fields).toEqual([]);
    const off = await json(await s.call('website.saveMedia', { posterId: null, alt: '', reason: R }));
    expect(off.data).toEqual({ heroImage: null, fields: ['media'] });
    const noAlt = await s.call('website.saveMedia', { posterId: ID, alt: ' ', reason: R });
    expect(noAlt.status).toBe(400);
    expect((await json(noAlt)).errors).toEqual({ 'photo.alt': M.photoAlt });
  });

  it('the schema refuses a missing reason, unknown keys, wrong types and oversize input', async () => {
    const s = await setup();
    expect((await s.call('website.saveContent', { services: SERVICES })).status).toBe(400);
    expect((await s.call('website.saveContent', { services: SERVICES, reason: R, media: {} })).status).toBe(400);
    expect((await s.call('website.saveContent', { pricing: { ...PRICING, travelPaise: 500 }, reason: R })).status).toBe(400);
    expect((await s.call('website.saveContent', { pricing: { ...PRICING, dayChargeMinPaise: '100000' }, reason: R })).status).toBe(400);
    expect((await s.call('website.saveContent', { pricing: { ...PRICING, dayChargeMinPaise: 1000.5 }, reason: R })).status).toBe(400);
    expect((await s.call('website.saveContent', { contact: { ...CONTACT, youtubeUrl: 'x'.repeat(601) }, reason: R })).status).toBe(400);
    expect((await s.call('website.saveGallery', { videos: [{ ...VIDEO, views: 5 }], reason: R })).status).toBe(400);
    expect((await s.call('website.saveGallery', { videos: Array.from({ length: 151 }, () => VIDEO), reason: R })).status).toBe(400);
    expect((await s.call('website.saveMedia', { posterId: '../secret', alt: 'Fake', reason: R })).status).toBe(400);
    expect((await s.call('website.content', { extra: 1 })).status).toBe(400);
    expect(s.store.state.audit).toHaveLength(0);
  });

  it('an editor token is refused for every Website action', async () => {
    const s = await setup();
    const editor = await signToken(s.keys, { sub: EDITOR_ID });
    for (const a of ACTIONS) expect((await s.call(a, {}, editor)).status, a).toBe(403);
  });

  it('no token, or a token of nobody in profiles, gets nothing', async () => {
    const s = await setup();
    expect((await s.handle(req('website.content', null), 'website.content')).status).toBe(401);
    const stranger = await signToken(s.keys, { sub: '9a000000-0000-4000-8000-000000000003' });
    expect((await s.call('website.saveContent', { services: SERVICES, reason: R }, stranger)).status).toBe(403);
    expect(s.store.state.audit).toHaveLength(0);
  });
});

describe('supabase store with a fake PostgREST and Storage', () => {
  const URL_OK = 'https://fakeref.supabase.co';
  const SECRET = ['sb', 'secret', 'FAKE'].join('_');
  const ACTOR = { userId: '9a000000-0000-4000-8000-000000000001', role: 'owner' as const };
  type Call = { url: string; method: string; body: any };

  function fake(opts: { row?: Record<string, unknown> | null; gallery?: unknown[]; applied?: boolean; copyOk?: boolean; rpcError?: string } = {}) {
    const calls: Call[] = [];
    const missing = (code: string) => new Response(JSON.stringify({ code, message: 'Could not find it in the schema cache' }), { status: 404 });
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body as string) : undefined });
      if (url.includes('/storage/v1/object/copy')) return new Response(JSON.stringify(opts.copyOk === false ? { message: 'nope' } : { Key: 'x' }), { status: opts.copyOk === false ? 400 : 200 });
      if (url.includes('/rpc/')) {
        if (opts.applied === false) return missing('PGRST202');
        if (opts.rpcError) return new Response(JSON.stringify({ code: '22023', message: opts.rpcError }), { status: 400 });
        return new Response(JSON.stringify({ fields: ['x'] }), { status: 200 });
      }
      if (opts.applied === false) return missing('PGRST205');
      const rows = url.includes('/site_content?') ? (opts.row === null ? [] : [opts.row ?? { services: null, pricing: null, contact: null, media: null }]) : url.includes('/gallery_videos?') ? (opts.gallery ?? []) : [];
      return new Response(JSON.stringify(rows), { status: 200 });
    }) as unknown as typeof fetch;
    return { calls, store: createSupabaseAdminStore({ url: URL_OK, secretKey: SECRET, fetch: f }) };
  }
  const rpcCalls = (calls: Call[]) => calls.filter((c) => c.url.includes('/rpc/'));

  it('reads the content row and the gallery with explicit columns, in the owner order', async () => {
    const { calls, store } = fake({ row: { services: SERVICES, pricing: null, contact: CONTACT, media: { heroImage: { path: `${ID}.jpg`, alt: 'Fake alt' } } }, gallery: [{ video_id: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: null, year: 2026, is_short: false, featured: true, position: 0 }] });
    const c = await store.getSiteContent();
    expect(c).toMatchObject({ ok: true, data: { services: SERVICES, pricing: defaultSiteContent.pricing, contact: CONTACT, saved: { services: true, pricing: false, contact: true } } });
    expect(c.ok && c.data.heroImage).toEqual({ path: `${ID}.jpg`, alt: 'Fake alt', viewUrl: `${URL_OK}/storage/v1/object/public/tournament-posters/${ID}.jpg` });
    expect(await store.getGallery()).toEqual({ ok: true, data: [{ videoId: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: null, year: 2026, isShort: false, featured: true }] });
    expect(calls.map((x) => x.url)).toEqual([
      `${URL_OK}/rest/v1/site_content?select=services,pricing,contact,media&id=eq.1&limit=1`,
      `${URL_OK}/rest/v1/gallery_videos?select=video_id,title,label,tournament,year,is_short,featured,position&order=position.asc&limit=200`,
    ]);
  });

  it('a refused edit makes no network call at all', async () => {
    const { calls, store } = fake();
    expect(await store.saveSiteContent(ACTOR, { contact: { ...CONTACT, facebookUrl: 'https://evil.test/x' }, reason: R })).toMatchObject({ ok: false, code: 'INVALID', errors: { 'contact.facebookUrl': M.facebookUrl } });
    expect(await store.saveGallery(ACTOR, { videos: [{ ...VIDEO, video: 'nope' }], reason: R })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(await store.saveSiteMedia(ACTOR, { posterId: ID, alt: '', reason: R })).toMatchObject({ ok: false, code: 'INVALID' });
    expect(calls).toHaveLength(0);
  });

  it('sends all three parts to admin_save_site_content with the verified actor: the part the screen did not send stays as stored', async () => {
    const { calls, store } = fake({ row: { services: SERVICES, pricing: null, contact: null, media: null } });
    const r = await store.saveSiteContent(ACTOR, { contact: { ...CONTACT, instagramUrl: 'instagram.com/fake_profile?igsh=x' }, reason: R });
    expect(r).toMatchObject({ ok: true, data: { fields: ['contact'] } });
    const rpc = rpcCalls(calls);
    expect(rpc).toHaveLength(1);
    expect(rpc[0]!.url).toBe(`${URL_OK}/rest/v1/rpc/admin_save_site_content`);
    expect(rpc[0]!.body).toEqual({ p_actor: ACTOR.userId, p_services: SERVICES, p_pricing: null, p_contact: CONTACT, p_reason: R });
    // the same again: no call
    const same = fake({ row: { services: SERVICES, pricing: null, contact: CONTACT, media: null } });
    expect(await same.store.saveSiteContent(ACTOR, { contact: CONTACT, reason: R })).toMatchObject({ ok: true, data: { fields: [] } });
    expect(rpcCalls(same.calls)).toHaveLength(0);
  });

  it('sends the cleaned gallery to admin_save_gallery; an unchanged list sends nothing', async () => {
    const { calls, store } = fake();
    expect(await store.saveGallery(ACTOR, { videos: [VIDEO], reason: R })).toMatchObject({ ok: true, data: { fields: ['videos'] } });
    expect(rpcCalls(calls)[0]!.body).toEqual({
      p_actor: ACTOR.userId,
      p_videos: [{ videoId: 'FAKEgal0001', title: 'Fake Cup 2026 Final - a fictional video', label: 'final', tournament: 'Fake Cup', year: 2026, isShort: false, featured: true }],
      p_reason: R,
    });
    const same = fake({ gallery: [{ video_id: 'FAKEgal0001', title: 'Fake Cup 2026 Final - a fictional video', label: 'final', tournament: 'Fake Cup', year: 2026, is_short: false, featured: true, position: 0 }] });
    expect(await same.store.saveGallery(ACTOR, { videos: [VIDEO], reason: R })).toMatchObject({ ok: true, data: { fields: [] } });
    expect(rpcCalls(same.calls)).toHaveLength(0);
  });

  it('a new photo is copied to the public poster folder first, then recorded; a failed copy records nothing; a description change copies nothing', async () => {
    const { calls, store } = fake();
    const r = await store.saveSiteMedia(ACTOR, { posterId: ID, alt: 'Fake players shaking hands', reason: R });
    expect(r).toMatchObject({ ok: true, data: { fields: ['media'], heroImage: { path: `${ID}.jpg`, alt: 'Fake players shaking hands' } } });
    const copy = calls.find((c) => c.url.includes('/storage/v1/object/copy'))!;
    expect(copy.body).toEqual({ bucketId: 'poster-uploads', sourceKey: `${ID}.jpg`, destinationBucket: 'tournament-posters', destinationKey: `${ID}.jpg` });
    expect(calls.indexOf(copy)).toBeLessThan(calls.findIndex((c) => c.url.includes('/rpc/')));
    expect(rpcCalls(calls)[0]!.body).toEqual({ p_actor: ACTOR.userId, p_media: { heroImage: { path: `${ID}.jpg`, alt: 'Fake players shaking hands' } }, p_reason: R });

    const failed = fake({ copyOk: false });
    expect(await failed.store.saveSiteMedia(ACTOR, { posterId: ID, alt: 'Fake alt', reason: R })).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: PHOTO_NOT_COPIED } });
    expect(rpcCalls(failed.calls)).toHaveLength(0);

    const altOnly = fake({ row: { services: null, pricing: null, contact: null, media: { heroImage: { path: `${ID}.jpg`, alt: 'Old fake alt' } } } });
    expect(await altOnly.store.saveSiteMedia(ACTOR, { posterId: ID, alt: 'New fake alt', reason: R })).toMatchObject({ ok: true, data: { fields: ['media'] } });
    expect(altOnly.calls.some((c) => c.url.includes('/storage/'))).toBe(false);
    expect(rpcCalls(altOnly.calls)).toHaveLength(1);

    const off = fake({ row: { services: null, pricing: null, contact: null, media: { heroImage: { path: `${ID}.jpg`, alt: 'Old fake alt' } } } });
    expect(await off.store.saveSiteMedia(ACTOR, { posterId: null, alt: '', reason: R })).toMatchObject({ ok: true, data: { heroImage: null, fields: ['media'] } });
    expect(rpcCalls(off.calls)[0]!.body.p_media).toBeNull();
  });

  it('before migration 0041 is applied, the owner reads "This needs the latest database update" (reading and saving)', async () => {
    expect(SITE_CONTENT_UPDATE_NEEDED).toBe(DATABASE_UPDATE_NEEDED);
    const { store } = fake({ applied: false });
    expect(await store.getSiteContent()).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: DATABASE_UPDATE_NEEDED } });
    expect(await store.getGallery()).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: DATABASE_UPDATE_NEEDED } });
    expect(await store.saveGallery(ACTOR, { videos: [VIDEO], reason: R })).toEqual({ ok: false, code: 'BACKEND_ERROR', errors: { form: DATABASE_UPDATE_NEEDED } });
  });

  it('the database\'s own refusal sentence reaches the form (our own INVALID words only)', async () => {
    const { store } = fake({ rpcError: 'INVALID: the Instagram link must be a profile address' });
    expect(await store.saveSiteContent(ACTOR, { contact: CONTACT, reason: R })).toEqual({ ok: false, code: 'INVALID', errors: { form: 'The Instagram link must be a profile address' } });
  });
});
