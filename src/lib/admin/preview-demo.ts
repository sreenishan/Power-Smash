// The made-up "Demo Tamil Nadu State Open" in the admin PREVIEW (no database, no sign-in), so every organizer and umpire screen has
// something to show: finished events, groups with their knockout, live matches, clashes, fee marks and videos. Called only by the preview
// (src/admin/AdminApp.tsx); the live admin and the tests' plain MemoryAdminStore never get it.
import { buildStateOpenDemo, stateOpenMemoryRows } from '../competition/demo';
import { emptyCompetitionState } from './competition/memory-backend';
import { emptyLiveState } from './live-scoring/memory-backend';
import type { MemoryState } from './memory-store';

/** Adds the rows to `state`. `today`: the India date the preview is opened on (YYYY-MM-DD). */
export function addStateOpenDemo(state: MemoryState, today: string): void {
  const rows = stateOpenMemoryRows(buildStateOpenDemo(today));
  const id = rows.tournamentId;
  if (state.tournaments.some((t) => t.id === id)) return;
  state.identity.players.push(...rows.players);
  state.playerProfiles = { ...state.playerProfiles, ...rows.playerProfiles };
  state.tournaments.push(rows.tournament);
  state.tournamentDetails = { ...state.tournamentDetails, [id]: rows.tournamentDetails };
  state.tournamentSlugs = { ...state.tournamentSlugs, [id]: rows.slug };
  state.tournamentRules = { ...state.tournamentRules, [id]: rows.rules };
  state.tournamentListingDetails = { ...state.tournamentListingDetails, [id]: rows.listingDetails };
  const c = (state.competition ??= emptyCompetitionState());
  const { videos, payments, ...lists } = rows.competition;
  c.events.push(...lists.events);
  c.entries.push(...lists.entries);
  c.draws.push(...lists.draws);
  c.matches.push(...lists.matches);
  c.games.push(...lists.games);
  c.courts.push(...lists.courts);
  c.venues.push(...lists.venues);
  c.videos = { ...c.videos, ...videos };
  c.payments = { ...c.payments, ...payments };
  (state.liveScoring ??= emptyLiveState()).events.push(...rows.liveEvents);
}
