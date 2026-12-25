// The admin "Website" area (D-173): the owner edits the coverage services, the coverage charges, the public contact links, the video
// gallery and the Home page photo without code. Rules: src/lib/site-content/rules.ts (shared with the build and the SQL of 0041).
// Each text part is stored as the owner saved it, or NULL = the website's default wording (src/content/site-content.ts).
import type { ContactEditInput, GalleryEditRow, PricingEditInput, ServiceEditInput, StoredHeroImage } from '../../site-content/rules';
import type { ContactLinks, GalleryVideo, PricingContent, ServiceContent } from '../../site-content/types';
import type { Actor, StoreResult } from '../types';

export const SITE_CONTENT_SECTIONS = ['services', 'pricing', 'contact'] as const;
export type SiteContentSection = (typeof SITE_CONTENT_SECTIONS)[number];

/** What the admin screens edit: each part as saved, or the website's default wording when nothing is saved for it. */
export interface SiteContentAdminView {
  services: ServiceContent[];
  pricing: PricingContent;
  contact: ContactLinks;
  /** true = the owner's saved text; false = the website's default wording (nothing saved yet, or reset). */
  saved: Record<SiteContentSection, boolean>;
  /** The Home page photo, or null. `viewUrl` is where the admin can show it (the public address; null in the preview). */
  heroImage: { path: string; alt: string; viewUrl: string | null } | null;
}

/** A save from the "Services and charges" or "Contact links" screen. Absent = leave that part as it is; null = back to the default wording. */
export interface SiteContentSaveInput {
  services?: ServiceEditInput[] | null;
  pricing?: PricingEditInput | null;
  contact?: ContactEditInput | null;
  reason: string;
}

export interface SiteContentSaveResult {
  content: SiteContentAdminView;
  /** The parts that changed (empty = nothing to change). */
  fields: SiteContentSection[];
}

export interface GallerySaveInput {
  videos: GalleryEditRow[];
  reason: string;
}

export interface GallerySaveResult {
  gallery: GalleryVideo[];
  /** ['videos'] when the list changed, else []. */
  fields: string[];
}

/** The Home page photo: the 32-hex id of the private upload (POST /api/poster-upload) and its description; null takes the photo off. */
export interface SiteMediaSaveInput {
  posterId: string | null;
  alt: string;
  reason: string;
}

export interface SiteMediaSaveResult {
  heroImage: SiteContentAdminView['heroImage'];
  /** ['media'] when the photo changed, else []. */
  fields: string[];
}

/** The store methods of the area (memory, Supabase and HTTP stores). */
export interface SiteContentAdminStore {
  getSiteContent(): Promise<StoreResult<SiteContentAdminView>>;
  saveSiteContent(actor: Actor, input: SiteContentSaveInput): Promise<StoreResult<SiteContentSaveResult>>;
  getGallery(): Promise<StoreResult<GalleryVideo[]>>;
  saveGallery(actor: Actor, input: GallerySaveInput): Promise<StoreResult<GallerySaveResult>>;
  saveSiteMedia(actor: Actor, input: SiteMediaSaveInput): Promise<StoreResult<SiteMediaSaveResult>>;
}

/** The stored row (public.site_content): a part is null when the owner never saved it, or reset it. */
export interface StoredSiteContent {
  services: unknown;
  pricing: unknown;
  contact: unknown;
  media: unknown;
}

/** The three text parts as the save function takes them (null = the default wording). */
export interface SiteContentParts {
  services: ServiceContent[] | null;
  pricing: PricingContent | null;
  contact: ContactLinks | null;
}

/** The data layer under the service: the memory backend (tests, preview) or Supabase (the owner functions of migration 0041). */
export interface SiteContentBackend {
  load(): Promise<StoredSiteContent>;
  /** Saves all three parts; answers which parts changed. Owner only, audited, marks the site dirty (as admin_save_site_content). */
  save(actor: Actor, parts: SiteContentParts, reason: string): Promise<{ fields: string[] }>;
  /** The gallery as stored, in the owner's order. */
  loadGallery(): Promise<GalleryVideo[]>;
  /** Replaces the whole gallery, in this order (as admin_save_gallery). */
  saveGallery(actor: Actor, videos: GalleryVideo[], reason: string): Promise<{ fields: string[] }>;
  /** Copies a private upload to the public poster bucket (Supabase Storage, as the tournament posters); true = it is there. */
  publishUpload(posterId: string): Promise<boolean>;
  /** Sets or clears the photo (as admin_save_site_media). */
  saveMedia(actor: Actor, heroImage: StoredHeroImage | null, reason: string): Promise<{ fields: string[] }>;
  /** Where the admin can show a stored picture, or null (the preview stores no picture). */
  viewUrl(path: string): string | null;
}

/** A refusal from a backend: the same codes as the admin store, and a plain sentence for the form when there is one. */
export class SiteContentError extends Error {
  constructor(
    readonly code: 'INVALID' | 'NOT_FOUND' | 'FORBIDDEN' | 'BACKEND_ERROR',
    readonly detail?: string,
  ) {
    super(code);
  }
}
