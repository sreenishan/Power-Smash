// The lines of a knockout played after the groups, read back from its stored matches (D-159), so the public draw shows the whole tree
// with its byes. PURE. The admin makes that knockout with this numbering (src/lib/admin/competition/draw.ts storedKnockoutLines holds
// the same rule for the admin): the matches are numbered on from the last group match in the order of the tree; a line with a bye has
// no match, and its player already stands in the next round. Null when there is no knockout yet, or when the stored matches do not
// follow that layout (added by hand): the page then shows the rounds as stored and guesses nothing.
import { BYE } from '../brackets';
import { knockoutRoundCodes } from '../draws/bracket';

const ROUND_SIZE: Readonly<Record<string, number>> = { F: 2, SF: 4, QF: 8, R16: 16, R32: 32, R64: 64, R128: 128 };

export interface StoredKnockoutMatch {
  matchNumber: number;
  roundCode: string;
  sideA: string | null;
  sideB: string | null;
}

/** Matches of a full round robin inside every group: the number the knockout is counted on from. */
export function groupMatchCount(groupSizes: readonly number[]): number {
  return groupSizes.reduce((n, size) => n + (size * (size - 1)) / 2, 0);
}

export function knockoutLinesAfterGroups(groupMatches: number, matches: readonly StoredKnockoutMatch[]): string[] | null {
  const knockout = matches.filter((m) => m.roundCode !== '3P');
  const size = Math.max(0, ...knockout.map((m) => ROUND_SIZE[m.roundCode] ?? 0));
  if (size === 0) return null;
  const roundOf: string[] = [];
  knockoutRoundCodes(size).forEach((code, r) => {
    for (let k = 0; k < size / 2 ** (r + 1); k += 1) roundOf.push(code);
  });
  const byNumber = new Map(knockout.map((m) => [m.matchNumber - groupMatches, m]));
  if (byNumber.size !== knockout.length) return null;
  for (const [n, m] of byNumber) if (roundOf[n - 1] !== m.roundCode) return null;
  const lines: string[] = [];
  for (let k = 1; k <= size / 2; k += 1) {
    const own = byNumber.get(k);
    if (own) {
      if (own.sideA === null || own.sideB === null) return null;
      lines.push(own.sideA, own.sideB);
      continue;
    }
    const next = size > 2 ? byNumber.get(size / 2 + Math.ceil(k / 2)) : undefined;
    const through = next ? (k % 2 === 1 ? next.sideA : next.sideB) : null;
    if (through === null) return null;
    lines.push(through, BYE);
  }
  return new Set(lines.filter((l) => l !== BYE)).size === lines.filter((l) => l !== BYE).length ? lines : null;
}
