// Single-elimination draw (Module 4, Phase A). PURE and reproducible: the same entries and the same integer seed give the same
// draw on every machine (the seed drives seededRandom from ../types and is returned with the draw so it can be recorded).
//
// Rules and decisions:
// - Bracket size = the next power of two (bracket.ts), at most 128 entries (RoundCode stops at R128).
// - Seeds: seed 1 on line 1, seed 2 on line N; seeds 3-4 drawn by lot into the two rank-3/4 lines, seeds 5-8 by lot into the
//   rank-5..8 lines, 9-16 into the rank-9..16 lines, and so on. The rank-to-line table is the official BWF one (bracket.ts, D-158) and
//   is configurable through `seedingOrder` for a competition's own seeding tables. Seeds must run 1..S; S is capped by `maxSeeds`
//   (default N / 2, the structural limit; the BWF allows fewer, see bwfMaxSeeds: the admin says so, and the organizer decides).
// - Byes (N minus entries) are placed as in the BWF tables: opposite seed 1's line, then seed 2's, then the lines of seeds 3-4, 5-8 and
//   on, and past the seeds opposite the same lines in the same order, so they spread evenly over the draw. When the byes end inside a
//   group drawn by lot (3 byes: seeds 1, 2 and one of 3-4), the lot decides who of that group gets one. A seed always comes before
//   an unseeded entry. Two byes never meet.
// - Unseeded entries are sorted by id (so input order never matters), shuffled with the seeded random source, and fill the
//   remaining lines from the top.
// - Club separation (configurable, default OFF so the draw stays purely by lot unless the referee asks): avoid two entries of
//   one club meeting in round 1 by swapping unseeded entries (separation.ts); clashes that cannot be separated are reported.
import { seededRandom, type Entry, type RoundCode } from '../types';
import {
  bracketSizeFor,
  checkSeedingOrder,
  isDrawSeed,
  knockoutRoundCodes,
  MAX_BRACKET_SIZE,
  partnerLine,
  seedingOrder,
  shuffle,
  type SeedingOrderFn,
} from './bracket';
import { separateFirstRound, type SeparationClash } from './separation';
import { clubKey, districtKey, splitBySeed, validateEntries, type DrawOutcome, type DrawRefusal } from './validate';

export interface SingleEliminationOptions {
  /** Integer 0 .. 2^32 - 1 fed to seededRandom; recorded on the draw. */
  seed: number;
  /** Keep entries of one club apart in round 1 when possible. Default false. */
  separateClubs?: boolean;
  /** Keep entries of one district apart in round 1 when possible, after the clubs and never at their cost. Default false (D-162). */
  separateDistricts?: boolean;
  /** Most seeds allowed: a whole number from 0 to bracket size / 2. Default bracket size / 2. */
  maxSeeds?: number;
  /** The competition's seeding table (rank on each line). Default: bracket.ts `seedingOrder` (the BWF table). */
  seedingOrder?: SeedingOrderFn;
}

/** One line of the draw sheet. `entryId` null = a bye. */
export interface DrawLine {
  line: number;
  entryId: string | null;
  seed: number | null;
}

/** A first-round match (lines 2k-1 and 2k). When one side is a bye, the other side advances without playing. */
export interface FirstRoundMatch {
  match: number;
  round: RoundCode;
  lineA: number;
  lineB: number;
  a: string | null;
  b: string | null;
  bye: boolean;
}

export interface SingleEliminationDraw {
  seed: number;
  bracketSize: number;
  entryCount: number;
  /** First round first: ['QF', 'SF', 'F']. */
  rounds: RoundCode[];
  lines: DrawLine[];
  firstRound: FirstRoundMatch[];
  /** Entries that advance on a bye, with their line. */
  byes: { line: number; entryId: string }[];
  separation: { applied: boolean; swaps: number; unresolved: SeparationClash[] };
  /** The same for districts (D-162). */
  districtSeparation: { applied: boolean; swaps: number; unresolved: SeparationClash[] };
}

/** The seed group of seed s: [1], [2], [3, 4], [5, 8], [9, 16], ... as an inclusive rank range. */
function seedGroup(s: number): [number, number] {
  if (s <= 2) return [s, s];
  let hi = 4;
  while (hi < s) hi *= 2;
  return [hi / 2 + 1, hi];
}

