// Where the build reads the website content (D-173): the file unless PS_CONTENT_SOURCE is exactly "supabase" with the address and the
// publishable key; then the two api views of 0041, a NULL part falling back to the file's default wording. A failed or malformed read
// fails the build. Fictional text, links and video ids only; the fetch is fake (no network).
import { describe, expect, it } from 'vitest';
import { defaultSiteContent } from '../../src/content/site-content';
import { loadSiteContent, readSiteContent, siteContentSourceOf, SITE_CONTENT_VIEWS } from '../../src/lib/site-content/source';
import { SERVICE_KEYS } from '../../src/lib/site-content/types';

const ENV = { PS_CONTENT_SOURCE: 'supabase', PUBLIC_SUPABASE_URL: 'https://fakeref.supabase.co', PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'pk_FAKE' };
type Seen = { url: string; headers: Record<string, string> };

function fakeFetch(content: unknown, gallery: unknown, opts: { status?: number; seen?: Seen[]; raw?: string } = {}) {
  return (async (url: string, init: RequestInit) => {
    opts.seen?.push({ url, headers: init.headers as Record<string, string> });
    const body = url.includes('/public_site_content?') ? content : gallery;
    return new Response(opts.raw ?? JSON.stringify(body), { status: opts.status ?? 200 });
  }) as unknown as typeof fetch;
}
const never = (async () => {
  throw new Error('no network in this test');
}) as unknown as typeof fetch;

const SERVICES = SERVICE_KEYS.map((key, i) => ({ key, title: `Fake service ${i + 1}`, summary: `Fake summary ${i + 1}.`, receives: [`Fake line ${i + 1}`] }));
const PRICING = { dayChargeMinPaise: 100000, dayChargeMaxPaise: 150000, dayChargeBasis: 'fake basis words', travelNote: 'Fake travel note', foodNote: 'Fake food note', estimateNote: 'Fake estimate note.' };
const CONTACT = { youtubeUrl: 'https://www.youtube.com/@FakeChannel', instagramUrl: 'https://www.instagram.com/fake_profile/', facebookUrl: 'https://www.facebook.com/FakePage', whatsappCommunityUrl: null };
const PHOTO = { heroImage: { path: '0123456789abcdef0123456789abcdef.jpg', alt: 'Fake players shaking hands' } };
const GALLERY_ROWS = [
  { video_id: 'FAKEgal0001', title: 'Fake Cup 2026 Final', label: 'final', tournament: 'Fake Cup', year: 2026, is_short: false, featured: true, position: 0 },
  { video_id: 'FAKEgal0002', title: 'Fake rally clip', label: 'rally', tournament: null, year: null, is_short: true, featured: false, position: 1 },
];
const GALLERY = [
  { videoId: 'FAKEgal0001', title: 'Fake Cup 2026 Final', label: 'final', tournament: 'Fake Cup', year: 2026, isShort: false, featured: true },
  { videoId: 'FAKEgal0002', title: 'Fake rally clip', label: 'rally', tournament: null, year: null, isShort: true, featured: false },
];
const NULLS = { services: null, pricing: null, contact: null, media: null };

