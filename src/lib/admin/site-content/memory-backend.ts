// In-memory SiteContentBackend for tests and the no-backend admin preview (D-173). FICTIONAL seed: the text parts start empty (the
// website's default wording, as migration 0041 seeds them) and the gallery holds four invented videos with made-up 11-character ids.
// It mirrors the 0041 functions: owner only, a reason for every change, an unchanged save writes nothing, the audit holds the names of
// the changed parts and counts (never the wording, a link or a title), and every change marks the site dirty. No picture is stored.
import { sameContent, type StoredHeroImage } from '../../site-content/rules';
import type { ContactLinks, GalleryVideo, PricingContent, ServiceContent } from '../../site-content/types';
import type { Actor } from '../types';
import { SITE_CONTENT_SECTIONS, SiteContentError, type SiteContentBackend } from './types';

export interface MemorySiteContentState {
  /** The stand-in for public.site_content: each part null = the website's default wording. */
  stored: { services: ServiceContent[] | null; pricing: PricingContent | null; contact: ContactLinks | null; media: { heroImage: StoredHeroImage } | null };
  /** The stand-in for public.gallery_videos, in the owner's order. */
  gallery: GalleryVideo[];
}

/** FICTIONAL: invented titles and tournaments, made-up video ids (they open no real video). */
export function seedSiteContentState(): MemorySiteContentState {
  return {
    stored: { services: null, pricing: null, contact: null, media: null },
    gallery: [
      { videoId: 'AAAAAAAAAA1', title: 'Demo Shuttle Open 2026 | Final | Demo Player A vs Demo Player B', label: 'final', tournament: 'Demo Shuttle Open', year: 2026, isShort: false, featured: true },
      { videoId: 'AAAAAAAAAA2', title: 'Demo District Cup 2026 | Semifinal | Demo Pair C vs Demo Pair D', label: 'semifinal', tournament: 'Demo District Cup', year: 2026, isShort: false, featured: true },
      { videoId: 'AAAAAAAAAA3', title: 'Longest rally of the day | Demo Shuttle Open 2026', label: 'rally', tournament: 'Demo Shuttle Open', year: 2026, isShort: true, featured: false },
      { videoId: 'AAAAAAAAAA4', title: 'Demo Academy Trophy 2025 highlights', label: 'highlights', tournament: 'Demo Academy Trophy', year: 2025, isShort: false, featured: false },
    ],
  };
}

export interface MemorySiteContentOptions {
  state: () => MemorySiteContentState;
  audit: (actor: Actor, action: string, entity: string, entityId: string | null, reason: string | null) => void;
  markDirty: () => void;
  /** Who may change the content. Default: any actor whose role is 'owner' (app.require_owner). */
  isOwner?: (actor: Actor) => boolean;
}

const copy = <T>(v: T): T => (v === null ? v : (JSON.parse(JSON.stringify(v)) as T));

export function createMemorySiteContentBackend(opts: MemorySiteContentOptions): SiteContentBackend {
  const isOwner = opts.isOwner ?? ((a: Actor) => a.role === 'owner');
  const check = (actor: Actor, reason: string) => {
    if (!isOwner(actor)) throw new SiteContentError('FORBIDDEN');
    if (reason.trim() === '') throw new SiteContentError('INVALID', 'A change needs a reason.');
  };
  return {
    load: async () => copy(opts.state().stored),

    save: async (actor, parts, reason) => {
      check(actor, reason);
      const s = opts.state();
      const fields = SITE_CONTENT_SECTIONS.filter((k) => !sameContent(s.stored[k], parts[k]));
      if (fields.length === 0) return { fields: [] };
      s.stored = { ...s.stored, services: copy(parts.services), pricing: copy(parts.pricing), contact: copy(parts.contact) };
      const own = SITE_CONTENT_SECTIONS.filter((k) => parts[k] !== null);
      opts.audit(actor, 'website.save_content', 'site_content', '1', `${fields.join(', ')}; your own wording: ${own.length > 0 ? own.join(', ') : 'none (default wording)'}`);
      opts.markDirty();
      return { fields };
    },

    loadGallery: async () => copy(opts.state().gallery),

    saveGallery: async (actor, videos, reason) => {
      check(actor, reason);
      const s = opts.state();
      if (sameContent(s.gallery, videos)) return { fields: [] };
      s.gallery = copy(videos);
      const featured = videos.filter((v) => v.featured).length;
      const shorts = videos.filter((v) => v.isShort).length;
      opts.audit(actor, 'website.save_gallery', 'gallery_videos', null, `${videos.length} videos; ${featured} on the Home page; ${shorts} vertical`);
      opts.markDirty();
      return { fields: ['videos'] };
    },

    // the preview has no Storage: nothing to copy
    publishUpload: async () => true,

    saveMedia: async (actor, heroImage, reason) => {
      check(actor, reason);
      const s = opts.state();
      const next = heroImage === null ? null : { heroImage: { path: heroImage.path, alt: heroImage.alt } };
      if (sameContent(s.stored.media, next)) return { fields: [] };
      const before = s.stored.media?.heroImage.path ?? null;
      s.stored = { ...s.stored, media: next };
      opts.audit(actor, 'website.save_photo', 'site_content', '1', next === null ? `photo taken off (was ${before ?? 'none'})` : `photo ${next.heroImage.path}`);
      opts.markDirty();
      return { fields: ['media'] };
    },

    viewUrl: () => null,
  };
}
