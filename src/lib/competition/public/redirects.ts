// D-159: /tournaments/<slug>/ and its tabs lead to the tournament's one real address, /competitions/<slug>/ (308, so a shared link and a
// search engine keep the new address). PURE: the build step scripts/write-archive-redirects.mjs passes what the build really wrote, so a
// rule never points at a page that is not there.
//  - An address that has its own page under /tournaments/ (the owner's list, an archive tournament, submit) is never redirected.
//  - A tab the tournament does not have leads to its Overview; /register/ leads to the registration page when the build has one.
//  - Every rule is a route (Vercel's 2,048, D-009 line 1,800): with too many, first every tournament's own address, then its tabs.
import { competitionTournamentPath, path, tournamentPath } from '../../urls';
import { RESERVED_TOURNAMENT_SLUGS, TOURNAMENT_SLUG_PATTERN } from '../../archive/slugs';

const TABS = ['entries', 'draws', 'matches', 'live', 'winners'] as const;

export interface TournamentRedirect {
  from: string;
  to: string;
  status: 308;
}

export interface BuiltPages {
  /** Folder names under /competitions/ that hold a page, each with the page folders inside it. */
  competitions: ReadonlyMap<string, ReadonlySet<string>>;
  /** Folder names under /tournaments/ that hold a page. */
  tournaments: ReadonlySet<string>;
  /** Folder names under /register/ that hold a page. */
  register: ReadonlySet<string>;
}

export function buildTournamentRedirects(built: BuiltPages, options: { max: number; takenFrom?: ReadonlySet<string> }): { rules: TournamentRedirect[]; left: number } {
  const slugs = [...built.competitions.keys()]
    .filter((s) => s !== 'rankings' && TOURNAMENT_SLUG_PATTERN.test(s) && !RESERVED_TOURNAMENT_SLUGS.has(s) && !built.tournaments.has(s))
    .sort();
  const own = slugs.map((s) => ({ from: tournamentPath(s), to: competitionTournamentPath(s), status: 308 as const }));
  const tabs = slugs.flatMap((s) => [
    ...TABS.map((tab) => ({ from: path(`/tournaments/${s}/${tab}/`), to: built.competitions.get(s)?.has(tab) ? path(`/competitions/${s}/${tab}/`) : competitionTournamentPath(s), status: 308 as const })),
    { from: path(`/tournaments/${s}/register/`), to: built.register.has(s) ? path(`/register/${s}/`) : competitionTournamentPath(s), status: 308 as const },
  ]);
  const all = [...own, ...tabs].filter((r) => !options.takenFrom?.has(r.from));
  const rules = all.slice(0, Math.max(0, options.max));
  return { rules, left: all.length - rules.length };
}
