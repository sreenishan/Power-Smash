// The tabs of a tournament's hub (D-159): real static pages under /competitions/<slug>/, shown as one bar of links by
// src/components/competition/TournamentTabs.astro. PURE. A tab with nothing behind it is left out, and its page is not built either
// (the pages' getStaticPaths ask hasEntriesTab, hasPlayersTab, hasSeedsTab, hasWinnersTab), so a tab can never be a dead link.
import { liveScoresInBuild } from '../../live-scores/in-build';
import { tournamentPlayers, type EntryItem } from '../../../components/competition/helpers';
import { seededEvents } from './draw-list';
import { competitionDrawsPath, competitionEntriesPath, competitionLivePath, competitionMatchesPath, competitionPlayersPath, competitionSeedsPath, competitionTournamentPath, competitionWinnersPath } from './paths';

export type TournamentTabKey = 'overview' | 'matches' | 'players' | 'draws' | 'entries' | 'seeds' | 'live' | 'winners';

/** What the tab bar needs to know about a tournament (a CompetitionTournamentPage fits). */
export interface TabTournament {
  slug: string;
  name: string;
  /** Where the tournament stands: once it is over there are no courts to follow. */
  phase?: 'on_now' | 'upcoming' | 'completed';
  events: ReadonlyArray<{ title: string; path: string; junior: boolean; drawPublished: boolean; entries: readonly EntryItem[]; entryCount?: number | null; podium: unknown }>;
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

/** At least one player may be named (D-012): the same list as the page itself. */
export function hasPlayersTab(t: Pick<TabTournament, 'events'>): boolean {
  return tournamentPlayers(t.events).players.length > 0;
}

/** At least one event has a seeded entry in its published draw. */
export function hasSeedsTab(t: Pick<TabTournament, 'events'>): boolean {
  return seededEvents(t.events).length > 0;
}

/** At least one event has settled places (never a junior event: it has no podium). */
export function hasWinnersTab(t: Pick<TabTournament, 'events'>): boolean {
  return t.events.some((e) => e.podium !== null && e.podium !== undefined);
}

export function tournamentTabs(t: TabTournament, liveInBuild: boolean = liveScoresInBuild()): TournamentTab[] {
  return [
    { key: 'overview', label: 'Overview', href: competitionTournamentPath(t.slug) },
    { key: 'matches', label: 'Matches', href: competitionMatchesPath(t.slug) },
    ...(hasPlayersTab(t) ? [{ key: 'players' as const, label: 'Players', href: competitionPlayersPath(t.slug) }] : []),
    { key: 'draws', label: 'Draws', href: competitionDrawsPath(t.slug) },
    ...(hasEntriesTab(t) ? [{ key: 'entries' as const, label: 'Entries', href: competitionEntriesPath(t.slug) }] : []),
    ...(hasSeedsTab(t) ? [{ key: 'seeds' as const, label: 'Seeded entries', href: competitionSeedsPath(t.slug) }] : []),
    ...(liveInBuild && t.phase !== 'completed' ? [{ key: 'live' as const, label: 'Live courts', href: competitionLivePath(t.slug) }] : []),
    ...(hasWinnersTab(t) ? [{ key: 'winners' as const, label: 'Winners', href: competitionWinnersPath(t.slug) }] : []),
  ];
}
