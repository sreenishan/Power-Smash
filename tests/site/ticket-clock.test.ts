// The tickets stay true between two deploys (D-174). Fictional data only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { TournamentRecord } from '../../src/content/tournaments';
import { tournamentPhase } from '../../src/content/tournaments';
import { countdownWords, ticketPhase } from '../../src/lib/ticket-clock';
import { tournamentTicket } from '../../src/lib/tournament-ticket';

const rec = (over: Partial<TournamentRecord> = {}): TournamentRecord => ({
  slug: 'sample-open-2026', name: 'Sample Open', startDate: '2026-12-26', endDate: '2026-12-27', venue: 'Demo Hall', city: 'Mockpet', district: 'Mockpet', level: null, categories: [],
  organizerName: null, description: null, status: 'scheduled', coveredByPowerSmash: false, showContact: false, contact: null, ...over,
});
const DAYS = ['2026-11-01', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];

describe('ticketPhase and countdownWords', () => {
  it('says the same in the browser as the build does, on every day', () => {
    for (const today of DAYS) {
      for (const t of [rec(), rec({ endDate: null }), rec({ status: 'completed' })]) {
        const phase = ticketPhase(t.startDate, t.endDate, t.status === 'completed', today);
        expect(phase).toBe(tournamentPhase(t, today));
        expect(countdownWords(t.startDate, phase, today)).toBe(tournamentTicket(t, null, today).countdown);
      }
    }
  });
  it('goes from a countdown to nothing once the last day has passed', () => {
    const words = DAYS.map((d) => countdownWords('2026-12-26', ticketPhase('2026-12-26', '2026-12-27', false, d), d));
    expect(words).toEqual([null, 'In 2 days', 'Tomorrow', 'Happening now', 'Happening now', null]);
  });
});

describe('the last day of the Register button', () => {
  const extras = (registrationDeadline: string | null) => ({ entryText: null, drawsHref: null, liveHref: null, registrationDeadline });
  it('is the last day to register, never later than the day before the start', () => {
    expect(tournamentTicket(rec(), null, '2026-12-20').registerLast).toBe('2026-12-25');
    expect(tournamentTicket(rec(), null, '2026-12-20', extras('2026-12-22')).registerLast).toBe('2026-12-22');
    expect(tournamentTicket(rec(), null, '2026-12-20', extras('2026-12-31')).registerLast).toBe('2026-12-25');
  });
  it('is not given when registration cannot be open', () => {
    expect(tournamentTicket(rec(), null, '2026-12-26').registerLast).toBeNull();
    expect(tournamentTicket(rec({ status: 'cancelled' }), null, '2026-12-20').registerLast).toBeNull();
  });
});

describe('the pages that show tickets', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('bring them to today, and the list before its filters', () => {
    expect(read('src/pages/index.astro')).toContain('refreshUpcomingTeaser();');
    const list = read('src/pages/tournaments/index.astro');
    expect(list.indexOf('refreshTournamentList();')).toBeGreaterThan(0);
    expect(list.indexOf('refreshTournamentList();')).toBeLessThan(list.indexOf('initTournamentFilters();'));
  });
});
