// The State Open demo as the rows of the ADMIN MEMORY STORE (the preview without a database), so the organizer and scorer screens can
// show the same tournament: events, entries, draws, matches, games, courts, videos, fee marks, and the rally log of the two live matches.
// The admin sees real names and age states; the profile data of a player who is not a confirmed adult is left out, as in the database.
// PURE, and only plain rows: public code may not import from the admin folder (tests/admin/isolation.test.ts), so the shapes are written
// out here and tests/competition/demo-adapters.test.ts holds them against MemoryState. Not wired in: see that test for the merge.
import type { Category, IsoInstant, MatchStatus, RoundCode, Side } from '../types';
import { STATE_OPEN } from './data';
import type { StateOpenDemo } from './build';
import { demoSlug } from './public';

export function stateOpenMemoryRows(demo: StateOpenDemo) {
  const courtId = new Map(demo.courts.map((c) => [c.label, c.id]));
  const matchOf = new Map(demo.matches.map((m) => [m.id, m]));
  const adults = demo.people.filter((p) => p.ageStatus === 'adult_confirmed');
  return {
    tournamentId: STATE_OPEN.id as string,
    /** MemoryState.identity.players */
    players: demo.people.map((p) => ({
      id: p.id,
      slug: p.visibility === 'public' ? demoSlug(p.name) : `p-${p.id.replace(/-/g, '').slice(-16)}`,
      displayName: p.name,
      ageStatus: p.ageStatus,
      ageSignals: [] as string[],
      nameKey: null,
      latinKey: null,
      provisional: false,
      consentStatus: 'unknown' as const,
      visibility: p.visibility,
      mergedInto: null,
    })),
    /** MemoryState.playerProfiles: confirmed adults only (D-012). */
    playerProfiles: Object.fromEntries(adults.map((p) => [p.id, { district: p.district as string | null, academy: p.club as string | null, bio: null as string | null }])),
    /** MemoryState.tournaments */
    tournament: {
      id: STATE_OPEN.id, name: STATE_OPEN.name, seriesKey: STATE_OPEN.name.toLowerCase(), editionYear: Number(demo.startDate.slice(0, 4)), matchCount: 0,
      region: 'tamil_nadu' as const, isPromoted: false, source: 'admin' as const, visibility: 'public' as const, status: 'published' as const, isMinorSignal: false,
    },
    /** MemoryState.tournamentDetails[tournamentId] */
    tournamentDetails: {
      name: STATE_OPEN.name, level: STATE_OPEN.level, city: STATE_OPEN.city, district: STATE_OPEN.district, venue: STATE_OPEN.venue, startDate: demo.startDate, endDate: demo.endDate,
      categories: demo.events.map((e): Category => e.category), isFeatured: false, featuredUntil: null, coveredByPowerSmash: false,
    },
    /** MemoryState.tournamentSlugs, tournamentRules and tournamentListingDetails [tournamentId] */
    slug: STATE_OPEN.slug as string,
    rules: { rulesText: STATE_OPEN.rulesText, registrationDeadline: demo.registrationDeadline },
    listingDetails: { organization: STATE_OPEN.organization, categories: null, ageGroups: null, entryFee: STATE_OPEN.entryFeeText, registrationDetails: null, registrationLink: null },
    /** MemoryState.competition: add these to its lists; `videos` and `payments` are maps. Its settings stay as they are. */
    competition: {
      events: demo.events.map((e) => ({ id: e.id, tournamentId: STATE_OPEN.id, category: e.category, ageGroup: e.ageGroup, isJunior: e.isJunior, format: e.format, ruleset: { ...e.ruleset }, capacity: e.capacity, status: 'closed' as const })),
      entries: demo.events.flatMap((e) => e.entries.map((x) => ({ id: x.id, eventId: e.id, players: [...x.players], seed: x.seed, status: 'confirmed' as const }))),
      draws: demo.events.map((e) => ({ id: e.draw.id, eventId: e.id, seed: e.draw.seed, status: e.draw.status, publishedAt: demo.publishedAt, advancePerGroup: e.draw.advancePerGroup, slots: e.draw.slots.map((s) => ({ ...s })) })),
      matches: demo.matches.map((m) => ({
        id: m.id, eventId: m.eventId, roundCode: m.round as RoundCode, matchNumber: m.number, groupLabel: m.group, sideA: m.a, sideB: m.b, scheduledAt: m.startsAt as IsoInstant,
        courtId: courtId.get(m.court) ?? null, status: m.status as MatchStatus, winnerSide: m.winner as Side | null, confirmed: m.winner !== null,
        // one step for the start of a live match, two for a result recorded and confirmed
        revision: m.winner !== null ? 3 : m.status === 'live' ? 2 : 1,
      })),
      games: demo.matches.flatMap((m) => m.games.map((g, i) => ({ matchId: m.id, gameNumber: i + 1, a: g.a, b: g.b, finished: !(m.status === 'retired' && i === m.games.length - 1) }))),
      courts: demo.courts.map((c) => ({ id: c.id, tournamentId: STATE_OPEN.id, venueId: demo.venueId, label: c.label, sort: c.sort })),
      venues: [{ id: demo.venueId, name: STATE_OPEN.venue as string, city: STATE_OPEN.city as string | null }],
      videos: Object.fromEntries(demo.videos.map((v) => [v.matchId, { videoId: v.videoId, startSeconds: v.startSeconds }])),
      payments: Object.fromEntries(demo.payments.map((p) => [p.entryId, p.status])),
    },
    /** MemoryState.liveScoring.events: the first server, then every rally, spread evenly from the start of the match to `demo.now`. */
    liveEvents: demo.live.flatMap((l) => {
      const start = Date.parse(matchOf.get(l.matchId)!.startsAt);
      const step = (Date.parse(demo.now) - start) / l.rallies.length;
      const tap = (seq: number, kind: 'first_server' | 'rally', side: Side) => ({
        matchId: l.matchId, seq, kind, side, key: `demo-tap-${String(seq).padStart(3, '0')}`, recordedBy: 'demo-scorer', recordedAt: new Date(start + Math.round((seq - 1) * step)).toISOString(),
      });
      return [tap(1, 'first_server', l.firstServer), ...[...l.rallies].map((side, i) => tap(i + 2, 'rally', side as Side))];
    }),
  };
}

export type StateOpenMemoryRows = ReturnType<typeof stateOpenMemoryRows>;