/** Makes a single-elimination draw, or refuses with every reason. */
export function singleElimination(entries: readonly Entry[], options: SingleEliminationOptions): DrawOutcome<SingleEliminationDraw> {
  const refusals: DrawRefusal[] = validateEntries(entries, true);
  if (!isDrawSeed(options.seed)) refusals.push({ code: 'invalid-random-seed', message: 'The draw seed must be a whole number from 0 to 4294967295.' });
  if (entries.length > MAX_BRACKET_SIZE) refusals.push({ code: 'too-many-entries', message: `A knockout draw holds at most ${MAX_BRACKET_SIZE} entries.` });
  // The size-dependent checks need a usable entry count; they add to the same list so every reason is reported together.
  const sizeKnown = entries.length >= 2 && entries.length <= MAX_BRACKET_SIZE;
  const size = sizeKnown ? bracketSizeFor(entries.length) : 0;
  const seededCount = entries.filter((e) => e.seed !== undefined).length;
  if (options.maxSeeds !== undefined && (!Number.isInteger(options.maxSeeds) || options.maxSeeds < 0 || (sizeKnown && options.maxSeeds > size / 2))) {
    const range = sizeKnown ? `from 0 to ${size / 2} for a draw of ${size}` : 'from 0 to half the draw size';
    refusals.push({ code: 'invalid-option', message: `maxSeeds must be a whole number ${range}.` });
  } else if (sizeKnown) {
    const maxSeeds = options.maxSeeds ?? size / 2;
    if (seededCount > maxSeeds) refusals.push({ code: 'too-many-seeds', message: `${seededCount} seeds given; a draw of ${size} allows at most ${maxSeeds}.` });
  }
  let order: readonly number[] = [];
  if (sizeKnown) {
    order = options.seedingOrder ? options.seedingOrder(size) : seedingOrder(size);
    const problem = checkSeedingOrder(order, size);
    if (problem !== null) refusals.push({ code: 'invalid-option', message: problem });
  }
  if (refusals.length > 0) return { ok: false, refusals };

  const { seeded, unseeded } = splitBySeed(entries);
  const random = seededRandom(options.seed);
  const lineOfRank = new Map<number, number>();
  order.forEach((rank, i) => lineOfRank.set(rank, i + 1));
  const rankLine = (rank: number): number => lineOfRank.get(rank) ?? 0;

  const lines: (Entry | null)[] = new Array<Entry | null>(size).fill(null);
  const taken = new Set<number>();

  // Seeds: group by group, lines of the group drawn by lot.
  const seedLines: number[] = [];
  for (let i = 0; i < seeded.length; ) {
    const [lo, hi] = seedGroup(i + 1);
    const groupLines: number[] = [];
    for (let r = lo; r <= hi; r++) groupLines.push(rankLine(r));
    const drawn = lo === hi ? groupLines : shuffle(groupLines, random);
    for (let k = 0; k < drawn.length && i < seeded.length; k++, i++) {
      const line = drawn[k] as number;
      lines[line - 1] = seeded[i] as Entry;
      taken.add(line);
      seedLines.push(line);
    }
  }

  // Byes: opposite the lines of ranks 1, 2, 3 ... (the BWF tables place them by line, whoever the lot put there).
  const byeCount = size - entries.length;
  // A seed group with empty places (5 seeds, say; the BWF only knows 2, 4, 8 and 16) serves its seeds before the free lines.
  const byeOrder: number[] = [];
  for (let lo = 1; lo <= size / 2; ) {
    const hi = seedGroup(lo)[1];
    const groupLines: number[] = [];
    for (let r = lo; r <= Math.min(hi, size / 2); r++) groupLines.push(rankLine(r));
    byeOrder.push(...groupLines.filter((l) => taken.has(l)), ...groupLines.filter((l) => !taken.has(l)));
    lo = hi + 1;
  }
  const byeLines = new Set(byeOrder.slice(0, byeCount).map(partnerLine));

  // Unseeded: shuffled, filling the remaining lines from the top.
  const pool = shuffle(unseeded, random);
  let next = 0;
  for (let line = 1; line <= size; line++) {
    if (taken.has(line) || byeLines.has(line)) continue;
    lines[line - 1] = pool[next++] ?? null;
  }

  const seedLineSet = new Set(seedLines);
  const separateClubs = options.separateClubs ?? false;
  let placed = lines;
  let swaps = 0;
  let unresolved: SeparationClash[] = [];
  const movable = (line: number): boolean => !seedLineSet.has(line) && !byeLines.has(line);
  if (separateClubs) {
    const result = separateFirstRound(lines, clubKey, movable);
    placed = result.lines;
    swaps = result.swaps;
    unresolved = result.unresolved;
  }
  const separateDistricts = options.separateDistricts ?? false;
  let districtSwaps = 0;
  let districtUnresolved: SeparationClash[] = [];
  if (separateDistricts) {
    const sameClub = (a: Entry, b: Entry): boolean => clubKey(a) !== null && clubKey(a) === clubKey(b);
    const result = separateFirstRound(placed, districtKey, movable, () => false, sameClub);
    placed = result.lines;
    districtSwaps = result.swaps;
    districtUnresolved = result.unresolved;
  }

  const rounds = knockoutRoundCodes(size);
  const firstCode = rounds[0] as RoundCode;
  const drawLines: DrawLine[] = placed.map((e, i) => ({ line: i + 1, entryId: e?.id ?? null, seed: e?.seed ?? null }));
  const firstRound: FirstRoundMatch[] = [];
  const byes: { line: number; entryId: string }[] = [];
  for (let m = 0; m < size / 2; m++) {
    const a = placed[2 * m] ?? null;
    const b = placed[2 * m + 1] ?? null;
    const bye = a === null || b === null;
    firstRound.push({ match: m + 1, round: firstCode, lineA: 2 * m + 1, lineB: 2 * m + 2, a: a?.id ?? null, b: b?.id ?? null, bye });
    if (a !== null && b === null) byes.push({ line: 2 * m + 1, entryId: a.id });
    if (b !== null && a === null) byes.push({ line: 2 * m + 2, entryId: b.id });
  }

  return {
    ok: true,
    draw: {
      seed: options.seed,
      bracketSize: size,
      entryCount: entries.length,
      rounds,
      lines: drawLines,
      firstRound,
      byes,
      separation: { applied: separateClubs, swaps, unresolved },
      districtSeparation: { applied: separateDistricts, swaps: districtSwaps, unresolved: districtUnresolved },
    },
  };
}
