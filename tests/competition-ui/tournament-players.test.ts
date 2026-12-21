// D-152: the players list of a tournament names confirmed adults only (fictional names).
import { describe, expect, it } from 'vitest';
import { tournamentPlayers } from '../../src/components/competition/helpers';

describe('tournamentPlayers (D-152)', () => {
  it('lists named players A to Z with their events, and leaves protected players and junior events out', () => {
    const r = tournamentPlayers([
      { title: "Men's doubles", path: '/c/t/md/', junior: false, entries: [{ id: 'e1', players: [{ name: 'Zia Fake', protected: false }, { name: 'Hidden Kid', protected: true }] }] },
      { title: "Men's singles", path: '/c/t/ms/', junior: false, entries: [{ id: 'e2', players: [{ name: 'Zia Fake', protected: false }] }, { id: 'e3', players: [{ name: 'Arun Mock', protected: false }] }, { id: 'e4', players: [{ name: 'No Flag' }] }] },
      { title: "Boys' singles", path: '/c/t/bs/', junior: true, entries: [{ id: 'e5', players: [{ name: 'Junior Fake', protected: false }] }] },
    ]);
    expect(r.players).toEqual([
      { name: 'Arun Mock', events: [{ title: "Men's singles", path: '/c/t/ms/' }] },
      { name: 'Zia Fake', events: [{ title: "Men's doubles", path: '/c/t/md/' }, { title: "Men's singles", path: '/c/t/ms/' }] },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/Hidden Kid|Junior Fake|No Flag/);
    expect(r.someProtected).toBe(true);
  });
});
