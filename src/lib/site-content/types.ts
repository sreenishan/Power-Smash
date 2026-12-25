// Website content the owner edits without code (D-173): the coverage services, the coverage charges, the video gallery and the
// public contact links. PURE types and constants, shared by the defaults (src/content/site-content.ts), the build loader
// (./source.ts), the admin and the SQL of the content migration. Nothing here talks to a network.
//
// Rules that keep the pages honest (power-smash-website-spec.md section 0, "Never fabricate"):
//   - every text is the owner's (or a neutral default that promises nothing the owner has not confirmed);
//   - money is integer paise (D-020): the one-day charge is a range the owner supplies, and travel and food are charged separately
//     with NO amount (the owner's brief, 2026-12-25: never invent a travel or food figure);
//   - a gallery video is a YouTube video id plus the owner's label; thumbnails come from YouTube's image host (already in the CSP).

/** The five coverage services, in the order the pages show them (the owner's brief, 2026-12-25). */
export const SERVICE_KEYS = ['tournament', 'knockouts', 'highlights', 'rallies', 'promotion'] as const;
export type ServiceKey = (typeof SERVICE_KEYS)[number];

export interface ServiceContent {
  readonly key: ServiceKey;
  /** Short name, e.g. "Match highlights". */
  readonly title: string;
  /** One or two sentences: what the service is. */
  readonly summary: string;
  /** "What you receive": short lines, each a plain statement of what the organiser gets. 1 to 6 lines. */
  readonly receives: readonly string[];
}

export interface PricingContent {
  /** The one-day coverage charge, lowest end of the range, in paise (owner input). */
  readonly dayChargeMinPaise: number;
  /** The one-day coverage charge, highest end of the range, in paise (owner input). Equal to the minimum = one fixed amount. */
  readonly dayChargeMaxPaise: number;
  /** What the range depends on, in the owner's words (e.g. "depending on the distance"). */
  readonly dayChargeBasis: string;
  /** The travel allowance line: how it is charged. NEVER an amount the owner has not given. */
  readonly travelNote: string;
  /** The food allowance line: how it is charged. NEVER an amount the owner has not given. */
  readonly foodNote: string;
  /** The honesty line under the charges: the estimate is confirmed only after a conversation. */
  readonly estimateNote: string;
}

/** Gallery labels (the brief's list, plus "Full match" and "Other" for videos that are none of these). */
export const GALLERY_LABELS = ['final', 'semifinal', 'quarterfinal', 'highlights', 'rally', 'match', 'other'] as const;
export type GalleryLabel = (typeof GALLERY_LABELS)[number];

/** How each label reads on the site. */
export const GALLERY_LABEL_TEXT: Readonly<Record<GalleryLabel, string>> = {
  final: 'Final',
  semifinal: 'Semifinal',
  quarterfinal: 'Quarterfinal',
  highlights: 'Highlights',
  rally: 'Rally Shorts',
  match: 'Full match',
  other: 'Other',
};

export interface GalleryVideo {
  /** The 11-character YouTube video id. */
  readonly videoId: string;
  /** The title the owner typed (usually the title as on YouTube, D-016). */
  readonly title: string;
  readonly label: GalleryLabel;
  /** Tournament or event name, as the owner words it; null = not tied to one tournament. */
  readonly tournament: string | null;
  /** The year of the event (for the year filter); null = not given. */
  readonly year: number | null;
  /** A vertical Short or Reel: shown in a tall frame and linked to youtube.com/shorts/<id>. */
  readonly isShort: boolean;
  /** Also shown in "Selected videos" on the Home page. */
  readonly featured: boolean;
}

export interface ContactLinks {
  readonly youtubeUrl: string;
  readonly instagramUrl: string;
  readonly facebookUrl: string;
  /** The WhatsApp community link (group invite or channel); null = hidden. */
  readonly whatsappCommunityUrl: string | null;
}

/** The one optional photo the owner uploads in the admin "Website" area (the Home page, reused on About; D-173). */
export interface SiteMedia {
  /** The public picture (the poster bucket of migration 0030) and its description for screen readers; null = no photo. */
  readonly heroImage: { readonly url: string; readonly alt: string } | null;
}

export interface SiteContent {
  readonly services: readonly ServiceContent[];
  readonly pricing: PricingContent;
  /** In the owner's order. Empty = the gallery falls back to the channel's latest uploads. */
  readonly gallery: readonly GalleryVideo[];
  readonly contact: ContactLinks;
  /** Absent in the file default (no photo); set when the content comes from the admin (PS_CONTENT_SOURCE=supabase). Absent = no photo. */
  readonly media?: SiteMedia;
}

/** Limits shared by the admin form, the request schema and the SQL checks. */
export const SITE_CONTENT_LIMITS = {
  serviceTitle: 60,
  serviceSummary: 400,
  receivesLines: 6,
  receivesLine: 120,
  pricingNote: 300,
  dayChargeMaxPaise: 10_000_000, // ₹1,00,000: a typo guard, not a business rule
  galleryVideos: 120,
  galleryTitle: 100,
  galleryTournament: 100,
  galleryYearMin: 2015,
  galleryYearMax: 2100,
  url: 300,
  /** The Home page photo's description for screen readers (D-173). */
  heroImageAlt: 150,
} as const;
