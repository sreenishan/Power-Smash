// One icon per coverage service (D-173), from the site's one icon set (Lucide).
import Trophy from '@lucide/astro/icons/trophy';
import Medal from '@lucide/astro/icons/medal';
import Sparkles from '@lucide/astro/icons/sparkles';
import Smartphone from '@lucide/astro/icons/smartphone';
import Megaphone from '@lucide/astro/icons/megaphone';
import type { ServiceKey } from '../../lib/site-content/types';

export const SERVICE_ICONS: Readonly<Record<ServiceKey, typeof Trophy>> = {
  tournament: Trophy,
  knockouts: Medal,
  highlights: Sparkles,
  rallies: Smartphone,
  promotion: Megaphone,
};

/** The in-page anchor of each service on /services/ (stable, so Home cards and the footer can link to a section). */
export const SERVICE_ANCHORS: Readonly<Record<ServiceKey, string>> = {
  tournament: 'tournament-coverage',
  knockouts: 'knockout-videos',
  highlights: 'match-highlights',
  rallies: 'rally-shorts',
  promotion: 'academy-promotion',
};
