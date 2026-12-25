// D-139: POST /api/poster-upload and the lead endpoint's check of the poster reference. Fake services only (tests/leads/helpers.ts).
import { describe, expect, it } from 'vitest';
import { CONSENT } from '../../src/content/consent';
import { POSTER_MAX_BYTES, POSTER_REF, looksLikeJpeg, posterIdOf, publicPosterUrl } from '../../src/lib/contracts/poster';
import { createLeadHandler } from '../../src/lib/leads/handler';
import { POSTER_RATE_RULES, createPosterUploadHandler, verifyPosterRef } from '../../src/lib/leads/poster-upload';
import { parseHmacKey } from '../../src/lib/security/hash';
import { FAKE, createWorld, fakeConfig, leadRequest, makeDeps, readJson, seqRandom, validUuid, NOW } from './helpers';

/** A tiny byte string shaped like a JPEG (start FF D8 FF, end FF D9). */
const jpeg = (size = 64): Uint8Array => {
  const b = new Uint8Array(size).fill(0x11);
  b.set([0xff, 0xd8, 0xff, 0xe0], 0);
  b.set([0xff, 0xd9], size - 2);
  return b;
};

const setup = (env: Record<string, string | undefined> = {}, storageStatus = 200) => {
  const world = createWorld();
  const uploads: Array<{ url: string; headers: Record<string, string>; bytes: number }> = [];
  const fetchStub: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/storage/v1/object/')) {
      const body = init?.body as Blob;
      uploads.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()), bytes: body.size });
      return new Response(JSON.stringify({ Key: 'x' }), { status: storageStatus });
    }
    return world.fetch(input, init);
  };
  const handle = createPosterUploadHandler({ config: fakeConfig(env), fetch: fetchStub, now: () => NOW, randomBytes: seqRandom(), log: () => undefined });
  return { world, uploads, handle };
};

const upload = (bytes: Uint8Array, headers: Record<string, string> = {}, method = 'POST') =>
  new Request(`${FAKE.origin}/api/poster-upload`, {
    method,
    headers: { 'content-type': 'image/jpeg', origin: FAKE.origin, 'x-vercel-forwarded-for': FAKE.ip, ...headers },
    body: method === 'GET' ? undefined : new Blob([bytes as Uint8Array<ArrayBuffer>]),
  });

describe('poster rules', () => {
  it('recognises a JPEG by its first and last bytes', () => {
    expect(looksLikeJpeg(jpeg())).toBe(true);
    expect(looksLikeJpeg(new TextEncoder().encode('<svg onload=alert(1)>'))).toBe(false);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(looksLikeJpeg(png)).toBe(false);
  });

  it('builds a public address only for one of our file names on an https project', () => {
    const name = `${'0a'.repeat(16)}.jpg`;
    expect(publicPosterUrl('https://fakeref.supabase.co/', name)).toBe(`https://fakeref.supabase.co/storage/v1/object/public/tournament-posters/${name}`);
    expect(publicPosterUrl('https://fakeref.supabase.co', '../creatives/logo.jpg')).toBeNull();
    expect(publicPosterUrl('https://fakeref.supabase.co', 'https://example.test/x.jpg')).toBeNull();
    expect(publicPosterUrl('http://fakeref.supabase.co', name)).toBeNull();
    expect(publicPosterUrl(null, name)).toBeNull();
  });
});

describe('POST /api/poster-upload', () => {
  it('stores a JPEG privately under a random name and answers a reference the lead endpoint accepts', async () => {
    const { uploads, handle } = setup();
    const res = await handle(upload(jpeg(2048)));
    expect(res.status).toBe(201);
    const body = await readJson(res);
    expect(body.ok).toBe(true);
    const ref = body.ref as string;
    expect(ref).toMatch(POSTER_REF);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]!.url).toBe(`${FAKE.supabaseUrl}/storage/v1/object/poster-uploads/${posterIdOf(ref)}.jpg`);
    expect(uploads[0]!.headers['content-type']).toBe('image/jpeg');
    expect(uploads[0]!.headers['x-upsert']).toBe('false');
    expect(uploads[0]!.bytes).toBe(2048);
    expect(await verifyPosterRef(parseHmacKey(FAKE.hmacKey), ref)).toBe(true);
    // the answer never carries the storage address or the key
    expect(JSON.stringify(body)).not.toContain('supabase');
  });

  it('refuses what is not a JPEG, too big, from another site, without an Origin, or not a POST', async () => {
    const { uploads, handle } = setup();
    expect((await handle(upload(new TextEncoder().encode('<svg></svg>')))).status).toBe(415);
    expect((await handle(upload(jpeg(), { 'content-type': 'image/svg+xml' }))).status).toBe(415);
    expect((await handle(upload(jpeg(POSTER_MAX_BYTES + 10)))).status).toBe(413);
    expect((await handle(upload(jpeg(), { origin: 'https://evil.example.test' }))).status).toBe(400);
    const noOrigin = new Request(`${FAKE.origin}/api/poster-upload`, { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: new Blob([jpeg() as Uint8Array<ArrayBuffer>]) });
    expect((await handle(noOrigin)).status).toBe(400);
    expect((await handle(upload(jpeg(), {}, 'GET'))).status).toBe(400);
    expect(uploads).toHaveLength(0);
  });

  it('limits uploads per connection', async () => {
    const { uploads, handle } = setup();
    const max = POSTER_RATE_RULES.ip[0]!.max;
    for (let i = 0; i < max; i++) expect((await handle(upload(jpeg()))).status).toBe(201);
    const refused = await handle(upload(jpeg()));
    expect(refused.status).toBe(429);
    expect((await readJson(refused)).message).toMatch(/message us on WhatsApp/);
    expect(uploads).toHaveLength(max);
  });

  it('says it is unavailable when not configured or when Storage refuses', async () => {
    expect((await setup({ HMAC_KEY: undefined }).handle(upload(jpeg()))).status).toBe(503);
    expect((await setup({}, 400).handle(upload(jpeg()))).status).toBe(503);
  });
});

describe('the lead endpoint checks the poster reference', () => {
  const body = (posterUpload: string) => ({
    kind: 'tournament_submission',
    name: 'Anitha R',
    phone: '98765 43210',
    tournamentName: 'Salem Summer Cup',
    startDate: '2026-12-20',
    posterUpload,
    idempotencyKey: validUuid(901),
    token: 'XXXX.DUMMY.TOKEN.XXXX',
    consent: { id: CONSENT.leadNotice.id, version: CONSENT.leadNotice.version },
  });

  it('accepts a reference the upload endpoint signed and stores it with the listing', async () => {
    const { handle: uploadHandle } = setup();
    const ref = (await readJson(await uploadHandle(upload(jpeg())))).ref as string;
    const world = createWorld();
    const res = await createLeadHandler(makeDeps(world).deps)(leadRequest(body(ref)));
    expect(res.status).toBe(201);
    expect((world.leads[0]!.payload as Record<string, unknown>).posterUpload).toBe(ref);
  });

  it('refuses a made-up or altered reference', async () => {
    const world = createWorld();
    const handle = createLeadHandler(makeDeps(world).deps);
    const forged = `${'c'.repeat(32)}.k1.${'d'.repeat(32)}`;
    const res = await handle(leadRequest(body(forged)));
    expect(res.status).toBe(422);
    expect((await readJson(res)).fieldErrors).toEqual({ posterUpload: 'invalid' });
    const badShape = await handle(leadRequest({ ...body('../../etc/passwd'), idempotencyKey: validUuid(902) }));
    expect(badShape.status).toBe(422);
    expect(world.leads).toHaveLength(0);
  });
});
