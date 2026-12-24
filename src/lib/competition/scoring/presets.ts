// The ready-made scoring rules and their plain words: shared by the admin forms and the public event pages (D-158). PURE.
import { DEFAULT_RULESET, maxGames, type Ruleset } from './index';

export interface RulesetPreset {
  key: string;
  label: string;
  ruleset: Ruleset;
}

/** Ready-made scoring rules. "Standard" is the Laws of Badminton default; the others are common local variations, chosen by the owner. */
export const RULESET_PRESETS: readonly RulesetPreset[] = [
  { key: 'standard', label: 'Standard: best of 3 games to 21', ruleset: { ...DEFAULT_RULESET } },
  { key: 'one21', label: 'One game to 21', ruleset: { gamesToWin: 1, pointsToWin: 21, winBy: 2, pointCap: 30, intervalAt: 11, changeEndsInDecidingGameAt: 11 } },
  { key: 'best3to15', label: 'Best of 3 games to 15', ruleset: { gamesToWin: 2, pointsToWin: 15, winBy: 2, pointCap: 21, intervalAt: 8, changeEndsInDecidingGameAt: 8 } },
  { key: 'one30', label: 'One game to 30', ruleset: { gamesToWin: 1, pointsToWin: 30, winBy: 1, pointCap: 30, intervalAt: 15, changeEndsInDecidingGameAt: 15 } },
];

/** The BWF plays best of 3 to 15 from this day (approved April 2026); 21 points stays an allowed choice. */
export const BWF_15_POINTS_FROM = '2027-01-04';

const sameRuleset = (a: Ruleset, b: Ruleset): boolean =>
  a.gamesToWin === b.gamesToWin && a.pointsToWin === b.pointsToWin && a.winBy === b.winBy && a.pointCap === b.pointCap && a.intervalAt === b.intervalAt && a.changeEndsInDecidingGameAt === b.changeEndsInDecidingGameAt;

/** The preset key of a ruleset, or 'custom'. */
export function presetKeyFor(r: Ruleset): string {
  return RULESET_PRESETS.find((p) => sameRuleset(p.ruleset, r))?.key ?? 'custom';
}

/** The scoring rules in one or two plain sentences. */
export function rulesetWords(r: Ruleset): string {
  if (r.gamesToWin === 1 && r.winBy === 1) return `One game to ${r.pointsToWin} points.${r.intervalAt !== null ? ` A short break when the leader reaches ${r.intervalAt}.` : ''}`;
  const games = r.gamesToWin === 1 ? 'One game' : `Best of ${maxGames(r)} games (the first to win ${r.gamesToWin} wins the match)`;
  const lead = r.winBy > 1 && r.pointCap !== r.pointsToWin ? `; at ${r.pointsToWin - 1}-all a side needs a ${r.winBy}-point lead` : '';
  const cap = r.pointCap === null ? ', with no top score' : r.pointCap > r.pointsToWin && r.winBy > 1 ? `, and the first to ${r.pointCap} wins outright` : '';
  const interval = r.intervalAt !== null ? ` A short break when the leader reaches ${r.intervalAt}.` : '';
  return `${games}, each to ${r.pointsToWin} points${lead}${cap}.${interval}`;
}
