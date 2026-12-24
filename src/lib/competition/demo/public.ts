// The State Open demo as the PUBLIC PAGES read it: the rows of the api views (RawCompetitionData, ../public/provider.ts), left out and
// masked exactly as the SQL does it, so nothing here relies on the page model to hide a person:
//   - a name only for an adult who is public, in an event that is not junior (app.competition_entry_faces, 0018). The named partner of a
//     protected player still has a name in the row, with is_protected = true, as in SQL; the page model then hides the whole pair;
//   - clubs (0036), videos and player rows (0037) only for sides with nobody protected, and only from a published draw;
//   - a slug on a slot or match only with an archive page: nobody here has one, so always null.
// PURE. Not wired in: the lead decides where it is shown (load.ts or seed.ts).
import { isCompetitionNamed, type PublicCompetitionDrawSlot, type PublicCompetitionMatch } from '../db';
import type { EntryClubRow, PublicPlayerRow, RawCompetitionData } from '../public/provider';
import type { DemoPerson } from './data';
import { STATE_OPEN } from './data';
import type { DemoEntry, StateOpenDemo } from './build';

export interface StateOpenPublicOptions {
  /** The owner's switch "player pages" (competition_settings.player_pages_public). Off by default, as in the database: no player rows. */
  playerPages?: boolean;
}

type Face = Pick<PublicCompetitionDrawSlot, 'player1_slug' | 'player1_name' | 'player2_slug' | 'player2_name' | 'is_protected'>;
const NOBODY: Face = { player1_slug: null, player1_name: null, player2_slug: null, player2_name: null, is_protected: false };

/** "Demo Arun W" -> "demo-arun-w": the readable address the owner gives an adult. */
export const demoSlug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function stateOpenPublicData(demo: StateOpenDemo, options: StateOpenPublicOptions = {}): RawCompetitionData {
  const person = new Map(demo.people.map((p) => [p.id, p]));
  const eventOf = new Map(demo.events.map((e) => [e.id, e]));
  const entryOf = new Map(demo.events.flatMap((e) => e.entries).map((e) => [e.id, e]));

  const named = (p: DemoPerson | undefined, junior: boolean): boolean =>
    isCompetitionNamed(p ? { ageStatus: p.ageStatus, visibility: p.visibility, isProvisional: false, mergedInto: null, suppressed: false } : null, junior);
  const face = (entryId: string | null): Face => {
    const entry = entryId === null ? undefined : entryOf.get(entryId);
    if (!entry) return NOBODY;
    const junior = eventOf.get(entry.eventId)!.isJunior;
    const [one, two] = entry.players.map((id) => person.get(id));
    const pair = entry.players.length === 2;
    return {
      player1_slug: null,
      player1_name: named(one, junior) ? one!.name : null,
      player2_slug: null,
      player2_name: pair && named(two, junior) ? two!.name : null,
      is_protected: !named(one, junior) || (pair && !named(two, junior)),
    };
  };
  const shown = (entryId: string | null): boolean => entryId !== null && entryOf.has(entryId) && !face(entryId).is_protected;
  const shownEntries: DemoEntry[] = demo.events.flatMap((e) => e.draw.slots).flatMap((s) => (s.entryId !== null && shown(s.entryId) ? [entryOf.get(s.entryId)!] : []));

  const matchRow = (m: StateOpenDemo['matches'][number]): PublicCompetitionMatch => {
    const [a, b] = [face(m.a), face(m.b)];
    const confirmed = m.winner !== null;
    return {
      id: m.id, event_id: m.eventId, round_code: m.round, match_number: m.number, group_label: m.group, scheduled_at: m.startsAt, court_label: m.court, status: m.status,
      side_a_entry: m.a, side_a_player1_slug: a.player1_slug, side_a_player1_name: a.player1_name, side_a_player2_slug: a.player2_slug, side_a_player2_name: a.player2_name, side_a_protected: a.is_protected,
      side_b_entry: m.b, side_b_player1_slug: b.player1_slug, side_b_player1_name: b.player1_name, side_b_player2_slug: b.player2_slug, side_b_player2_name: b.player2_name, side_b_protected: b.is_protected,
      winner_side: m.winner,
      result_confirmed: confirmed,
      updated_at: confirmed ? m.endsAt : m.status === 'live' ? demo.now : demo.publishedAt,
    };
  };

  const entryClubs: EntryClubRow[] = shownEntries.map((e) => ({ entry_id: e.id, player1_club: person.get(e.players[0]!)!.club, player2_club: e.players[1] ? person.get(e.players[1])!.club : null }));
  const publicPlayers: PublicPlayerRow[] = options.playerPages !== true ? [] : shownEntries.flatMap((e) =>
    e.players.map((id, i) => {
      const p = person.get(id)!;
      return { entry_id: e.id, player_position: i + 1, player_slug: demoSlug(p.name), display_name: p.name, district: p.district, academy: p.club, bio: null };
    }),
  );
  const matchOf = new Map(demo.matches.map((m) => [m.id, m]));

  return {
    tournaments: [
      {
        id: STATE_OPEN.id, slug: STATE_OPEN.slug, name: STATE_OPEN.name, start_date: demo.startDate, end_date: demo.endDate, city: STATE_OPEN.city, venue: STATE_OPEN.venue,
        status: 'published', district: STATE_OPEN.district, match_count: 0, poster_path: null, level: STATE_OPEN.level, categories: demo.events.map((e) => e.category),
      },
    ],
    events: demo.events.map((e) => ({ id: e.id, tournament_id: STATE_OPEN.id, category: e.category, age_group: e.ageGroup, format: e.format, status: 'closed', capacity: e.capacity, ruleset: { ...e.ruleset }, is_junior: e.isJunior })),
    draws: demo.events.map((e) => ({ id: e.draw.id, event_id: e.id, status: e.draw.status, seed: e.draw.seed, published_at: demo.publishedAt })),
    slots: demo.events.flatMap((e) =>
      e.draw.slots.map((s) => ({ draw_id: e.draw.id, position: s.position, group_label: s.group, entry_id: s.entryId, is_bye: s.entryId === null, seed: s.entryId === null ? null : entryOf.get(s.entryId)!.seed, ...face(s.entryId) })),
    ),
    matches: demo.matches.map(matchRow),
    // confirmed results only, like the view. The last game of a match that ended early is not finished.
    games: demo.matches.filter((m) => m.winner !== null).flatMap((m) => m.games.map((g, i) => ({ match_id: m.id, game_number: i + 1, points_a: g.a, points_b: g.b, finished: !(m.status === 'retired' && i === m.games.length - 1) }))),
    rankings: [],
    listingDetails: [
      {
        tournament_id: STATE_OPEN.id, organization: STATE_OPEN.organization, categories_text: null, age_groups_text: null, entry_fee: STATE_OPEN.entryFeeText,
        registration_details: null, registration_url: null,
      },
    ],
    entryClubs,
    matchVideos: demo.videos.filter((v) => shown(matchOf.get(v.matchId)!.a) && shown(matchOf.get(v.matchId)!.b)).map((v) => ({ match_id: v.matchId, video_id: v.videoId, start_seconds: v.startSeconds })),
    tournamentRules: [{ tournament_id: STATE_OPEN.id, rules_text: STATE_OPEN.rulesText, registration_deadline: demo.registrationDeadline }],
    entryCounts: demo.events.map((e) => ({ event_id: e.id, confirmed_entries: e.entries.length })),
    publicPlayers,
    generatedAt: demo.now,
  };
}
