// The entry fee of each event (D-170, migration 0039): in words, on the page model, on a tournament's card, and what the view may hold.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eventFeeText, everyEventHasFee, tournamentFeeText, validFee } from '../../src/lib/competition/public/fees';
import { buildCompetitionSite } from '../../src/lib/competition/public/model';
import { EVENT_FEE_COLUMNS } from '../../src/lib/competition/public/provider';
import { seedCompetitionData } from '../../src/lib/competition/public/seed';
import { checkMigration } from '../supabase/migration-rules';

const ev = (category: string, feePaise: number | null) => ({ category, feePaise });

describe('fees in words', () => {
  it('singles per player, doubles per pair, Indian grouping, paise only when there are some', () => {
    expect(eventFeeText('MS', 80_000)).toBe('\u20b9800 per player');
    expect(eventFeeText('BS', 30_000)).toBe('\u20b9300 per player');
    for (const c of ['MD', 'WD', 'XD', 'BD', 'GD']) expect(eventFeeText(c, 120_000), c).toBe('\u20b91,200 per pair');
    expect(eventFeeText('MS', 10_050)).toBe('\u20b9100.50 per player');
    expect(eventFeeText('MS', null)).toBeNull();
  });
  it('only a whole number of paise the database allows is a fee', () => {
    expect([1, 80_000, 100_000_000].every(validFee)).toBe(true);
    for (const v of [0, -1, 1.5, 100_000_001, NaN, '80000', null, undefined]) expect(validFee(v), String(v)).toBe(false);
  });
  it('a tournament: one fee, a range, or nothing while an event has none', () => {
    expect(tournamentFeeText([ev('MS', 80_000), ev('WS', 80_000)])).toBe('\u20b9800 per player');
    expect(tournamentFeeText([ev('MS', 80_000), ev('MD', 80_000)])).toBe('\u20b9800');
    expect(tournamentFeeText([ev('MS', 50_000), ev('MD', 120_000), ev('XD', 80_000)])).toBe('\u20b9500 to \u20b91,200');
    expect(tournamentFeeText([ev('MS', 50_000), ev('MD', null)])).toBeNull();
    expect(tournamentFeeText([])).toBeNull();
    expect(everyEventHasFee([ev('MS', 1), { category: 'MD' }])).toBe(false);
  });
});

describe('the page model', () => {
  const events = (fees: readonly unknown[]) =>
    new Map(buildCompetitionSite({ ...seedCompetitionData(), eventFees: fees as never }, { source: 'seed' }).tournaments.flatMap((t) => t.events).map((e) => [e.id, e.feeText]));
  it('gives each event its own fee, and none to an event without one', () => {
    const m = events(seedCompetitionData().eventFees ?? []);
    expect([m.get('ce-nms'), m.get('ce-nmd'), m.get('ce-xd')]).toEqual(['\u20b9500 per player', '\u20b91,200 per pair', null]);
  });
  it('a broken amount or an unknown event shows nothing', () => {
    const m = events([{ event_id: 'ce-ms', entry_fee_paise: 0 }, { event_id: 'ce-nms', entry_fee_paise: '500' }, { event_id: 'nobody', entry_fee_paise: 500 }]);
    expect([...m.values()].every((v) => v === null)).toBe(true);
  });
});

describe('migration 0039', () => {
  const sql = readFileSync('supabase/migrations/0039_public_event_fees.sql', 'utf8').replace(/\r\n/g, '\n');
  it('is one read-only view of public events with the columns the build reads', () => {
    expect(checkMigration(sql).problems).toEqual([]);
    const code = sql.replace(/--.*$/gm, '');
    expect(code.match(/\bcreate\b/g)).toHaveLength(1);
    expect(code).toMatch(/create view api\.public_competition_event_fees with \(security_barrier = true\) as\s+select\s+e\.id as event_id,\s+e\.entry_fee_paise\s+from/);
    expect(code).toContain('join app.competition_public_events pe on pe.id = e.id');
    expect(code).toContain('grant select on api.public_competition_event_fees to anon, authenticated;');
    expect(readFileSync('supabase/checks/0039_assertions.sql', 'utf8')).toContain(JSON.stringify([...EVENT_FEE_COLUMNS]).replace(',', ', '));
  });
});
