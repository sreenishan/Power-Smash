// SiteContentBackend over Supabase PostgREST (the Vercel admin function only; secret key, service_role). Reads select explicit columns
// (never select *); writes are only the owner functions of migration 0041, with the VERIFIED actor id as p_actor. The deps are the same
// `select` and `rpc` the other areas get from src/lib/admin/supabase-store.ts, plus its poster copy (private upload -> public poster
// bucket, D-139) and the public picture address, so the Home page photo uses the existing Storage set-up (0030) and nothing new.
import type { StoredHeroImage } from '../../site-content/rules';
import type { GalleryLabel, GalleryVideo } from '../../site-content/types';
import type { SiteContentBackend, StoredSiteContent } from './types';

export interface SupabaseSiteContentDeps {
  select: <T>(table: string, query: string) => Promise<T[]>;
  rpc: <T>(name: string, args: Record<string, unknown>) => Promise<T>;
  /** Copies a private poster upload to the public poster bucket (copyPosterToPublic in supabase-store.ts); true = it is there. */
  publishUpload: (posterId: string) => Promise<boolean>;
  /** The public address of a picture in the poster bucket (publicPosterUrl with the project address), or null. */
  viewUrl: (path: string) => string | null;
}

/** The explicit columns the admin reads (service role). */
export const SITE_CONTENT_ADMIN_COLUMNS = {
  site_content: 'services,pricing,contact,media',
  gallery_videos: 'video_id,title,label,tournament,year,is_short,featured,position',
} as const;

type GalleryDb = { video_id: string; title: string; label: string; tournament: string | null; year: number | null; is_short: boolean; featured: boolean; position: number };

const videoOf = (r: GalleryDb): GalleryVideo => ({
  videoId: String(r.video_id),
  title: String(r.title),
  label: r.label as GalleryLabel,
  tournament: r.tournament === null ? null : String(r.tournament),
  year: r.year === null ? null : Number(r.year),
  isShort: r.is_short === true,
  featured: r.featured === true,
});

export function createSupabaseSiteContentBackend(deps: SupabaseSiteContentDeps): SiteContentBackend {
  const { select, rpc } = deps;
  return {
    load: async () => {
      const [row] = await select<Partial<StoredSiteContent>>('site_content', `select=${SITE_CONTENT_ADMIN_COLUMNS.site_content}&id=eq.1&limit=1`);
      return { services: row?.services ?? null, pricing: row?.pricing ?? null, contact: row?.contact ?? null, media: row?.media ?? null };
    },
    save: (a, parts, reason) =>
      rpc<{ fields: string[] }>('admin_save_site_content', { p_actor: a.userId, p_services: parts.services, p_pricing: parts.pricing, p_contact: parts.contact, p_reason: reason }),
    // at most 120 rows (the SQL check): one page is enough
    loadGallery: async () => (await select<GalleryDb>('gallery_videos', `select=${SITE_CONTENT_ADMIN_COLUMNS.gallery_videos}&order=position.asc&limit=200`)).map(videoOf),
    saveGallery: (a, videos, reason) =>
      rpc<{ fields: string[] }>('admin_save_gallery', {
        p_actor: a.userId,
        p_videos: videos.map((v) => ({ videoId: v.videoId, title: v.title, label: v.label, tournament: v.tournament, year: v.year, isShort: v.isShort, featured: v.featured })),
        p_reason: reason,
      }),
    publishUpload: (posterId) => deps.publishUpload(posterId),
    saveMedia: (a, heroImage: StoredHeroImage | null, reason) =>
      rpc<{ fields: string[] }>('admin_save_site_media', { p_actor: a.userId, p_media: heroImage === null ? null : { heroImage: { path: heroImage.path, alt: heroImage.alt } }, p_reason: reason }),
    viewUrl: (path) => deps.viewUrl(path),
  };
}
