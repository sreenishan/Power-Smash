// Organizer poster upload (D-139, migration 0030). One place for the rules the form, POST /api/poster-upload, the lead endpoint,
// the admin and the public pages share. PURE: no DOM, no Node.
//
// The flow: the browser re-draws the chosen picture as a JPEG of at most POSTER_MAX_SIDE pixels (this also drops hidden data such as
// GPS position), POSTs the bytes to /api/poster-upload, which checks them and stores them in the PRIVATE bucket `poster-uploads`
// under a random name, and answers a signed reference. The form sends that reference with the enquiry; the lead endpoint accepts
// only a reference it signed. On Approve the admin copies the file to the PUBLIC bucket `tournament-posters` and sets
// tournaments.poster_path; only then can a visitor see it.

/** Private: uploads waiting for the owner. Never served to visitors. */
export const POSTER_UPLOAD_BUCKET = 'poster-uploads';
/** Public: posters of approved tournaments (read through the public Storage URL). */
export const POSTER_PUBLIC_BUCKET = 'tournament-posters';

/** Largest JPEG the server accepts (after the browser has shrunk it). The buckets carry the same limit. */
export const POSTER_MAX_BYTES = 1_500_000;
/** Longest side, in pixels, the browser draws the poster at. */
export const POSTER_MAX_SIDE = 1600;
/** Largest picture file the browser will try to read before shrinking (a phone photo is 2 to 12 MB). */
export const POSTER_MAX_SOURCE_BYTES = 25_000_000;
/** The picture types the file picker offers. iPhones turn HEIC photos into JPEG when a page asks for these. */
export const POSTER_ACCEPT = 'image/jpeg,image/png,image/webp';

/** A stored poster's name: 32 random hex characters and `.jpg`. Anything else is never used as a path. */
export const POSTER_FILE = /^[0-9a-f]{32}\.jpg$/;
/** The reference the form sends: `<32 hex id>.<key id>.<32 hex signature>` (the signature is pseudonym(hmac, 'poster', id)). */
export const POSTER_REF = /^([0-9a-f]{32})\.([A-Za-z0-9_-]{1,16}\.[0-9a-f]{32})$/;

/** The id inside a reference, or null when the reference has the wrong shape. Says nothing about the signature. */
export function posterIdOf(ref: string | null | undefined): string | null {
  const m = typeof ref === 'string' ? POSTER_REF.exec(ref) : null;
  return m ? (m[1] as string) : null;
}

/** The stored file name of a poster id. */
export const posterFileOf = (id: string): string => `${id}.jpg`;

/** True when the bytes start like a JPEG (FF D8 FF) and end like one (FF D9). Cheap, not a full decode. */
export function looksLikeJpeg(bytes: Uint8Array): boolean {
  const n = bytes.length;
  return n > 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff && bytes[n - 2] === 0xff && bytes[n - 1] === 0xd9;
}

/** The public address of an approved tournament's poster, or null when the stored path is not one of ours (fail closed). */
export function publicPosterUrl(supabaseUrl: string | null | undefined, path: string | null | undefined): string | null {
  if (!supabaseUrl || !path || !POSTER_FILE.test(path)) return null;
  let origin: string;
  try {
    const u = new URL(supabaseUrl);
    if (u.protocol !== 'https:') return null;
    origin = u.origin;
  } catch {
    return null;
  }
  return `${origin}/storage/v1/object/public/${POSTER_PUBLIC_BUCKET}/${path}`;
}
