import type { APIRoute } from 'astro';
import { env as buildEnv } from '../../../config/env';
import { createInstanceLimiter, createLiveScoresHandler } from '../../../lib/live-scores/handler';
import { clientIpFromHeaders } from '../../../lib/security/client-ip';
import { liveScoresServerOn } from '../../../lib/live-scores/in-build';
import { getRuntimeEnv } from '../../../lib/runtime-env';

// GET /api/live-scores/now (D-131): every live and paused match (at most 100), for the live courts page /scores/.
// The same handler, switches, cache and cost guards as /api/live-scores/<event-id> (src/lib/live-scores/handler.ts); it reads the
// public api view with the PUBLISHABLE key, unfiltered (the view lists only public live matches). Never the secret key.
export const prerender = false;

const limiter = createInstanceLimiter({ max: 30, windowMs: 60_000, now: () => Date.now() });

const handle: APIRoute = async ({ request }) => {
  const rt = await getRuntimeEnv();
  const handler = createLiveScoresHandler(
    {
      enabled: liveScoresServerOn(rt as unknown as Readonly<Record<string, unknown>>),
      supabaseUrl: rt.SUPABASE_URL ?? rt.PUBLIC_SUPABASE_URL ?? buildEnv.supabaseUrl,
      publishableKey: buildEnv.supabasePublishableKey,
      allowLocalUrl: rt.SUPABASE_ALLOW_LOCAL_URL === 'true',
      fetch: globalThis.fetch.bind(globalThis),
      now: () => new Date(),
      allow: (req) => limiter(clientIpFromHeaders(req.headers) ?? 'unknown'),
    },
    'all',
  );
  return handler(request, undefined);
};

export const GET: APIRoute = handle;
export const HEAD: APIRoute = handle;
export const ALL: APIRoute = handle;
