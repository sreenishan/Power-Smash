// Which slugs may name a player's page. The page (./load.ts) and every link to it (../public/player-link.ts) ask here, so a link can
// never point to an address that is not built.
import { RESERVED_PLAYER_SLUGS } from '../../archive/slugs';

const PLAYER_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isPlayerPageSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 120 && PLAYER_SLUG.test(value) && !RESERVED_PLAYER_SLUGS.has(value);
}
