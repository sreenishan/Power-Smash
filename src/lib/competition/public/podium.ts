// WINNERS of an event for the public pages (tournament platform phase 1, earlier plan step 3). PURE: no I/O, no clock.
// A podium appears only when it is settled, never as a guess:
//  - Knockout (and the knockout stage after groups): the final has a confirmed winner. Winner and runner-up come from the final;
//    the semi-final losers are the semi-finalists (joint third), unless a third-place match was decided, which then names the third.
//  - Round robin with ONE group: every match of the group is decided and the top three positions are not shared.
//  - Anything else (no final yet, several groups and no knockout stage, a shared first place): no podium.
// Names are the already-protected PlayerRef lists of the page model ("Protected player" stays "Protected player"). Junior events get
// no podium at all: the page names nobody there, so a list of "Protected player" winners would say nothing.
import type { BracketMatchView, BracketRoundView, PlayerRef, SlotView } from '../../../components/competition/helpers';
import type { Standings } from './standings';

export interface Podium {
  winner: readonly PlayerRef[];
  runnerUp: readonly PlayerRef[] | null;
  /** Third place from a decided third-place match; null when there was none. */
  third: readonly PlayerRef[] | null;
  /** Losing semi-finalists (joint third) when there was no third-place match; empty otherwise. */
  semiFinalists: ReadonlyArray<readonly PlayerRef[]>;
}

export interface MedalRow {
  medal: 'Gold' | 'Silver' | 'Bronze';
  place: 'Winner' | 'Runner-up' | 'Third place' | 'Semi-finalist';
  players: readonly PlayerRef[];
}

/** D-159: the places as medals, in words: Gold, Silver, then Bronze (the third-place winner, or both losing semi-finalists). */
export function medalRows(p: Podium): MedalRow[] {
  return [
    { medal: 'Gold', place: 'Winner', players: p.winner },
    ...(p.runnerUp ? [{ medal: 'Silver' as const, place: 'Runner-up' as const, players: p.runnerUp }] : []),
    ...(p.third ? [{ medal: 'Bronze' as const, place: 'Third place' as const, players: p.third }] : []),
    ...p.semiFinalists.map((players) => ({ medal: 'Bronze' as const, place: 'Semi-finalist' as const, players })),
  ];
}

function sidePlayers(slot: SlotView): readonly PlayerRef[] | null {
  return slot.kind === 'entry' ? slot.players : null;
}

function decided(m: BracketMatchView | undefined): m is BracketMatchView & { winner: 'A' | 'B' } {
  return !!m && (m.winner === 'A' || m.winner === 'B') && m.status !== 'abandoned';
}

function winnerOf(m: BracketMatchView & { winner: 'A' | 'B' }): readonly PlayerRef[] | null {
  return sidePlayers(m.winner === 'A' ? m.a : m.b);
}

function loserOf(m: BracketMatchView & { winner: 'A' | 'B' }): readonly PlayerRef[] | null {
  return sidePlayers(m.winner === 'A' ? m.b : m.a);
}

export function knockoutPodium(rounds: readonly BracketRoundView[] | null): Podium | null {
  if (!rounds) return null;
  const round = (code: string) => rounds.find((r) => r.code === code)?.matches ?? [];
  const finals = round('F');
  if (finals.length !== 1) return null;
  const final = finals[0];
  if (!decided(final)) return null;
  const winner = winnerOf(final);
  if (!winner) return null;
  const thirdMatch = round('3P')[0];
  const third = decided(thirdMatch) ? winnerOf(thirdMatch) : null;
  const semiFinalists = third
    ? []
    : round('SF')
        .filter(decided)
        .map(loserOf)
        .filter((x): x is readonly PlayerRef[] => x !== null);
  return { winner, runnerUp: loserOf(final), third, semiFinalists };
}

/** Podium from the standings of the ONLY group of a round-robin event. */
export function roundRobinPodium(standings: Standings, playersOf: (entryId: string) => readonly PlayerRef[]): Podium | null {
  if (!standings.complete) return null;
  const at = (pos: number) => standings.rows.filter((r) => r.position === pos);
  const first = at(1);
  if (first.length !== 1) return null;
  const second = at(2);
  const third = at(3);
  return {
    winner: playersOf(first[0]!.entryId),
    runnerUp: second.length === 1 ? playersOf(second[0]!.entryId) : null,
    third: third.length === 1 ? playersOf(third[0]!.entryId) : null,
    semiFinalists: [],
  };
}
