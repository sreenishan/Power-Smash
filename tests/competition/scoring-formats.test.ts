// The three scoring formats of the brief (D-158): 21 points (cap 30), 15 points (cap 21, BWF from 4 January 2027) and one game to 30.
import { describe, expect, it } from 'vitest';
import { validateGame, validateMatch } from '../../src/lib/competition/scoring';
import { presetKeyFor, RULESET_PRESETS, rulesetWords } from '../../src/lib/competition/scoring/presets';

const rules = (key: string) => {
  const p = RULESET_PRESETS.find((x) => x.key === key);
  if (!p) throw new Error(key);
  return p.ruleset;
};
const game = (key: string, a: number, b: number): boolean => validateGame({ a, b }, rules(key)).valid;

describe('single games', () => {
  it.each([
    ['standard', [[21, 0], [21, 19], [22, 20], [30, 28], [30, 29]], [[21, 20], [22, 19], [30, 27], [31, 29], [20, 18], [21, 21]]],
    ['best3to15', [[15, 0], [15, 13], [16, 14], [21, 19], [21, 20]], [[15, 14], [16, 13], [22, 20], [21, 18], [14, 12]]],
    ['one30', [[30, 0], [30, 28], [30, 29]], [[31, 29], [29, 27], [30, 30], [21, 10]]],
  ] as const)('%s', (key, good, bad) => {
    for (const [a, b] of good) {
      expect(game(key, a, b), `${a}-${b}`).toBe(true);
      expect(game(key, b, a), `${b}-${a}`).toBe(true);
    }
    for (const [a, b] of bad) expect(game(key, a, b), `${a}-${b}`).toBe(false);
  });
});

describe('whole matches', () => {
  it('no third game after 2-0, no second game after one game to 30', () => {
    const g = (a: number, b: number) => ({ a, b });
    expect(validateMatch([g(21, 10), g(21, 10)], rules('standard')).valid).toBe(true);
    expect(validateMatch([g(21, 10), g(21, 10), g(21, 10)], rules('standard')).valid).toBe(false);
    expect(validateMatch([g(15, 10), g(10, 15), g(21, 20)], rules('best3to15')).valid).toBe(true);
    expect(validateMatch([g(30, 29)], rules('one30')).valid).toBe(true);
    expect(validateMatch([g(30, 29), g(30, 1)], rules('one30')).valid).toBe(false);
  });
});

it('every preset maps back to its own key and reads in plain words', () => {
  for (const p of RULESET_PRESETS) expect(presetKeyFor(p.ruleset)).toBe(p.key);
  expect(rulesetWords(rules('one30'))).toBe('One game to 30 points. A short break when the leader reaches 15.');
});
