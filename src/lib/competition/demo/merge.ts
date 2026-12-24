// Adds the made-up State Open to the fictional seed of the public pages, on the seed's own day, so a build stays the same whatever day it
// runs on. Used by load.ts for the SEED only: with real data it is never called. PURE.
import { istDateOf } from '../../dates';
import type { RawCompetitionData } from '../public/provider';
import { buildStateOpenDemo } from './build';
import { stateOpenPublicData, type StateOpenPublicOptions } from './public';

export function withStateOpenDemo(seed: RawCompetitionData, options: StateOpenPublicOptions = {}): RawCompetitionData {
  const demo = stateOpenPublicData(buildStateOpenDemo(istDateOf(seed.generatedAt) ?? '2026-10-30'), options);
  const out = { ...seed } as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(demo)) {
    // every list grows; anything else (the time the data was read) stays the seed's
    if (Array.isArray(value)) out[key] = [...((out[key] as unknown[] | undefined) ?? []), ...value];
  }
  return out as unknown as RawCompetitionData;
}
