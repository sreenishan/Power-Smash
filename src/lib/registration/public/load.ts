// Loads the registration pages ONCE per build (memoised). Empty when this build carries no registration pages
// (registrationInBuild: the strict release build while features.competitionPages or features.registrations is off), so no register
// folder is written at all. The competition site comes from the same memoised loader the competition pages use.
import { loadCompetitionSite } from '../../competition/public/load';
import type { EnvLike } from '../../competition/in-build';
import { registrationInBuild } from '../in-build';
import { buildRegistrationPages, type RegistrationPages } from './model';
import { selectRegistrationProvider, registrationSeedProvider, type RegistrationProvider } from './provider';

export interface RegistrationSite extends RegistrationPages {
  source: RegistrationProvider['id'];
}

let cached: Promise<RegistrationSite> | null = null;

export function loadRegistrationSite(env: EnvLike = readEnv()): Promise<RegistrationSite> {
  if (!cached) {
    cached = (async () => {
      if (!registrationInBuild(env)) return { source: 'supabase', tournaments: [], pages: [] } satisfies RegistrationSite;
      const provider = selectRegistrationProvider(env);
      const site = await loadCompetitionSite();
      try {
        return { source: provider.id, ...buildRegistrationPages(site, await provider.load()) };
      } catch (err) {
        // The competition pages fell back to their seed too: the sample form, marked as the seed (sample notice, refused by the strict
        // build). With real tournaments no form is made: made-up fees and payees never stand beside a real tournament.
        const sample = site.source === 'seed';
        console.warn(`registration: provider "${provider.id}" failed (${(err as Error).message}); ${sample ? 'falling back to seed data' : 'no registration pages in this build'}.`);
        if (!sample) return { source: provider.id, tournaments: [], pages: [] };
        return { source: registrationSeedProvider.id, ...buildRegistrationPages(site, await registrationSeedProvider.load()) };
      }
    })();
  }
  return cached;
}

/** For tests: forget the memoised pages. */
export function resetRegistrationSiteCache(): void {
  cached = null;
}

function readEnv(): EnvLike {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const proc = typeof process !== 'undefined' ? process.env : {};
  return { ...meta, ...proc };
}
