// The data PROVIDER INTERFACE of the public competition pages (platform wave 3). The pages never talk to a database: they read ONE
// in-memory snapshot (`RawCompetitionData`) that a provider returns once per build (one snapshot, no per-page network calls, D-009).
//
// Providers:
//  - seed.ts: FICTIONAL data, the default for builds and tests (invented "Sample"/"Demo"/"Mock" names, no real player);
//  - supabase-provider.ts: reads the six api.public_competition_* views and the tournament facts of api.public_tournaments over REST
//    with the PUBLISHABLE key (paginated, 1,000-row cap, D-005). Tested with a mocked fetch only.
//
// The rows have the shapes of the api views (src/lib/competition/db.ts). The views already mask in SQL (a name only for a player whose
// age_status is adult_confirmed, who is public, not provisional, not merged and not suppressed, in a non-junior event; no published
// video is needed, unlike the archive's app.eligible_players; rankings without protected players); model.ts applies its own fail-closed rule on top (protect.ts),
// a second, independent line of defence (D-012, D-109).
import type {
  PublicCompetitionDraw,
  PublicCompetitionDrawSlot,
  PublicCompetitionEvent,
  PublicCompetitionMatch,
  PublicCompetitionMatchGame,
  PublicCompetitionRanking,
} from '../db';
import { COMPETITION_VIEW_COLUMNS } from '../db';

/** The tournament facts a competition page needs (a subset of api.public_tournaments, 0006). No organizer contact of any kind. */
export interface CompetitionTournamentRow {
  id: string;
  slug: string;
  name: string;
  /** YYYY-MM-DD, India calendar date. */
  start_date: string | null;
  end_date: string | null;
  city: string | null;
  venue: string | null;
  status: string | null;
  /** For the tournament lists only (D-137). */
  district?: string | null;
  /** Published match videos of the tournament (0006). Zero for an organizer's or the owner's tournament (D-137). */
  match_count?: number | null;
  /** The approved poster's file name in the public bucket `tournament-posters` (0030, D-139), or null. */
  poster_path?: string | null;
  /** The owner's level and category codes (D-102), shown on an approved tournament's own page (D-140). */
  level?: string | null;
  categories?: readonly string[] | null;
}

export const COMPETITION_TOURNAMENT_COLUMNS = ['id', 'slug', 'name', 'start_date', 'end_date', 'city', 'venue', 'status', 'district', 'match_count', 'poster_path', 'level', 'categories'] as const satisfies readonly (keyof CompetitionTournamentRow)[];

/**
 * An event row as the pages read it: the api.public_competition_events columns (../db.ts, which include `is_junior`, the view's own
 * fail-closed flag: a junior category or age group, OR a tournament with a minor signal). The type still allows a missing or null flag
 * (an older view, a hand-made row): the page model treats that as junior (protect.ts eventIsJunior), so an event is only ever named
 * when the view says exactly false.
 */
export type CompetitionEventRow = Omit<PublicCompetitionEvent, 'is_junior'> & { is_junior?: boolean | null };

/** Columns read from api.public_competition_events: exactly the db.ts list (kept in step with the SQL by tests/competition/db.test.ts). */
export const COMPETITION_EVENT_READ_COLUMNS: readonly string[] = COMPETITION_VIEW_COLUMNS.public_competition_events;

export interface RawCompetitionData {
  tournaments: readonly CompetitionTournamentRow[];
  events: readonly CompetitionEventRow[];
  draws: readonly PublicCompetitionDraw[];
  slots: readonly PublicCompetitionDrawSlot[];
  matches: readonly PublicCompetitionMatch[];
  games: readonly PublicCompetitionMatchGame[];
  rankings: readonly PublicCompetitionRanking[];
  /**
   * D-137: approved tournaments with no public event yet and no match videos (an organizer's listing or one the owner added), for
   * the tournament LISTS only: they have no competition page. Archive tournaments (with videos) are never here (D-107).
   */
  listOnly?: readonly CompetitionTournamentRow[];
  /** D-141: the organizer's listing details of shown tournaments (api.public_tournament_listing_details, 0031). */
  listingDetails?: readonly TournamentListingDetailsRow[];
  /** D-156: clubs of named players in published draws (api.public_competition_entry_clubs, 0036). */
  entryClubs?: readonly EntryClubRow[];
  /** D-159: YouTube videos of matches (api.public_competition_match_videos, 0037). */
  matchVideos?: readonly MatchVideoRow[];
  /** D-159: the tournament's own rules text and last day to register (api.public_tournament_rules, 0037). */
  tournamentRules?: readonly TournamentRulesRow[];
  /** D-159: how many confirmed entries an event has, a number only (api.public_competition_entry_counts, 0037). */
  entryCounts?: readonly EntryCountRow[];
  /** D-170: the entry fee of an event (api.public_competition_event_fees, 0039); no row = no fee is shown. */
  eventFees?: readonly EventFeeRow[];
  /** D-159: players with a public page (api.public_competition_players, 0037); no row while the owner's switch is off. */
  publicPlayers?: readonly PublicPlayerRow[];
  /** Instant (ISO 8601) the snapshot was taken. Injected, never read from a clock inside the model. */
  generatedAt: string;
}

