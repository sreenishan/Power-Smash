// D-143: changing a draft draw by hand: swap two entries, or move one into a bye.
import { describe, expect, it } from 'vitest';
import { swapDrawPlaces } from '../../src/lib/admin/competition/draw';
import type { CompSlotRow } from '../../src/lib/admin/competition/types';

const ko = (ids: (string | null)[]): CompSlotRow[] => ids.map((entryId, i) => ({ position: i + 1, entryId, group: null }));

describe('swapDrawPlaces (D-143)', () => {
  it('swaps two entries and keeps every other place', () => {
    const r = swapDrawPlaces('knockout', ko(['e1', 'e2', 'e3', null]), 2, 3);
    expect(r.ok && r.slots.map((s) => s.entryId)).toEqual(['e1', 'e3', 'e2', null]);
  });

  it('moves an entry into a bye and leaves its place empty', () => {
    const r = swapDrawPlaces('knockout', ko(['e1', 'e2', 'e3', null]), 1, 4);
    expect(r.ok && r.slots.map((s) => s.entryId)).toEqual([null, 'e2', 'e3', 'e1']);
  });

  it('refuses a first-round match with nobody in it', () => {
    const r = swapDrawPlaces('knockout', ko(['e1', null, 'e3', 'e4', 'e5', 'e6', 'e7', null]), 1, 8);
    expect(r).toEqual({ ok: false, reason: expect.stringContaining('nobody in it') });
  });

  it('refuses the same place twice, an unknown place and two empty places', () => {
    expect(swapDrawPlaces('knockout', ko(['e1', 'e2']), 1, 1).ok).toBe(false);
    expect(swapDrawPlaces('knockout', ko(['e1', 'e2']), 1, 9).ok).toBe(false);
    expect(swapDrawPlaces('knockout', ko(['e1', null, 'e3', null]), 2, 4).ok).toBe(false);
  });

  it('moves entries between groups and keeps each place in its group', () => {
    const slots: CompSlotRow[] = [
      { position: 1, entryId: 'a1', group: 'A' }, { position: 2, entryId: 'a2', group: 'A' }, { position: 3, entryId: 'a3', group: 'A' },
      { position: 4, entryId: 'b1', group: 'B' }, { position: 5, entryId: 'b2', group: 'B' }, { position: 6, entryId: 'b3', group: 'B' },
    ];
    const r = swapDrawPlaces('groups_knockout', slots, 3, 4);
    expect(r.ok && r.slots.map((s) => `${s.group}:${s.entryId}`)).toEqual(['A:a1', 'A:a2', 'A:b1', 'B:a3', 'B:b2', 'B:b3']);
  });

  it('round robin: swapping changes the order only', () => {
    const r = swapDrawPlaces('round_robin', ko(['e1', 'e2', 'e3']), 1, 3);
    expect(r.ok && r.slots.map((s) => s.entryId)).toEqual(['e3', 'e2', 'e1']);
  });
});
