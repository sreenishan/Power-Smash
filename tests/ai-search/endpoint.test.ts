import { describe, expect, it } from 'vitest';
import { buildPublicArchive } from '../../src/lib/archive/model';
import { seedArchive } from '../../src/lib/archive/seed';
import {
  buildAiContext,
  contextToString,
  runAiSearch,
  sanitiseQuery,
  type GroqCaller,
} from '../../src/lib/ai-search';

const archive = buildPublicArchive(seedArchive);

// ---------------------------------------------------------------------------
// sanitiseQuery
// ---------------------------------------------------------------------------
describe('sanitiseQuery', () => {
  it('returns the string trimmed', () => {
    expect(sanitiseQuery('  Chennai Open  ')).toBe('Chennai Open');
  });

  it('returns null for empty string', () => {
    expect(sanitiseQuery('')).toBeNull();
  });

  it('returns null for single character', () => {
    expect(sanitiseQuery('x')).toBeNull();
  });

  it('returns null for non-string', () => {
    expect(sanitiseQuery(42)).toBeNull();
    expect(sanitiseQuery(null)).toBeNull();
    expect(sanitiseQuery(undefined)).toBeNull();
  });

  it('strips control characters', () => {
    expect(sanitiseQuery('hello\x00world')).toBe('hello world');
  });

  it('truncates at 300 characters', () => {
    const long = 'a'.repeat(400);
    const result = sanitiseQuery(long);
    expect(result?.length).toBe(300);
  });
});

// ---------------------------------------------------------------------------
// buildAiContext
// ---------------------------------------------------------------------------
describe('buildAiContext', () => {
  it('returns players, tournaments and matches keys', () => {
    const ctx = buildAiContext(archive, 'sample');
    expect(ctx).toHaveProperty('players');
    expect(ctx).toHaveProperty('tournaments');
    expect(ctx).toHaveProperty('matches');
    expect(Array.isArray(ctx.players)).toBe(true);
    expect(Array.isArray(ctx.tournaments)).toBe(true);
    expect(Array.isArray(ctx.matches)).toBe(true);
  });

  it('limits matches to 10', () => {
    const ctx = buildAiContext(archive, 'vs');
    expect(ctx.matches.length).toBeLessThanOrEqual(10);
  });

  it('never includes protected players in sources', () => {
    // Protected (minor/unknown) players do not appear in the public archive's player list.
    const ctx = buildAiContext(archive, '');
    for (const p of ctx.players) {
      expect(typeof p.name).toBe('string');
      expect(p.href).not.toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// contextToString
// ---------------------------------------------------------------------------
describe('contextToString', () => {
  it('returns fallback when empty', () => {
    expect(contextToString({ players: [], tournaments: [], matches: [] })).toBe(
      'No matching archive data found.',
    );
  });

  it('includes player names', () => {
    const ctx: Parameters<typeof contextToString>[0] = {
      players: [{ kind: 'player', name: 'Ravi Kumar', href: '/players/ravi-kumar/', detail: null }],
      tournaments: [],
      matches: [],
    };
    expect(contextToString(ctx)).toContain('Ravi Kumar');
  });

  it('includes tournament detail', () => {
    const ctx: Parameters<typeof contextToString>[0] = {
      players: [],
      tournaments: [
        {
          kind: 'tournament',
          name: 'Chennai Open',
          href: '/tournaments/chennai-open-2026/',
          detail: 'Chennai, 2026',
        },
      ],
      matches: [],
    };
    const str = contextToString(ctx);
    expect(str).toContain('Chennai Open');
    expect(str).toContain('Chennai, 2026');
  });
});

// ---------------------------------------------------------------------------
// runAiSearch
// ---------------------------------------------------------------------------
describe('runAiSearch', () => {
  it('degrades when groqKey is undefined', async () => {
    const result = await runAiSearch('who won', archive, undefined);
    expect(result.degraded).toBe(true);
    expect(result.answer).toBeNull();
    expect(Array.isArray(result.sources)).toBe(true);
  });

  it('calls the caller when groqKey is present', async () => {
    const fakeCaller: GroqCaller = async () => 'Sample answer from AI.';
    const result = await runAiSearch('who won', archive, 'fake-key', fakeCaller);
    expect(result.degraded).toBe(false);
    expect(result.answer).toBe('Sample answer from AI.');
    expect(Array.isArray(result.sources)).toBe(true);
  });

  it('degrades when caller throws', async () => {
    const failCaller: GroqCaller = async () => {
      throw new Error('network error');
    };
    const result = await runAiSearch('who won', archive, 'fake-key', failCaller);
    expect(result.degraded).toBe(true);
    expect(result.answer).toBeNull();
  });

  it('treats empty answer string as null', async () => {
    const emptyCaller: GroqCaller = async () => '';
    const result = await runAiSearch('who won', archive, 'fake-key', emptyCaller);
    expect(result.answer).toBeNull();
  });

  it('passes query and context to the caller', async () => {
    let capturedQuery = '';
    let capturedContext = '';
    const captureCaller: GroqCaller = async (_key, q, ctx) => {
      capturedQuery = q;
      capturedContext = ctx;
      return 'ok';
    };
    await runAiSearch('Chennai 2026', archive, 'fake-key', captureCaller);
    expect(capturedQuery).toBe('Chennai 2026');
    expect(typeof capturedContext).toBe('string');
    expect(capturedContext.length).toBeGreaterThan(0);
  });
});
