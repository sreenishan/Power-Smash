// zod schemas of the admin "Website" actions (D-173), added to the action table in src/lib/admin/handler.ts and the policy in
// src/lib/admin/policy.ts (owner only, aal2, writes audited). Generous bounds here: the exact rules, with plain-English refusals per field,
// are in src/lib/site-content/rules.ts (applied by the service before anything is stored) and again in the SQL of 0041.
import { z } from 'zod';

const reason = z.string().trim().min(3).max(500);
const text = (max: number) => z.string().max(max);

const service = z.object({ key: text(40), title: text(200), summary: text(1200), receives: z.array(text(400)).max(12) }).strict();
const paise = z.number().int().min(0).max(10_000_000_000);
const pricing = z
  .object({ dayChargeMinPaise: paise, dayChargeMaxPaise: paise, dayChargeBasis: text(900), travelNote: text(900), foodNote: text(900), estimateNote: text(900) })
  .strict();
const contact = z.object({ youtubeUrl: text(600), instagramUrl: text(600), facebookUrl: text(600), whatsappCommunityUrl: text(600).nullable() }).strict();
const galleryRow = z
  .object({
    video: text(300),
    title: text(400),
    label: text(40),
    tournament: text(400).nullable(),
    year: z.union([text(10), z.number().int()]).nullable(),
    isShort: z.boolean(),
    featured: z.boolean(),
  })
  .strict();

export const SITE_CONTENT_ACTION_SCHEMAS = {
  'website.content': z.object({}).strict(),
  // absent = leave that part as it is; null = back to the website's default wording
  'website.saveContent': z.object({ services: z.array(service).max(10).nullable().optional(), pricing: pricing.nullable().optional(), contact: contact.nullable().optional(), reason }).strict(),
  'website.gallery': z.object({}).strict(),
  'website.saveGallery': z.object({ videos: z.array(galleryRow).max(150), reason }).strict(),
  // a picture already uploaded privately (its 32 hex id, as the tournament posters); null takes the photo off
  'website.saveMedia': z.object({ posterId: z.string().regex(/^[0-9a-f]{32}$/).nullable(), alt: text(400), reason }).strict(),
} as const;

export type SiteContentActionName = keyof typeof SITE_CONTENT_ACTION_SCHEMAS;

/** read or write, for the policy table (every one owner only). */
export const SITE_CONTENT_ACTION_KINDS: Record<SiteContentActionName, 'read' | 'write'> = {
  'website.content': 'read',
  'website.saveContent': 'write',
  'website.gallery': 'read',
  'website.saveGallery': 'write',
  'website.saveMedia': 'write',
};

/** The owner functions of migration 0041 (their INVALID sentences are our own words, so they may reach the owner). */
export const SITE_CONTENT_RPCS = ['admin_save_site_content', 'admin_save_gallery', 'admin_save_site_media'] as const;