describe('the website content source (D-173)', () => {
  it('uses the file unless the switch is exactly "supabase" and the address and the publishable key are set (never a network call)', async () => {
    for (const env of [{}, { ...ENV, PS_CONTENT_SOURCE: 'Supabase' }, { ...ENV, PS_CONTENT_SOURCE: 'true' }, { ...ENV, PS_CONTENT_SOURCE: ' supabase' }, { ...ENV, PUBLIC_SUPABASE_PUBLISHABLE_KEY: ' ' }, { ...ENV, PUBLIC_SUPABASE_URL: '' }]) {
      expect(siteContentSourceOf(env).id).toBe('file');
      expect(await readSiteContent(env, never)).toEqual({ source: 'file', content: defaultSiteContent });
    }
    expect(siteContentSourceOf(ENV)).toEqual({ id: 'supabase', url: ENV.PUBLIC_SUPABASE_URL, key: ENV.PUBLIC_SUPABASE_PUBLISHABLE_KEY });
  });

  it('reads the two api views with explicit columns, the publishable key and the api profile', async () => {
    const seen: Seen[] = [];
    const r = await readSiteContent(ENV, fakeFetch([{ services: SERVICES, pricing: PRICING, contact: CONTACT, media: PHOTO }], GALLERY_ROWS, { seen }));
    expect(r).toEqual({
      source: 'supabase',
      content: {
        services: SERVICES,
        pricing: PRICING,
        gallery: GALLERY,
        contact: CONTACT,
        media: { heroImage: { url: 'https://fakeref.supabase.co/storage/v1/object/public/tournament-posters/0123456789abcdef0123456789abcdef.jpg', alt: 'Fake players shaking hands' } },
      },
    });
    expect(seen.map((s) => s.url).sort()).toEqual([
      'https://fakeref.supabase.co/rest/v1/public_gallery_videos?select=video_id,title,label,tournament,year,is_short,featured,position&order=position.asc&limit=121',
      'https://fakeref.supabase.co/rest/v1/public_site_content?select=services,pricing,contact,media&limit=1',
    ]);
    for (const s of seen) expect(s.headers).toEqual({ apikey: 'pk_FAKE', accept: 'application/json', 'accept-profile': 'api' });
    expect(SITE_CONTENT_VIEWS.content.columns).toEqual(['services', 'pricing', 'contact', 'media']);
  });

  it('a part the owner never saved (NULL) falls back to the file wording for that part only; an empty gallery stays empty', async () => {
    const all = await readSiteContent(ENV, fakeFetch([NULLS], []));
    expect(all).toEqual({ source: 'supabase', content: { ...defaultSiteContent, gallery: [], media: { heroImage: null } } });
    const some = await readSiteContent(ENV, fakeFetch([{ ...NULLS, pricing: PRICING }], GALLERY_ROWS));
    expect(some.content.services).toBe(defaultSiteContent.services);
    expect(some.content.contact).toBe(defaultSiteContent.contact);
    expect(some.content.pricing).toEqual(PRICING);
    expect(some.content.gallery).toEqual(GALLERY);
    // a missing column reads as NULL too
    expect((await readSiteContent(ENV, fakeFetch([{}], []))).content.services).toBe(defaultSiteContent.services);
  });

  it('fails the build on a failed read, a non-list or non-JSON answer, a missing row or a non-Supabase address', async () => {
    await expect(readSiteContent(ENV, fakeFetch([], [], { status: 500 }))).rejects.toThrow('HTTP 500');
    await expect(readSiteContent(ENV, fakeFetch({ services: null }, []))).rejects.toThrow('did not return a list');
    await expect(readSiteContent(ENV, fakeFetch([NULLS], [], { raw: '<html>Fake gateway page</html>' }))).rejects.toThrow('did not answer with JSON');
    await expect(readSiteContent(ENV, fakeFetch([], []))).rejects.toThrow('returned no row');
    await expect(readSiteContent({ ...ENV, PUBLIC_SUPABASE_URL: 'https://evil.test' }, never)).rejects.toThrow('not a Supabase project address');
  });

  it('fails the build on stored values the admin could never save (it never shows half-checked content)', async () => {
    const bad = [
      { ...NULLS, services: SERVICES.slice(1) },
      { ...NULLS, services: [{ ...SERVICES[0], title: ' padded' }, ...SERVICES.slice(1)] },
      { ...NULLS, pricing: { ...PRICING, dayChargeMinPaise: '100000' } },
      { ...NULLS, pricing: { ...PRICING, travelPaise: 50000 } },
      { ...NULLS, contact: { ...CONTACT, youtubeUrl: 'javascript:alert(1)' } },
      { ...NULLS, contact: { ...CONTACT, whatsappCommunityUrl: 'https://wa.me/910000000000' } },
      { ...NULLS, media: { heroImage: { path: '../not-a-picture', alt: 'Fake' } } },
      { ...NULLS, media: { heroImage: { path: PHOTO.heroImage.path, alt: '' } } },
    ];
    for (const row of bad) await expect(readSiteContent(ENV, fakeFetch([row], [])), JSON.stringify(row)).rejects.toThrow('problems');
    await expect(readSiteContent(ENV, fakeFetch([NULLS], [{ ...GALLERY_ROWS[0], video_id: 'javascript:x' }]))).rejects.toThrow('problems');
    await expect(readSiteContent(ENV, fakeFetch([NULLS], [GALLERY_ROWS[0], GALLERY_ROWS[0]]))).rejects.toThrow('listed twice');
    await expect(readSiteContent(ENV, fakeFetch([NULLS], [{ ...GALLERY_ROWS[0], label: 'semi' }]))).rejects.toThrow('problems');
    const tooMany = Array.from({ length: 121 }, (_, i) => ({ ...GALLERY_ROWS[0], video_id: `FAKEgal${String(i).padStart(4, '0')}`, position: i }));
    await expect(readSiteContent(ENV, fakeFetch([NULLS], tooMany))).rejects.toThrow('At most 120');
  });

  it('never puts a response body in its error (only the status)', async () => {
    const leaky = (async () => new Response(JSON.stringify({ message: 'FAKE-detail-from-the-server' }), { status: 401 })) as unknown as typeof fetch;
    await expect(readSiteContent(ENV, leaky)).rejects.toThrow(/^site content: reading api\.public_[a-z_]+ failed with HTTP 401$/);
  });

  it('keeps the loader the pages call: no arguments, the same answer for every page of one build', async () => {
    expect(loadSiteContent.length).toBe(0);
    const a = loadSiteContent();
    expect(loadSiteContent()).toBe(a);
    // the test environment has no PS_CONTENT_SOURCE: the file
    expect((await a).source).toBe('file');
  });
});
