// /api/ai-search: AI-powered archive search (POST).
// Body: { q: string }  Response: { ok: true, answer: string|null, sources: SearchHit[], degraded: boolean }
// When GROQ_API_KEY is absent, `answer` is null and `degraded` is true; sources are still returned.
import type { APIRoute } from 'astro';

import { runAiSearch, sanitiseQuery } from '../../lib/ai-search';
import { loadPublicArchive } from '../../lib/archive/model';
import { getRuntimeEnv } from '../../lib/runtime-env';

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
  let body: unknown;
  try {
    body = await request.json();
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
