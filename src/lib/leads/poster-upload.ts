// POST /api/poster-upload (D-139): an organizer's poster, before the listing form is sent. The browser has already redrawn the
// picture as a JPEG (src/components/forms/PosterField.tsx); this checks it again and stores it PRIVATELY.
//
//  1. POST only, from this site (an Origin header is required and must be ours), Content-Type image/jpeg.
//  2. At most POSTER_MAX_BYTES, enforced while reading; the bytes must start and end like a JPEG.
//  3. Limits: POSTER_RATE_RULES per connection (salted IP pseudonym, like the lead endpoint) and a global daily cap, so the free
//     Storage space cannot be filled.
//  4. Stored with the service role in the private bucket under a random name (no visitor text in the path, never overwritten).
//  5. Answer `{ ok: true, ref }`: the id plus an HMAC signature; the lead endpoint accepts only a reference it can verify.
//
// Nothing here is shown to anyone: the owner sees the picture in the Inbox through a short-lived signed link, and visitors see it
// only after Approve copies it to the public bucket. Uploads whose listing is never sent stay private (housekeeping later).
import { POSTER_MAX_BYTES, POSTER_UPLOAD_BUCKET, POSTER_REF, looksLikeJpeg, posterFileOf } from '../contracts/poster';
import { readBytesCapped } from '../security/body';
import { clientIpFromHeaders } from '../security/client-ip';
import { normaliseIp, parseHmacKey, pseudonym, randomHex, type ParsedHmacKey } from '../security/hash';
import { checkAndRecord, createSupabaseRateStore, type RateRule, type RateStore } from '../security/ratelimit';
import { createSupabaseRest } from '../supabase/rest';
import type { LeadHandlerConfig } from './config';
import { sameOriginAllowed } from './handler';

/** Engineering defaults: a person sends one listing with one poster, maybe a second try; carrier-grade NAT shares addresses. */
export const POSTER_RATE_RULES = {
  ip: [
    { bucket: 'poster_ip', windowSec: 3600, max: 6 },
    { bucket: 'poster_ip', windowSec: 86_400, max: 15 },
  ],
  all: [{ bucket: 'poster_all', windowSec: 86_400, max: 150 }],
} as const satisfies Record<string, readonly RateRule[]>;

export type PosterUploadCode = 'invalid' | 'too_large' | 'not_a_picture' | 'rate_limited' | 'unavailable';

export const POSTER_UPLOAD_MESSAGES: Record<PosterUploadCode, string> = {
  invalid: 'That upload did not work. Please choose the picture again.',
  too_large: 'That picture is too big. Please choose a smaller one.',
  not_a_picture: 'That file is not a picture we can use. Please choose a JPG, PNG or WebP picture.',
  rate_limited: 'Too many pictures from this connection. Please wait a while and try again, or send the form without a poster.',
  unavailable: 'Poster upload is not working right now. Please send the form without a poster; you can send the poster on WhatsApp.',
};

const STATUS: Record<PosterUploadCode, number> = { invalid: 400, too_large: 413, not_a_picture: 415, rate_limited: 429, unavailable: 503 };

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
} as const;

export interface PosterUploadDeps {
  config: LeadHandlerConfig;
  fetch: typeof fetch;
  now: () => Date;
  randomBytes: (n: number) => Uint8Array;
  log?: (entry: Record<string, unknown>) => void;
}

/** The signature part of a reference for this id. */
const signatureFor = (key: ParsedHmacKey, id: string): Promise<string> => pseudonym(key, 'poster', id);

/** True when `ref` is a poster reference this server signed (with the current key). */
export async function verifyPosterRef(key: ParsedHmacKey | null, ref: string): Promise<boolean> {
  const m = POSTER_REF.exec(ref);
  if (!key || !m) return false;
  const expected = await signatureFor(key, m[1] as string);
  if (expected.length !== (m[2] as string).length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (m[2] as string).charCodeAt(i);
  return diff === 0;
}

export function createPosterUploadHandler(deps: PosterUploadDeps) {
  const { config } = deps;
  const log = deps.log ?? ((e: Record<string, unknown>) => console.log(JSON.stringify(e)));
  const hmac = parseHmacKey(config.hmacKey);
  const db =
    config.supabaseUrl && config.supabaseSecretKey
      ? createSupabaseRest({ url: config.supabaseUrl, secretKey: config.supabaseSecretKey, fetch: deps.fetch, allowLocalUrl: config.supabaseAllowLocalUrl })
      : null;
  const rateStore: RateStore | null = db ? createSupabaseRateStore(db) : null;

  const fail = (code: PosterUploadCode, detail: string, retryAfterSec?: number): Response => {
    log({ evt: 'poster_upload', outcome: 'error', code, detail });
    const body: Record<string, unknown> = { ok: false, code, message: POSTER_UPLOAD_MESSAGES[code] };
    if (retryAfterSec !== undefined) body.retryAfterSec = retryAfterSec;
    return new Response(JSON.stringify(body), { status: STATUS[code], headers: { ...HEADERS, ...(retryAfterSec !== undefined ? { 'retry-after': String(retryAfterSec) } : {}) } });
  };

  return async function handlePosterUpload(request: Request): Promise<Response> {
    try {
      if (request.method !== 'POST') return fail('invalid', 'method');
      // a browser always sends Origin on a POST from a page; a missing one is not a visitor of this site
      if (!request.headers.get('origin') || !sameOriginAllowed(request, config)) return fail('invalid', 'origin');
      if ((request.headers.get('content-type') ?? '').toLowerCase().split(';')[0]?.trim() !== 'image/jpeg') return fail('not_a_picture', 'content_type');
      if (!db || !rateStore || !hmac || !config.supabaseUrl || !config.supabaseSecretKey) return fail('unavailable', 'unconfigured');

      const body = await readBytesCapped(request, POSTER_MAX_BYTES);
      if (!body.ok) return fail(body.tooLarge ? 'too_large' : 'invalid', body.tooLarge ? 'too_large' : 'read');
      if (!looksLikeJpeg(body.bytes)) return fail('not_a_picture', 'magic');

      const now = deps.now();
      const ipHash = await pseudonym(hmac, 'ip', normaliseIp(clientIpFromHeaders(request.headers)));
      const perIp = await checkAndRecord(rateStore, POSTER_RATE_RULES.ip, ipHash, now);
      if (!perIp.allowed) return fail('rate_limited', 'ip', perIp.retryAfterSec);
      const all = await checkAndRecord(rateStore, POSTER_RATE_RULES.all, 'all', now);
      if (!all.allowed) return fail('rate_limited', 'all', all.retryAfterSec);

      const id = randomHex(deps.randomBytes, 16);
      const origin = new URL(config.supabaseUrl).origin;
      const res = await deps.fetch(`${origin}/storage/v1/object/${POSTER_UPLOAD_BUCKET}/${posterFileOf(id)}`, {
        method: 'POST',
        headers: { apikey: config.supabaseSecretKey, authorization: `Bearer ${config.supabaseSecretKey}`, 'content-type': 'image/jpeg', 'x-upsert': 'false', 'cache-control': 'no-store' },
        body: new Blob([body.bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
      });
      if (!res.ok) return fail('unavailable', `storage_${res.status}`);

      const ref = `${id}.${await signatureFor(hmac, id)}`;
      log({ evt: 'poster_upload', outcome: 'ok', bytes: body.bytes.length });
      return new Response(JSON.stringify({ ok: true, ref }), { status: 201, headers: HEADERS });
    } catch {
      return fail('unavailable', 'exception');
    }
  };
}
