// Does this build carry the pages of players made from ENTERED RESULTS (/players/<slug>/ and the /players/ list, D-159)? The same rule
// as competitionInBuild (../in-build.ts), with its own legal switch:
//  - The STRICT release build (PS_STRICT=1) carries them only when features.playerPages AND features.competitionPages are true.
//  - Every other build carries them, with the sample notice while the data is the fictional seed.
// Separate from the video archive (features.archivePages, D-107): either can be in the build without the other.
// A third gate is in the database: without the owner's switch (player_pages_public, 0037) the data holds no player, so no page is made.
// Light on purpose (no page model, no provider): the nav, the prune step and player-link.ts read it.
import { features } from '../../../content/legal/status';
import { competitionInBuild, type EnvLike } from '../in-build';

export interface PlayerPagesFlags {
  competitionPages: boolean;
  playerPages: boolean;
}

export function playerPagesInBuild(env: EnvLike = readEnv(), flags: PlayerPagesFlags = features): boolean {
  if (!competitionInBuild(env, flags)) return false;
  return env.PS_STRICT !== '1' || flags.playerPages === true;
}

/** Only the one variable the rule reads: playerHref() asks once per printed name. */
function readEnv(): EnvLike {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const proc = typeof process !== 'undefined' ? process.env : undefined;
  return { PS_STRICT: proc?.PS_STRICT ?? meta?.PS_STRICT };
}
