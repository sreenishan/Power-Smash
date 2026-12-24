// The tabs of a tournament's hub (D-159): real static pages under /competitions/<slug>/, shown as one bar of links by
// src/components/competition/TournamentTabs.astro. PURE. A tab with nothing behind it is left out, and its page is not built either
// (the pages' getStaticPaths ask hasEntriesTab / hasWinnersTab), so a tab can never be a dead link.
import { liveScoresInBuild } from '../../live-scores/in-build';
import { competitionDrawsPath, competitionEntriesPath, competitionLivePath, competitionMatchesPath, competitionTournamentPath, competitionWinnersPath } from './paths';

export type TournamentTabKey = 'overview' | 'entries' | 'draws' | 'matches' | 'live' | 'winners';

/** What the tab bar needs to know about a tournament (a CompetitionTournamentPage fits). */
export interface TabTournament {
  slug: string;
  name: string;
  /** Where the tournament stands: once it is over there are no courts to follow. */
  phase?: 'on_now' | 'upcoming' | 'completed';
  events: ReadonlyArray<{ drawPublished: boolean; entries: readonly unknown[]; entryCount?: number | null; podium: unknown }>;
}

export interface TournamentTab {
  key: TournamentTabKey;
  label: string;
  href: string;
}

/** At least one event has a published draw, or a known number of confirmed entries. */
export function hasEntriesTab(t: Pick<TabTournament, 'events'>): boolean {
  return t.events.some((e) => e.drawPublished || e.entries.length > 0 || (e.entryCount ?? 0) > 0);
}

/** At least one event has settled places (never a junior event: it has no podium). */
export function hasWinnersTab(t: Pick<TabTournament, 'events'>): boolean {
  return t.events.some((e) => e.podium !== null && e.podium !== undefined);
}

export function tournamentTabs(t: TabTournament, liveInBuild: boolean = liveScoresInBuild()): TournamentTab[] {
  return [
    { key: 'overview', label: 'Overview', href: competitionTournamentPath(t.slug) },
    ...(hasEntriesTab(t) ? [{ key: 'entries' as const, label: 'Entries', href: competitionEntriesPath(t.slug) }] : []),
    { key: 'draws', label: 'Draws', href: competitionDrawsPath(t.slug) },
    { key: 'matches', label: 'Order of play', href: competitionMatchesPath(t.slug) },
    ...(liveInBuild && t.phase !== 'completed' ? [{ key: 'live' as const, label: 'Live courts', href: competitionLivePath(t.slug) }] : []),
    ...(hasWinnersTab(t) ? [{ key: 'winners' as const, label: 'Winners', href: competitionWinnersPath(t.slug) }] : []),
  ];
}
