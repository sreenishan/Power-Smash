import type { APIRoute } from 'astro';
import { site } from '../../content/site';
import { createPosterUploadHandler } from '../../lib/leads/poster-upload';
import { getLeadConfig } from '../../lib/runtime-env';

// On-demand serverless endpoint (D-139): an organizer's poster picture, stored privately until the owner approves the listing.
// Thin wrapper; all logic is in src/lib/leads/poster-upload.ts.
export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const config = await getLeadConfig({ replyWindow: site.replyTimePromise });
  const handler = createPosterUploadHandler({
    config,
    fetch: globalThis.fetch.bind(globalThis),
    now: () => new Date(),
    randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
  });
  return handler(request);
};

export const ALL: APIRoute = () =>
  new Response(JSON.stringify({ ok: false, code: 'invalid', message: 'Use POST.' }), {
    status: 405,
    headers: { 'content-type': 'application/json; charset=utf-8', allow: 'POST', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' },
  });
