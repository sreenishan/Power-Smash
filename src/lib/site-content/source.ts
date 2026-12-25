// Chooses where the website content (services, coverage charges, video gallery, contact links; D-173) comes from for a build.
// DEFAULT = src/content/site-content.ts (builds and tests never touch a network). The owner's admin "Website" screens become the source
// only when PS_CONTENT_SOURCE is exactly "supabase" AND the project URL and the PUBLISHABLE key are set (same rule as PS_LIVE_SOURCE,
// src/lib/live/source.ts). Then the two api views of migration 0041 are read (explicit columns, publishable key, `accept-profile: api`);
// a part the owner never saved (or reset) is NULL there and falls back to the file's default wording for that part.
// A failed or malformed read FAILS the build: it never silently shows old or empty content.
import { defaultSiteContent } from '../../content/site-content';
import { publicPosterUrl } from '../contracts/poster';
import { contactProblems, galleryProblems, mediaProblems, pricingProblems, servicesProblems, type StoredHeroImage } from './rules';
import { SITE_CONTENT_LIMITS, type ContactLinks, type GalleryVideo, type PricingContent, type ServiceContent, type SiteContent, type SiteMedia } from './types';

export type EnvLike = Readonly<Record<string, string | undefined>>;
export type SiteContentSourceId = 'file' | 'supabase';

/** api.public_site_content and api.public_gallery_videos (0041): names and explicit columns, kept in step with the SQL by a test. */
export const SITE_CONTENT_VIEWS = {
  content: { name: 'public_site_content', columns: ['services', 'pricing', 'contact', 'media'] },
  gallery: { name: 'public_gallery_videos', columns: ['video_id', 'title', 'label', 'tournament', 'year', 'is_short', 'featured', 'position'] },
} as const;

export function siteContentSourceOf(env: EnvLike): { id: SiteContentSourceId; url: string; key: string } {
  const url = (env.PUBLIC_SUPABASE_URL ?? '').trim();
  const key = (env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  return env.PS_CONTENT_SOURCE === 'supabase' && url && key ? { id: 'supabase', url, key } : { id: 'file', url: '', key: '' };
}

let cached: Promise<{ source: SiteContentSourceId; content: SiteContent }> | null = null;

/** The content for this build, read once per build (every page shares the same answer). Tests call readSiteContent instead. */
export function loadSiteContent(): Promise<{ source: SiteContentSourceId; content: SiteContent }> {
  cached ??= readSiteContent(readEnv(), fetch);
  return cached;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export async function readSiteContent(env: EnvLike, fetchImpl: typeof fetch): Promise<{ source: SiteContentSourceId; content: SiteContent }> {
  const src = siteContentSourceOf(env);
  if (src.id === 'file') return { source: 'file', content: defaultSiteContent };
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(src.url)) throw new Error('site content: PUBLIC_SUPABASE_URL is not a Supabase project address');
  const get = async (view: string, query: string): Promise<unknown[]> => {
    const res = await fetchImpl(`${src.url.replace(/\/+$/, '')}/rest/v1/${view}?${query}`, {
      method: 'GET',
      headers: { apikey: src.key, accept: 'application/json', 'accept-profile': 'api' },
    });
    // the status only: a response body can echo request details
    if (!res.ok) throw new Error(`site content: reading api.${view} failed with HTTP ${res.status}`);
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new Error(`site content: api.${view} did not answer with JSON`);
    }
    if (!Array.isArray(body)) throw new Error(`site content: api.${view} did not return a list`);
    return body;
  };
  const { content: cv, gallery: gv } = SITE_CONTENT_VIEWS;
  const [contentRows, galleryRows] = await Promise.all([
    get(cv.name, `select=${cv.columns.join(',')}&limit=1`),
    // one more than the limit, so a list that is too long is reported instead of cut short
    get(gv.name, `select=${gv.columns.join(',')}&order=position.asc&limit=${SITE_CONTENT_LIMITS.galleryVideos + 1}`),
  ]);
  const row = contentRows[0];
  if (!isRecord(row)) throw new Error(`site content: api.${cv.name} returned no row (migration 0041 seeds exactly one)`);

  // NULL = the owner never saved this part (or reset it): the file's default wording is used for that part only
  const services = row.services ?? null;
  const pricing = row.pricing ?? null;
  const contact = row.contact ?? null;
  const media = row.media ?? null;
  const gallery = galleryRows.map((r) => {
    const g = isRecord(r) ? r : {};
    return { videoId: g.video_id, title: g.title, label: g.label, tournament: g.tournament ?? null, year: g.year ?? null, isShort: g.is_short, featured: g.featured };
  });
  const mediaIssues = mediaProblems(media);
  // the photo's address is built only from a checked picture name (src/lib/contracts/poster.ts refuses anything else)
  const heroImage = media === null || mediaIssues.length > 0 ? null : heroImageOf((media as { heroImage: StoredHeroImage }).heroImage, src.url);
  if (media !== null && mediaIssues.length === 0 && heroImage === null) mediaIssues.push('media: the photo address could not be built from PUBLIC_SUPABASE_URL.');
  const problems = [
    ...(services === null ? [] : servicesProblems(services)),
    ...(pricing === null ? [] : pricingProblems(pricing)),
    ...(contact === null ? [] : contactProblems(contact)),
    ...galleryProblems(gallery),
    ...mediaIssues,
  ];
  if (problems.length > 0) throw new Error(`site content: the database content has problems:\n- ${problems.join('\n- ')}`);

  const content: SiteContent = {
    services: services === null ? defaultSiteContent.services : (services as ServiceContent[]),
    pricing: pricing === null ? defaultSiteContent.pricing : (pricing as PricingContent),
    gallery: gallery as GalleryVideo[],
    contact: contact === null ? defaultSiteContent.contact : (contact as ContactLinks),
    media: { heroImage } satisfies SiteMedia,
  };
  return { source: 'supabase', content };
}

/** The public address of the stored photo (the poster bucket, src/lib/contracts/poster.ts), or null when it cannot be built. */
function heroImageOf(img: StoredHeroImage, supabaseUrl: string): SiteMedia['heroImage'] {
  const url = publicPosterUrl(supabaseUrl, img.path);
  return url === null ? null : { url, alt: img.alt };
}

function readEnv(): EnvLike {
  const meta = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const proc = typeof process !== 'undefined' ? process.env : {};
  return { ...meta, ...proc };
}
