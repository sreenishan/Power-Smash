// Pure helpers of the admin "Website" screens (D-173): the form rows and what the store takes, the rupee boxes, the YouTube links, and
// the owner-facing sentences. No DOM, no network; tested in tests/site-content/website-logic.test.ts.
import { isVideoId, videoIdFrom } from '../../../lib/live/rules';
import { formatInr } from '../../../lib/money';
import { parseRupeesToPaise, rupeesInputFromPaise } from '../../../lib/pricing-admin/price-input';
import {
  SITE_CONTENT_MESSAGES,
  validatePricing,
  type ContactEditInput,
  type GalleryEditRow,
  type PricingEditInput,
  type ServiceEditInput,
} from '../../../lib/site-content/rules';
import { SITE_CONTENT_LIMITS, type ContactLinks, type GalleryLabel, type GalleryVideo, type PricingContent, type ServiceContent } from '../../../lib/site-content/types';

// Until the owner approves the build switch PS_CONTENT_SOURCE=supabase (D-173), the public pages still read src/content/site-content.ts,
// so the screens must not promise that a save reaches the site. Remove this note in the change that switches the source on.
export const CONTENT_SWITCH_NOTE =
  'Not on the site yet: the website still uses the wording written into its code. What you save here starts to show only after the one-time "Website content from the admin" switch is turned on (it needs your yes). After that, each save shows on the site after the next "Update the website".';

/** The reason kept in the record of changes for each save (the owner does not have to type one). */
export const REASONS = {
  gallery: 'Video gallery edited by owner',
  services: 'Website services edited by owner',
  servicesReset: 'Website services set back to the default wording',
  pricing: 'Coverage charges edited by owner',
  pricingReset: 'Coverage charges set back to the default wording',
  contact: 'Contact links edited by owner',
  contactReset: 'Contact links set back to the default links',
  photo: 'Home page photo set by owner',
  photoOff: 'Home page photo taken off by owner',
} as const;

/** The message after a save. */
export const savedText = (changed: boolean): string =>
  changed ? 'Saved in the admin. It is not on the site until the website content switch is on (see the note at the top).' : 'Nothing to change.';

let keySeq = 1;
/** A key for a list row that stays the same while rows move. */
export const newKey = (): number => keySeq++;

// ----------------------------------------------------------------------------- gallery

export interface GalleryRow {
  key: number;
  /** The 11-character video id (a pasted link is turned into the id when the video is added). */
  video: string;
  title: string;
  /** '' = not chosen yet (the owner chooses; nothing is guessed). */
  label: GalleryLabel | '';
  tournament: string;
  year: string;
  isShort: boolean;
  featured: boolean;
}

export const galleryRowsOf = (videos: readonly GalleryVideo[]): GalleryRow[] =>
  videos.map((v) => ({ key: newKey(), video: v.videoId, title: v.title, label: v.label, tournament: v.tournament ?? '', year: v.year === null ? '' : String(v.year), isShort: v.isShort, featured: v.featured }));

export const galleryInputOf = (rows: readonly GalleryRow[]): GalleryEditRow[] =>
  rows.map((r) => ({
    video: r.video,
    title: r.title,
    label: r.label,
    tournament: r.tournament.trim() === '' ? null : r.tournament,
    year: r.year.trim() === '' ? null : r.year,
    isShort: r.isShort,
    featured: r.featured,
  }));

/** "Add a video": the id from the pasted link or id, refused when it is not a YouTube video, already listed, or the list is full. */
export function newGalleryRow(pasted: string, rows: readonly GalleryRow[]): { ok: true; row: GalleryRow } | { ok: false; error: string } {
  if (rows.length >= SITE_CONTENT_LIMITS.galleryVideos) return { ok: false, error: SITE_CONTENT_MESSAGES.galleryTooMany };
  const id = videoIdFrom(pasted);
  if (id === null) return { ok: false, error: SITE_CONTENT_MESSAGES.video };
  if (rows.some((r) => videoIdFrom(r.video) === id)) return { ok: false, error: SITE_CONTENT_MESSAGES.videoTwice };
  // a youtube.com/shorts/ link is a vertical Short: the box is ticked for the owner, who can untick it
  const isShort = /\/shorts\//i.test(pasted);
  return { ok: true, row: { key: newKey(), video: id, title: '', label: '', tournament: '', year: '', isShort, featured: false } };
}

/** The video's picture on YouTube's image host (already allowed by the site's content rules), or null for a bad id. */
export const thumbnailOf = (id: string): string | null => (isVideoId(id) ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null);

