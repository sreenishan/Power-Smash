// D-147: the AI search endpoint takes same-origin calls only, a little at a time.
import { describe, expect, it } from 'vitest';
import { aiOriginAllowed, createAiLimiter } from '../../src/lib/ai-search-guard';

describe('ai-search guard (D-147)', () => {
  it('needs the same origin', () => {
    const r = (origin?: string) => new Request('https://example.test/api/ai-search', { method: 'POST', headers: origin ? { origin } : {} });
    expect(aiOriginAllowed(r('https://example.test'))).toBe(true);
    expect(aiOriginAllowed(r('https://evil.test'))).toBe(false);
    expect(aiOriginAllowed(r())).toBe(false);
  });
  it('limits per address per minute and in all per hour', () => {
    const l = createAiLimiter(2, 3);
    expect([l.allow('a', 0), l.allow('a', 1), l.allow('a', 2)]).toEqual([true, true, false]);
    expect(l.allow('a', 61_000)).toBe(true);
    expect(l.allow('b', 61_001)).toBe(false); // 3 an hour in all
    expect(l.allow('b', 3_700_000)).toBe(true);
  });
});
