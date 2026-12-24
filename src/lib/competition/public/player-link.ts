// The ONE way a competition page links to a player's own page (D-159). Callers print a link only for a string; otherwise the name stays
// plain text.
//  - The pages must be in this build (playerPagesInBuild: the legal switch in the release build).
//  - The player must have a page: the page model (./model.ts) puts a slug on a player only from a row of api.public_competition_players
//    (a confirmed adult, the owner's switch on), and loadPlayerPages() (../players/load.ts) makes a page for every slug it finds there.
//    So pass only a slug of the page model, never one from another source.
import { playerPath } from '../../urls';
import { playerPagesInBuild } from '../players/in-build';
import { isPlayerPageSlug } from '../players/slug';

/** The address of a player's page, or null while player pages are not in the build or for a player without a page. */
export function playerHref(slug: string | null | undefined, inBuild: boolean = playerPagesInBuild()): string | null {
  return inBuild && isPlayerPageSlug(slug) ? playerPath(slug) : null;
}
