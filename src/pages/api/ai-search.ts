// /api/ai-search: AI-powered archive search (POST).
// Body: { q: string }  Response: { ok: true, answer: string|null, sources: SearchHit[], degraded: boolean }
// When GROQ_API_KEY is absent, `answer` is null and `degraded` is true; sources are still returned.
import type { APIRoute } from 'astro';

import { runAiSearch, sanitiseQuery } from '../../lib/ai-search';
import { loadPublicArchive } from '../../lib/archive/model';
import { getRuntimeEnv } from '../../lib/runtime-env';
import { AI_BODY_MAX, aiOriginAllowed, createAiLimiter } from '../../lib/ai-search-guard';
import { clientIpFromHeaders } from '../../lib/security/client-ip';

const limiter = createAiLimiter();

export const prerender = false;

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });

export const POST: APIRoute = async ({ request }) => {
  // D-147: this endpoint spends the Groq quota, so only this site's pages may call it, a little at a time, with a small body
  if (!aiOriginAllowed(request)) return json({ ok: false, code: 'origin', message: 'Use the search page.' }, 403);
  if (!limiter.allow(clientIpFromHeaders(request.headers), Date.now())) return json({ ok: false, code: 'rate_limited', message: 'Too many searches. Wait a minute and try again.' }, 429);
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > AI_BODY_MAX) return json({ ok: false, code: 'too_large', message: 'The question is too long.' }, 413);
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > AI_BODY_MAX) return json({ ok: false, code: 'too_large', message: 'The question is too long.' }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, code: 'invalid_json', message: 'Request body must be JSON.' }, 400);
  }

  const q = sanitiseQuery((body as Record<string, unknown>)?.q);
  if (!q) return json({ ok: false, code: 'validation', message: 'q must be 2–300 characters.' }, 422);

  const [archive, env] = await Promise.all([loadPublicArchive(), getRuntimeEnv()]);
  const result = await runAiSearch(q, archive, env.GROQ_API_KEY);
  return json({ ok: true, ...result }, 200);
};

export const ALL: APIRoute = () =>
  json({ ok: false, code: 'method', message: 'Use POST.' }, 405);