export type CompetitionSource = 'seed' | 'supabase';

/** One row of api.public_tournament_listing_details (0031, D-141). No contact data. */
export interface TournamentListingDetailsRow {
  tournament_id: string;
  organization: string | null;
  categories_text: string | null;
  age_groups_text: string | null;
  entry_fee: string | null;
  registration_details: string | null;
  registration_url: string | null;
}
export const LISTING_DETAILS_COLUMNS = ['tournament_id', 'organization', 'categories_text', 'age_groups_text', 'entry_fee', 'registration_details', 'registration_url'] as const satisfies readonly (keyof TournamentListingDetailsRow)[];

/** One row of api.public_competition_entry_clubs (0036, D-156): only entries the site may name. */
export interface EntryClubRow {
  entry_id: string;
  player1_club: string | null;
  player2_club: string | null;
}
export const ENTRY_CLUB_COLUMNS = ['entry_id', 'player1_club', 'player2_club'] as const satisfies readonly (keyof EntryClubRow)[];

/** One row of api.public_competition_match_videos (0037). */
export interface MatchVideoRow {
  match_id: string;
  video_id: string;
  start_seconds: number | null;
}
export const MATCH_VIDEO_COLUMNS = ['match_id', 'video_id', 'start_seconds'] as const satisfies readonly (keyof MatchVideoRow)[];

/** One row of api.public_tournament_rules (0037). */
export interface TournamentRulesRow {
  tournament_id: string;
  rules_text: string | null;
  /** YYYY-MM-DD, India calendar date, inclusive. */
  registration_deadline: string | null;
}
export const TOURNAMENT_RULES_COLUMNS = ['tournament_id', 'rules_text', 'registration_deadline'] as const satisfies readonly (keyof TournamentRulesRow)[];

/** One row of api.public_competition_entry_counts (0037). */
export interface EntryCountRow {
  event_id: string;
  confirmed_entries: number;
}
export const ENTRY_COUNT_COLUMNS = ['event_id', 'confirmed_entries'] as const satisfies readonly (keyof EntryCountRow)[];

/** One row of api.public_competition_event_fees (0039, D-170). */
export interface EventFeeRow {
  event_id: string;
  /** Integer paise, for one entry (a player, or a pair). */
  entry_fee_paise: number;
}
export const EVENT_FEE_COLUMNS = ['event_id', 'entry_fee_paise'] as const satisfies readonly (keyof EventFeeRow)[];

/** One row of api.public_competition_players (0037): one named player of one entry in a published draw. */
export interface PublicPlayerRow {
  entry_id: string;
  /** 1 or 2 (the second player of a pair). */
  player_position: number;
  player_slug: string;
  display_name: string;
  district: string | null;
  academy: string | null;
  bio: string | null;
}
export const PUBLIC_PLAYER_COLUMNS = ['entry_id', 'player_position', 'player_slug', 'display_name', 'district', 'academy', 'bio'] as const satisfies readonly (keyof PublicPlayerRow)[];

export interface CompetitionProvider {
  /** `seed` or `supabase`. The pages show the sample-data notice when this is `seed`, and the strict build refuses it. */
  readonly id: CompetitionSource;
  load(): Promise<RawCompetitionData>;
}

export function emptyCompetitionData(generatedAt = '1970-01-01T00:00:00.000Z'): RawCompetitionData {
  return { tournaments: [], events: [], draws: [], slots: [], matches: [], games: [], rankings: [], generatedAt };
}
