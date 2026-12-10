// AI-powered archive search using GROQ.
// Pure functions are exported for tests; the endpoint (src/pages/api/ai-search.ts) wires them together.
// When GROQ_API_KEY is absent the response degrades gracefully: sources are returned, answer is null.
import Groq from 'groq-sdk';

import type { PublicArchive } from './archive/model';
import {
  buildMatchIndex,
  buildSearchIndex,
  filterMatches,
  searchIndex,
  type MatchItem,
  type SearchHit,
} from './archive/search';

export const AI_SEARCH_MAX_QUERY = 300;
export const AI_SEARCH_MODEL = 'llama-3.1-8b-instant';

const SYSTEM_PROMPT = `You are a search assistant for Power Smash, a Tamil Nadu badminton media brand (~88K YouTube subscribers).
Answer questions about matches, players and tournaments using ONLY the archive data provided below.
If the data does not contain enough to answer, say so briefly (e.g. "The archive doesn't have that information yet.").
Keep answers under 80 words. Use names and dates from the data only. Never invent results or statistics.`;

/** Strips control characters and trims. Returns null when too short or not a string. */
export function sanitiseQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const q = raw.replace(/[\x00-\x08\x0b-\x1f\x7f]+/g, ' ').trim().slice(0, AI_SEARCH_MAX_QUERY);
  return q.length >= 2 ? q : null;
}

export interface AiSearchContext {
  players: SearchHit[];
  tournaments: SearchHit[];
  matches: MatchItem[];
}

/** Run the existing keyword search against both the player/tournament index and the match index. */
export function buildAiContext(archive: PublicArchive, query: string): AiSearchContext {
  const idx = buildSearchIndex(archive);
  const hits = searchIndex(idx, query, 5);
  const matchIdx = buildMatchIndex(archive);
  const matches = filterMatches(matchIdx.items, { q: query }).slice(0, 10);
  return {
    players: hits.filter((h) => h.kind === 'player'),
    tournaments: hits.filter((h) => h.kind === 'tournament'),
    matches,
  };
}

/** Format the archive context as a compact string the LLM can read. */
export function contextToString(ctx: AiSearchContext): string {
  const lines: string[] = [];
  if (ctx.players.length > 0) lines.push('Players: ' + ctx.players.map((p) => p.name).join(', '));
  if (ctx.tournaments.length > 0)
    lines.push(
      'Tournaments: ' +
        ctx.tournaments.map((t) => `${t.name}${t.detail ? ` (${t.detail})` : ''}`).join('; '),
    );
  if (ctx.matches.length > 0) {
    lines.push('Matches:');
    for (const m of ctx.matches)
      lines.push(`  - "${m.t}" on ${m.d}${m.n ? ` [${m.n}]` : ''}${m.c ? ` ${m.c}` : ''}`);
  }
  return lines.join('\n') || 'No matching archive data found.';
}

/** Callable that asks GROQ and returns the answer text. Injectable for tests. */
export type GroqCaller = (key: string, query: string, context: string) => Promise<string>;

/** The real GROQ call. Never invoked when the key is absent. */
export async function callGroq(key: string, query: string, context: string): Promise<string> {
  const client = new Groq({ apiKey: key });
  const completion = await client.chat.completions.create({
    model: AI_SEARCH_MODEL,
    max_tokens: 300,
    temperature: 0.1,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Archive:\n${context}\n\nQuestion: ${query}` },
    ],
  });
  return (completion.choices[0]?.message?.content ?? '').trim();
}

export interface AiSearchResult {
  /** LLM-generated answer, or null when degraded (no key or error). */
  answer: string | null;
  /** Players and tournaments matching the query — always present, even when degraded. */
  sources: SearchHit[];
  /** True when GROQ was not called (missing key or unexpected error). */
  degraded: boolean;
}

/** Main function. Builds context, optionally calls GROQ, returns the result. */
export async function runAiSearch(
  query: string,
  archive: PublicArchive,
  groqKey: string | undefined,
  caller: GroqCaller = callGroq,
): Promise<AiSearchResult> {
  const ctx = buildAiContext(archive, query);
  const sources = [...ctx.players, ...ctx.tournaments];

  if (!groqKey) return { answer: null, sources, degraded: true };

  const contextStr = contextToString(ctx);
  try {
    const answer = await caller(groqKey, query, contextStr);
    return { answer: answer || null, sources, degraded: false };
  } catch {
    return { answer: null, sources, degraded: true };
  }
}