/** The video on YouTube (a Short opens in the Shorts player), or null for a bad id. */
export const youtubeLinkOf = (id: string, isShort: boolean): string | null =>
  isVideoId(id) ? (isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`) : null;

/** Swap a row with its neighbour (by -1 up, +1 down); the list is unchanged at either end. */
export function moved<T>(rows: readonly T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (i < 0 || i >= rows.length || j < 0 || j >= rows.length) return [...rows];
  const out = [...rows];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

// ----------------------------------------------------------------------------- services

export interface ServiceForm {
  key: string;
  title: string;
  summary: string;
  receives: { key: number; text: string }[];
}

export const serviceFormsOf = (services: readonly ServiceContent[]): ServiceForm[] =>
  services.map((s) => ({ key: s.key, title: s.title, summary: s.summary, receives: s.receives.map((text) => ({ key: newKey(), text })) }));

export const servicesInputOf = (forms: readonly ServiceForm[]): ServiceEditInput[] =>
  forms.map((f) => ({ key: f.key, title: f.title, summary: f.summary, receives: f.receives.map((r) => r.text) }));

// ----------------------------------------------------------------------------- charges

export interface PricingForm {
  minRupees: string;
  maxRupees: string;
  dayChargeBasis: string;
  travelNote: string;
  foodNote: string;
  estimateNote: string;
}

export const pricingFormOf = (p: PricingContent): PricingForm => ({
  minRupees: rupeesInputFromPaise(p.dayChargeMinPaise),
  maxRupees: rupeesInputFromPaise(p.dayChargeMaxPaise),
  dayChargeBasis: p.dayChargeBasis,
  travelNote: p.travelNote,
  foodNote: p.foodNote,
  estimateNote: p.estimateNote,
});

/** The rupee boxes as integer paise (src/lib/pricing-admin/price-input.ts), checked with the shared rule; every problem at once. */
export function pricingInputOf(f: PricingForm): { ok: true; value: PricingEditInput } | { ok: false; errors: Record<string, string> } {
  const min = parseRupeesToPaise(f.minRupees);
  const max = parseRupeesToPaise(f.maxRupees);
  const typed: Record<string, string> = {};
  if (!min.ok) typed['pricing.dayChargeMinPaise'] = min.error;
  if (!max.ok) typed['pricing.dayChargeMaxPaise'] = max.error;
  // nothing is filled in for the owner: an empty box stays empty (0 is refused by the rule with its own sentence)
  const input: PricingEditInput = {
    dayChargeMinPaise: min.ok && min.paise !== null ? min.paise : 0,
    dayChargeMaxPaise: max.ok && max.paise !== null ? max.paise : 0,
    dayChargeBasis: f.dayChargeBasis,
    travelNote: f.travelNote,
    foodNote: f.foodNote,
    estimateNote: f.estimateNote,
  };
  const v = validatePricing(input);
  const errors = { ...(v.ok ? {} : v.errors), ...typed };
  return Object.keys(errors).length > 0 || !v.ok ? { ok: false, errors } : { ok: true, value: v.value };
}

/** "₹2,000 to ₹2,500", or one amount when both ends are the same. */
export function chargeText(p: Pick<PricingContent, 'dayChargeMinPaise' | 'dayChargeMaxPaise'>): string {
  const inr = (paise: number) => formatInr(paise, { trimZeroPaise: true });
  return p.dayChargeMinPaise === p.dayChargeMaxPaise ? inr(p.dayChargeMinPaise) : `${inr(p.dayChargeMinPaise)} to ${inr(p.dayChargeMaxPaise)}`;
}

// ----------------------------------------------------------------------------- contact links

export interface ContactForm {
  youtubeUrl: string;
  instagramUrl: string;
  facebookUrl: string;
  whatsappCommunityUrl: string;
}

export const contactFormOf = (c: ContactLinks): ContactForm => ({ youtubeUrl: c.youtubeUrl, instagramUrl: c.instagramUrl, facebookUrl: c.facebookUrl, whatsappCommunityUrl: c.whatsappCommunityUrl ?? '' });

export const contactInputOf = (f: ContactForm): ContactEditInput => ({
  youtubeUrl: f.youtubeUrl,
  instagramUrl: f.instagramUrl,
  facebookUrl: f.facebookUrl,
  whatsappCommunityUrl: f.whatsappCommunityUrl.trim() === '' ? null : f.whatsappCommunityUrl,
});

// ----------------------------------------------------------------------------- the Home page photo

/** The 32-hex upload id inside a stored picture name (`<id>.jpg`), or null. */
export const posterIdOfPath = (path: string): string | null => /^([0-9a-f]{32})\.jpg$/.exec(path)?.[1] ?? null;
