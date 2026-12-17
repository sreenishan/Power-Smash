// The time and court line under each bracket match (owner request 2026-12-17: "fixtures/draw like this").
import { describe, expect, it } from 'vitest';
import { bracketMatchSummary, bracketWhenWhere } from '../../src/components/competition/helpers';
import { formatMatchSlotIst } from '../../src/lib/dates';

describe('bracketWhenWhere', () => {
  it('India time with weekday and court', () => {
    expect(formatMatchSlotIst('2026-11-07T04:00:00.000Z')).toMatch(/Sat.*7.*Nov.*9:30.*am/i);
    expect(bracketWhenWhere({ startsAt: '2026-11-07T04:00:00.000Z', court: '1' })).toMatch(/9:30 am · Court 1$/);
  });
  it('shows only what is known', () => {
    expect(bracketWhenWhere({ startsAt: null, court: 'Centre court' })).toBe('Centre court');
    expect(bracketWhenWhere({ startsAt: '2026-11-07T04:00:00.000Z', court: null })).not.toContain('Court');
    expect(bracketWhenWhere({ startsAt: 'not a time', court: '  ' })).toBe('');
    expect(bracketWhenWhere({})).toBe('');
  });
  it('the screen-reader sentence carries it too, and a protected player stays unnamed', () => {
    const s = bracketMatchSummary({
      id: 'm1',
      a: { kind: 'entry', players: [{ name: 'Demo Player A', protected: false }] },
      b: { kind: 'entry', players: [{ name: 'Hidden Name', protected: true }] },
      status: 'scheduled',
      startsAt: '2026-11-07T04:00:00.000Z',
      court: '2',
    });
    expect(s).toContain('Court 2');
    expect(s).toContain('Protected player');
    expect(s).not.toContain('Hidden Name');
  });
});
