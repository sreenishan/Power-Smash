import type { APIRoute } from 'astro';
import { env as buildEnv } from '../../../../config/env';
import { createInstanceLimiter, createLiveScoresHandler } from '../../../../lib/live-scores/handler';
import { clientIpFromHeaders } from '../../../../lib/security/client-ip';
import { liveScoresServerOn } from '../../../../lib/live-scores/in-build';
import { getRuntimeEnv } from '../../../../lib/runtime-env';

// GET /api/live-scores/court/<id> (D-131): the live and paused matches of one court, for the OBS overlay and the live courts page.
// The same handler, switches, cache and cost guards as /api/live-scores/<event-id> (src/lib/live-scores/handler.ts); it reads the
// public api view with the PUBLISHABLE key, filtered on court_id. Never the secret key.
export const prerender = false;

const limiter = createInstanceLimiter({ max: 30, windowMs: 60_000, now: () => Date.now() });

const handle: APIRoute = async ({ request, params }) => {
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
    'court',
  );
  return handler(request, params.id);
};

export const GET: APIRoute = handle;
export const HEAD: APIRoute = handle;
export const ALL: APIRoute = handle;
