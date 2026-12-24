// The State Open demo as the "$spec$" JSON of supabase/demo/state-open-demo.sql. The SQL file holds a copy of this text, because it is
// pasted into the SQL editor as it is; tests/competition/demo-sql.test.ts refuses a file that is no longer the same. PURE. The spec has no
// date: days count from the first day, so it is the same whatever day the demo is built for.
import { daysBetween, splitIst } from '../../dates';
import { DEMO_EVENTS, STATE_OPEN, STATE_OPEN_ID_PREFIX } from './data';
import type { StateOpenDemo } from './build';

export function stateOpenSqlSpec(demo: StateOpenDemo) {
  /** Fixed ids (the tournament, the players) are the reserved prefix and this number. */
  const suffix = (id: string): number => Number(id.slice(STATE_OPEN_ID_PREFIX.length));
  const live = new Map(demo.live.map((l) => [l.matchId, l]));
  const video = new Map(demo.videos.map((v) => [v.matchId, v]));
  const paid = new Map(demo.payments.map((p) => [p.entryId, p.status]));
  const court = new Map(demo.courts.map((c) => [c.label, c.sort]));
  return {
    tournament: {
      suffix: suffix(STATE_OPEN.id), slug: STATE_OPEN.slug, name: STATE_OPEN.name, level: STATE_OPEN.level, city: STATE_OPEN.city, district: STATE_OPEN.district, venue: STATE_OPEN.venue,
      startOffset: STATE_OPEN.startOffset, days: STATE_OPEN.days, deadlineOffset: STATE_OPEN.deadlineOffset, categories: demo.events.map((e) => e.category), ageGroups: demo.events.flatMap((e) => (e.ageGroup ? [e.ageGroup] : [])),
      rules: STATE_OPEN.rulesText, organization: STATE_OPEN.organization, entryFee: STATE_OPEN.entryFeeText,
    },
    courts: demo.courts.map((c) => c.label),
    // club and district only for confirmed adults: the database refuses them for anyone else
    players: demo.people.map((p) => ({ n: suffix(p.id), name: p.name, age: p.ageStatus, public: p.visibility === 'public', ...(p.ageStatus === 'adult_confirmed' ? { club: p.club, district: p.district } : {}) })),
    events: demo.events.map((e) => {
      const no = new Map(e.entries.map((x, i) => [x.id, i + 1]));
      const plan = DEMO_EVENTS.find((x) => x.key === e.key)!;
      return {
        key: e.key, category: e.category, ageGroup: e.ageGroup, format: e.format, ruleset: e.ruleset, capacity: e.capacity, feePaise: e.entryFeePaise, drawSeed: plan.drawSeed, advance: e.draw.advancePerGroup,
        // entry k of the list is number k in slots and matches
        entries: e.entries.map((x) => ({ p: x.players.map(suffix), seed: x.seed, pay: paid.get(x.id) ?? 'pending' })),
        slots: e.draw.slots.map((s) => [s.entryId === null ? null : no.get(s.entryId)!, s.group]),
        matches: demo.matches.filter((m) => m.eventId === e.id).map((m) => {
          const at = splitIst(m.startsAt);
          const [l, v] = [live.get(m.id), video.get(m.id)];
          return {
            n: m.number, round: m.round, group: m.group, a: m.a === null ? null : no.get(m.a)!, b: m.b === null ? null : no.get(m.b)!, day: daysBetween(demo.startDate, at.date), at: at.time, court: court.get(m.court)!,
            ...(m.winner !== null ? { result: { s: m.status, w: m.winner, g: m.games.map((g) => [g.a, g.b]) } } : {}),
            ...(l ? { live: { first: l.firstServer, rallies: l.rallies } } : {}),
            ...(v ? { video: { id: v.videoId, start: v.startSeconds } } : {}),
          };
        }),
      };
    }),
  };
}

export type StateOpenSqlSpec = ReturnType<typeof stateOpenSqlSpec>;

/** The spec as the SQL file prints it: one player, entry list, slot list or match on a line. */
export function stateOpenSqlSpecText(demo: StateOpenDemo): string {
  const s = stateOpenSqlSpec(demo);
  const list = (rows: readonly unknown[], pad: string): string => `[\n${rows.map((r) => `${pad}  ${JSON.stringify(r)}`).join(',\n')}\n${pad}]`;
  const events = s.events.map(({ entries, slots, matches, ...head }) => `    {${JSON.stringify(head).slice(1, -1)},\n     "entries": ${JSON.stringify(entries)},\n     "slots": ${JSON.stringify(slots)},\n     "matches": ${list(matches, '     ')}}`);
  return `{\n  "tournament": ${JSON.stringify(s.tournament)},\n  "courts": ${JSON.stringify(s.courts)},\n  "players": ${list(s.players, '  ')},\n  "events": [\n${events.join(',\n')}\n  ]\n}`;
}
