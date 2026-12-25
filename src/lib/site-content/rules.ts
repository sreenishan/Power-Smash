// Website content rules (D-173). PURE: one module shared by the admin "Website" screens, the admin request handling (both stores), the
// build loader (./source.ts) and, rule for rule, the SQL of migration 0041 (admin_save_site_content, admin_save_gallery,
// admin_save_site_media; tests/supabase/site-content-migration.test.ts keeps the two in step). Nothing here talks to a network.
//
//  - services: exactly the five SERVICE_KEYS, in their fixed order; a name (1-60), a summary (1-400) and 1 to 6 "what you receive"
//    lines (1-120 each). Text typed over several lines is kept as one paragraph (every run of white space becomes one space).
//  - charges: whole paise (D-020), 0 < lowest <= highest <= the typo guard; the four notes are required (1-300 characters). Travel and
//    food are notes, never amounts (the owner's brief, 2026-12-25).
//  - contact links: https only, on the network's own address, rebuilt in ONE plain form (tracking parts such as ?si= or ?igsh= are
//    dropped): a YouTube channel (@handle or /channel/<id>), an Instagram profile, a Facebook page, and an optional WhatsApp community
//    invite (chat.whatsapp.com) or channel (whatsapp.com/channel). Never a wa.me link: it carries a phone number (D-029).
//  - gallery: at most 120 videos; each a YouTube video id (a pasted link is read with videoIdFrom, src/lib/live/rules.ts), no video twice,
//    the title as YouTube shows it (D-016: trimmed, 1-100, one line), a label from GALLERY_LABELS, an optional tournament (1-100) and
//    year (2015-2100).
//  - the Home page photo: a stored picture name `<32 hex>.jpg` in the public poster bucket (src/lib/contracts/poster.ts) and a
//    description for screen readers (1-150, one line).
// Every length counts characters the way PostgreSQL length() does (code points: an emoji is one).
import { posterFileOf, POSTER_FILE } from '../contracts/poster';
import { charCount, isVideoId, videoIdFrom } from '../live/rules';
import {
  GALLERY_LABELS,
  SERVICE_KEYS,
  SITE_CONTENT_LIMITS,
  type ContactLinks,
  type GalleryLabel,
  type GalleryVideo,
  type PricingContent,
  type ServiceContent,
} from './types';

const L = SITE_CONTENT_LIMITS;

export type ContentValidation<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

// Control characters: C0, DEL and C1, plus the Unicode line and paragraph separators (the same set as src/lib/live/rules.ts). Wider than
// the SQL check (`[[:cntrl:]]` under a UTF-8 locale), so the form never accepts a text the database would refuse with a vague error.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/** 1 to `max` characters (code points), no control characters. */
const fits = (text: string, max: number): boolean => {
  const n = charCount(text);
  return n >= 1 && n <= max && !CONTROL.test(text);
};
/** One line as typed: spaces at either end removed. */
const oneLine = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
/** A paragraph that may have been typed over several lines: every run of white space (line breaks too) becomes one space. */
const paragraph = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
/** A stored text: already trimmed, 1 to `max` characters, no control characters. */
const storedText = (v: unknown, max: number): v is string => typeof v === 'string' && v === v.trim() && fits(v, max);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const done = <T>(errors: Record<string, string>, value: T): ContentValidation<T> => (Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value });

export const SITE_CONTENT_MESSAGES = {
  servicesForm: 'The five services must all be there, in their fixed order. Open the screen again and make your change once more.',
  serviceTitle: `Type the name of the service (1 to ${L.serviceTitle} characters, one line).`,
  serviceSummary: `Write one or two sentences about the service (1 to ${L.serviceSummary} characters).`,
  receivesCount: `Give 1 to ${L.receivesLines} "what you receive" lines.`,
  receivesLine: `Type this line (1 to ${L.receivesLine} characters), or remove it.`,
  dayChargeMin: 'Type the lowest one-day charge in rupees, for example 2,000.',
  dayChargeMax: 'Type the highest one-day charge in rupees, for example 2,500. For one fixed charge, type the same amount in both boxes.',
  dayChargeOrder: 'The highest charge cannot be less than the lowest charge.',
  dayChargeTooHigh: 'That charge looks too large. Check the digits.',
  pricingNote: `Write this line (1 to ${L.pricingNote} characters). It cannot be left empty.`,
  youtubeUrl: 'Paste the link of your YouTube channel, for example https://www.youtube.com/@YourChannel.',
  instagramUrl: 'Paste the link of your Instagram profile, for example https://www.instagram.com/yourname/.',
  facebookUrl: 'Paste the link of your Facebook page, for example https://www.facebook.com/yourpage.',
  whatsappCommunityUrl: 'Paste your WhatsApp community invite link (https://chat.whatsapp.com/...) or channel link (https://whatsapp.com/channel/...), or leave it empty to hide it.',
  galleryTooMany: `At most ${L.galleryVideos} videos.`,
  video: 'Paste the YouTube link of the video, or its 11-character video id.',
  videoTwice: 'This video is already in the list.',
  galleryTitle: `Type the title exactly as YouTube shows it (1 to ${L.galleryTitle} characters, one line).`,
  label: 'Choose what kind of video this is.',
  tournament: `Type the tournament name (at most ${L.galleryTournament} characters, one line), or leave it empty.`,
  year: `Type the year as four digits (${L.galleryYearMin} to ${L.galleryYearMax}), or leave it empty.`,
  photo: 'Choose the photo again: the upload was not recognised.',
  photoAlt: `Describe the photo for people who cannot see it (1 to ${L.heroImageAlt} characters, one line), for example "Players shaking hands after a final".`,
} as const;
const M = SITE_CONTENT_MESSAGES;

// ----------------------------------------------------------------------------- services

/** One service as the admin form sends it. */
export interface ServiceEditInput {
  readonly key: string;
  readonly title: string;
  readonly summary: string;
  readonly receives: readonly string[];
}

/** Errors are keyed `services.form`, `services.<n>.title|summary|receives` and `services.<n>.receives.<m>` (n and m from 0). */
export function validateServices(input: readonly ServiceEditInput[]): ContentValidation<ServiceContent[]> {
  if (!Array.isArray(input) || input.length !== SERVICE_KEYS.length || input.some((s, i) => !isRecord(s) || s.key !== SERVICE_KEYS[i])) {
    return { ok: false, errors: { 'services.form': M.servicesForm } };
  }
  const errors: Record<string, string> = {};
  const value = input.map((s, i): ServiceContent => {
    const title = paragraph(s.title);
    if (!fits(title, L.serviceTitle)) errors[`services.${i}.title`] = M.serviceTitle;
    const summary = paragraph(s.summary);
    if (!fits(summary, L.serviceSummary)) errors[`services.${i}.summary`] = M.serviceSummary;
    const lines: readonly unknown[] = Array.isArray(s.receives) ? s.receives : [];
    if (lines.length < 1 || lines.length > L.receivesLines) errors[`services.${i}.receives`] = M.receivesCount;
    const receives = lines.map((r: unknown, j: number) => {
      const text = paragraph(r);
      if (!fits(text, L.receivesLine)) errors[`services.${i}.receives.${j}`] = M.receivesLine;
      return text;
    });
    return { key: SERVICE_KEYS[i]!, title, summary, receives };
  });
  return done(errors, value);
}

// ----------------------------------------------------------------------------- charges

/** The charges as the admin form sends them: the rupee boxes already turned into integer paise (src/lib/pricing-admin/price-input.ts). */
export interface PricingEditInput {
  readonly dayChargeMinPaise: number;
  readonly dayChargeMaxPaise: number;
  readonly dayChargeBasis: string;
  readonly travelNote: string;
  readonly foodNote: string;
  readonly estimateNote: string;
}

export const PRICING_NOTE_FIELDS = ['dayChargeBasis', 'travelNote', 'foodNote', 'estimateNote'] as const;
type PricingNoteField = (typeof PRICING_NOTE_FIELDS)[number];

const isWholePaise = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** Errors are keyed `pricing.<field>`. No amount is ever filled in: a missing charge is an error, never a default (D-020/D-021). */
export function validatePricing(input: PricingEditInput): ContentValidation<PricingContent> {
  const errors: Record<string, string> = {};
  const min = input.dayChargeMinPaise;
  const max = input.dayChargeMaxPaise;
  const minOk = isWholePaise(min) && min <= L.dayChargeMaxPaise;
  if (!isWholePaise(min)) errors['pricing.dayChargeMinPaise'] = M.dayChargeMin;
  else if (!minOk) errors['pricing.dayChargeMinPaise'] = M.dayChargeTooHigh;
  if (!isWholePaise(max)) errors['pricing.dayChargeMaxPaise'] = M.dayChargeMax;
  else if (max > L.dayChargeMaxPaise) errors['pricing.dayChargeMaxPaise'] = M.dayChargeTooHigh;
  else if (minOk && max < min) errors['pricing.dayChargeMaxPaise'] = M.dayChargeOrder;
  const notes = {} as Record<PricingNoteField, string>;
  for (const f of PRICING_NOTE_FIELDS) {
    notes[f] = paragraph(input[f]);
    if (!fits(notes[f], L.pricingNote)) errors[`pricing.${f}`] = M.pricingNote;
  }
  return done(errors, { dayChargeMinPaise: min, dayChargeMaxPaise: max, ...notes });
}

// ----------------------------------------------------------------------------- contact links

/**
 * The ONE plain form each link is stored in. The SQL of 0041 checks exactly these patterns (same text; PostgreSQL ARE and JavaScript
 * read them the same way), so what the admin saves is what the database accepts.
 */
export const CONTACT_LINK_SOURCES = {
  youtubeUrl: '^https://www\\.youtube\\.com/(@[A-Za-z0-9._-]{1,100}|channel/[A-Za-z0-9_-]{1,100})$',
  instagramUrl: '^https://www\\.instagram\\.com/[A-Za-z0-9._]{1,30}/$',
  facebookUrl: '^https://www\\.facebook\\.com/(profile\\.php\\?id=[0-9]{5,20}|(?!profile\\.php(/|$))[A-Za-z0-9._%-]{1,100}(/[A-Za-z0-9._%-]{1,100}){0,2})$',
  whatsappCommunityUrl: '^https://(chat\\.whatsapp\\.com/[A-Za-z0-9]{10,40}|whatsapp\\.com/channel/[A-Za-z0-9]{16,40})$',
} as const;
export type ContactLinkField = keyof typeof CONTACT_LINK_SOURCES;
export const CONTACT_LINK_FIELDS = Object.keys(CONTACT_LINK_SOURCES) as ContactLinkField[];
const PATTERN: Record<ContactLinkField, RegExp> = {
  youtubeUrl: new RegExp(CONTACT_LINK_SOURCES.youtubeUrl),
  instagramUrl: new RegExp(CONTACT_LINK_SOURCES.instagramUrl),
  facebookUrl: new RegExp(CONTACT_LINK_SOURCES.facebookUrl),
  whatsappCommunityUrl: new RegExp(CONTACT_LINK_SOURCES.whatsappCommunityUrl),
};

/** Is this a stored link in its plain form (the SQL pattern, at most SITE_CONTENT_LIMITS.url characters)? */
export const isPlainContactLink = (field: ContactLinkField, value: unknown): value is string =>
  typeof value === 'string' && value.length <= L.url && PATTERN[field].test(value);

/** What the owner pasted as an https address: a missing scheme means https; any other scheme, a user name, a password or a port is refused. */
function httpsAddress(input: string): URL | null {
  const text = input.trim();
  if (text === '' || text.length > 2 * L.url) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return null;
  return url;
}
const segmentsOf = (url: URL): string[] => url.pathname.split('/').filter(Boolean);
const plainOrNull = (field: ContactLinkField, candidate: string | null): string | null => (candidate !== null && isPlainContactLink(field, candidate) ? candidate : null);

/** A YouTube channel link in its plain form (`https://www.youtube.com/@handle` or `.../channel/<id>`); a tab such as /videos is dropped. */
export function youtubeChannelLink(input: string): string | null {
  const url = httpsAddress(input);
  if (!url || !['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) return null;
  const [first, second] = segmentsOf(url);
  const path = first?.startsWith('@') ? first : first === 'channel' && second ? `channel/${second}` : null;
  return plainOrNull('youtubeUrl', path === null ? null : `https://www.youtube.com/${path}`);
}

/** An Instagram profile link in its plain form (`https://www.instagram.com/<name>/`). */
export function instagramProfileLink(input: string): string | null {
  const url = httpsAddress(input);
  if (!url || !['instagram.com', 'www.instagram.com', 'm.instagram.com'].includes(url.hostname)) return null;
  const parts = segmentsOf(url);
  return plainOrNull('instagramUrl', parts.length === 1 ? `https://www.instagram.com/${parts[0]}/` : null);
}

/** A Facebook page link in its plain form: `https://www.facebook.com/<page>` (up to three parts) or `.../profile.php?id=<digits>`. */
export function facebookPageLink(input: string): string | null {
  const url = httpsAddress(input);
  if (!url || !['facebook.com', 'www.facebook.com', 'm.facebook.com', 'web.facebook.com'].includes(url.hostname)) return null;
  const parts = segmentsOf(url);
  if (parts[0] === 'profile.php') {
    const id = url.searchParams.get('id');
    return plainOrNull('facebookUrl', parts.length === 1 && id ? `https://www.facebook.com/profile.php?id=${id}` : null);
  }
  return plainOrNull('facebookUrl', parts.length >= 1 && parts.length <= 3 ? `https://www.facebook.com/${parts.join('/')}` : null);
}

/** A WhatsApp community invite (`https://chat.whatsapp.com/<code>`) or channel (`https://whatsapp.com/channel/<id>`) link; never wa.me. */
export function whatsappCommunityLink(input: string): string | null {
  const url = httpsAddress(input);
  if (!url) return null;
  const parts = segmentsOf(url);
  if (url.hostname === 'chat.whatsapp.com' && parts.length === 1) return plainOrNull('whatsappCommunityUrl', `https://chat.whatsapp.com/${parts[0]}`);
  if ((url.hostname === 'whatsapp.com' || url.hostname === 'www.whatsapp.com') && parts.length === 2 && parts[0] === 'channel') {
    return plainOrNull('whatsappCommunityUrl', `https://whatsapp.com/channel/${parts[1]}`);
  }
  return null;
}

/** The contact links as the admin form sends them; an empty community link means "hide it". */
export interface ContactEditInput {
  readonly youtubeUrl: string;
  readonly instagramUrl: string;
  readonly facebookUrl: string;
  readonly whatsappCommunityUrl: string | null;
}

/** Errors are keyed `contact.<field>`. */
export function validateContact(input: ContactEditInput): ContentValidation<ContactLinks> {
  const errors: Record<string, string> = {};
  const youtubeUrl = youtubeChannelLink(input.youtubeUrl ?? '');
  if (youtubeUrl === null) errors['contact.youtubeUrl'] = M.youtubeUrl;
  const instagramUrl = instagramProfileLink(input.instagramUrl ?? '');
  if (instagramUrl === null) errors['contact.instagramUrl'] = M.instagramUrl;
  const facebookUrl = facebookPageLink(input.facebookUrl ?? '');
  if (facebookUrl === null) errors['contact.facebookUrl'] = M.facebookUrl;
  const community = (input.whatsappCommunityUrl ?? '').trim();
  const whatsappCommunityUrl = community === '' ? null : whatsappCommunityLink(community);
  if (community !== '' && whatsappCommunityUrl === null) errors['contact.whatsappCommunityUrl'] = M.whatsappCommunityUrl;
  return done(errors, { youtubeUrl: youtubeUrl ?? '', instagramUrl: instagramUrl ?? '', facebookUrl: facebookUrl ?? '', whatsappCommunityUrl });
}

// ----------------------------------------------------------------------------- gallery

/** One gallery video as the admin form sends it: the link or id as pasted, the year as typed ('' or null = not given). */
export interface GalleryEditRow {
  readonly video: string;
  readonly title: string;
  readonly label: string;
  readonly tournament: string | null;
  readonly year: string | number | null;
  readonly isShort: boolean;
  readonly featured: boolean;
}

export const isGalleryLabel = (v: unknown): v is GalleryLabel => typeof v === 'string' && (GALLERY_LABELS as readonly string[]).includes(v);

function yearOf(v: string | number | null | undefined): { ok: true; year: number | null } | { ok: false } {
  if (v === null || v === undefined) return { ok: true, year: null };
  const text = typeof v === 'number' ? String(v) : String(v).trim();
  if (text === '') return { ok: true, year: null };
  if (!/^\d{4}$/.test(text)) return { ok: false };
  const year = Number(text);
  return year >= L.galleryYearMin && year <= L.galleryYearMax ? { ok: true, year } : { ok: false };
}

/** Errors are keyed `form` and `videos.<n>.video|title|label|tournament|year` (n from 0). */
export function validateGallery(rows: readonly GalleryEditRow[]): ContentValidation<GalleryVideo[]> {
  const errors: Record<string, string> = {};
  if (rows.length > L.galleryVideos) errors.form = M.galleryTooMany;
  const seen = new Set<string>();
  const value: GalleryVideo[] = [];
  rows.forEach((row, i) => {
    const videoId = videoIdFrom(typeof row.video === 'string' ? row.video : '');
    if (videoId === null) errors[`videos.${i}.video`] = M.video;
    else if (seen.has(videoId)) errors[`videos.${i}.video`] = M.videoTwice;
    else seen.add(videoId);
    // the title exactly as on YouTube (D-016): only the spaces at either end are removed
    const title = oneLine(row.title);
    if (!fits(title, L.galleryTitle)) errors[`videos.${i}.title`] = M.galleryTitle;
    if (!isGalleryLabel(row.label)) errors[`videos.${i}.label`] = M.label;
    const typed = oneLine(row.tournament ?? '');
    const tournament = typed === '' ? null : typed;
    if (tournament !== null && !fits(tournament, L.galleryTournament)) errors[`videos.${i}.tournament`] = M.tournament;
    const year = yearOf(row.year);
    if (!year.ok) errors[`videos.${i}.year`] = M.year;
    if (videoId !== null && isGalleryLabel(row.label) && year.ok) {
      value.push({ videoId, title, label: row.label, tournament, year: year.year, isShort: row.isShort === true, featured: row.featured === true });
    }
  });
  return done(errors, value);
}

/** A stored video back into the form's shape (the year as text). */
export const galleryEditRowOf = (v: GalleryVideo): GalleryEditRow => ({
  video: v.videoId,
  title: v.title,
  label: v.label,
  tournament: v.tournament,
  year: v.year === null ? null : String(v.year),
  isShort: v.isShort,
  featured: v.featured,
});

// ----------------------------------------------------------------------------- the Home page photo

/** The stored form of the photo (the `media` column of 0041): the picture's file name in the public poster bucket and its description. */
export interface StoredHeroImage {
  readonly path: string;
  readonly alt: string;
}

/** The photo as the admin sends it: the 32-hex id of the private upload (POST /api/poster-upload) and the description. Errors: `photo.*`. */
export function validateHeroImage(input: { posterId: string; alt: string }): ContentValidation<StoredHeroImage> {
  const errors: Record<string, string> = {};
  const id = typeof input.posterId === 'string' ? input.posterId : '';
  if (!/^[0-9a-f]{32}$/.test(id)) errors['photo.posterId'] = M.photo;
  const alt = oneLine(input.alt);
  if (!fits(alt, L.heroImageAlt)) errors['photo.alt'] = M.photoAlt;
  return done(errors, { path: posterFileOf(id), alt });
}

// ----------------------------------------------------------------------------- comparing

const stable = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(stable) : isRecord(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v;

/** The same content (object key order does not count; list order does). */
export const sameContent = (a: unknown, b: unknown): boolean => JSON.stringify(stable(a)) === JSON.stringify(stable(b));

// ----------------------------------------------------------------------------- stored values (the build reads these)

const unknownKeys = (v: Record<string, unknown>, allowed: readonly string[]): string[] => Object.keys(v).filter((k) => !allowed.includes(k));

/** Problems with stored services, as readable sentences (empty = fine). The build fails on them (it never shows half-checked content). */
export function servicesProblems(value: unknown): string[] {
  if (!Array.isArray(value)) return ['services must be a list of the five services.'];
  if (value.length !== SERVICE_KEYS.length) return [`services must hold exactly the ${SERVICE_KEYS.length} services (${SERVICE_KEYS.join(', ')}).`];
  const problems: string[] = [];
  value.forEach((s: unknown, i) => {
    const key = SERVICE_KEYS[i]!;
    if (!isRecord(s)) {
      problems.push(`Service ${i + 1}: not an object.`);
      return;
    }
    const extra = unknownKeys(s, ['key', 'title', 'summary', 'receives']);
    if (extra.length > 0) problems.push(`Service "${key}": unknown field ${extra.join(', ')}.`);
    if (s.key !== key) problems.push(`Service ${i + 1}: must be "${key}" (the five services in their fixed order).`);
    if (!storedText(s.title, L.serviceTitle)) problems.push(`Service "${key}": the name must be 1 to ${L.serviceTitle} characters on one line, with no spaces at either end.`);
    if (!storedText(s.summary, L.serviceSummary)) problems.push(`Service "${key}": the summary must be 1 to ${L.serviceSummary} characters with no line breaks or spaces at either end.`);
    const lines = s.receives;
    if (!Array.isArray(lines) || lines.length < 1 || lines.length > L.receivesLines) problems.push(`Service "${key}": "what you receive" must be 1 to ${L.receivesLines} lines.`);
    else if (!lines.every((x) => storedText(x, L.receivesLine))) problems.push(`Service "${key}": each "what you receive" line must be 1 to ${L.receivesLine} characters on one line.`);
  });
  return problems;
}

/** Problems with stored charges (empty = fine). */
export function pricingProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['pricing must be an object.'];
  const problems: string[] = [];
  const extra = unknownKeys(value, ['dayChargeMinPaise', 'dayChargeMaxPaise', ...PRICING_NOTE_FIELDS]);
  if (extra.length > 0) problems.push(`pricing: unknown field ${extra.join(', ')}.`);
  const min = value.dayChargeMinPaise;
  const max = value.dayChargeMaxPaise;
  if (!isWholePaise(min) || min > L.dayChargeMaxPaise || !isWholePaise(max) || max > L.dayChargeMaxPaise) {
    problems.push(`pricing: the one-day charge must be whole paise from 1 to ${L.dayChargeMaxPaise}.`);
  } else if (min > max) problems.push('pricing: the lowest one-day charge is more than the highest.');
  for (const f of PRICING_NOTE_FIELDS) {
    if (!storedText(value[f], L.pricingNote)) problems.push(`pricing: ${f} must be 1 to ${L.pricingNote} characters with no line breaks or spaces at either end.`);
  }
  return problems;
}

/** Problems with stored contact links (empty = fine). */
export function contactProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['contact must be an object.'];
  const problems: string[] = [];
  const extra = unknownKeys(value, CONTACT_LINK_FIELDS);
  if (extra.length > 0) problems.push(`contact: unknown field ${extra.join(', ')}.`);
  for (const f of ['youtubeUrl', 'instagramUrl', 'facebookUrl'] as const) {
    if (!isPlainContactLink(f, value[f])) problems.push(`contact: ${f} is not a plain link of the right kind.`);
  }
  if (value.whatsappCommunityUrl !== null && !isPlainContactLink('whatsappCommunityUrl', value.whatsappCommunityUrl)) {
    problems.push('contact: whatsappCommunityUrl must be a WhatsApp community invite or channel link, or null.');
  }
  return problems;
}

/** Problems with a stored gallery (empty = fine). */
export function galleryProblems(value: unknown): string[] {
  if (!Array.isArray(value)) return ['gallery must be a list.'];
  const problems: string[] = [];
  if (value.length > L.galleryVideos) problems.push(`At most ${L.galleryVideos} gallery videos.`);
  const seen = new Set<string>();
  value.forEach((v: unknown, i) => {
    if (!isRecord(v)) {
      problems.push(`Gallery video ${i + 1}: not an object.`);
      return;
    }
    const id = isVideoId(v.videoId) ? v.videoId : null;
    const name = id ?? `number ${i + 1}`;
    if (id === null) problems.push(`Gallery video ${name}: the video id must be 11 characters (letters, digits, - and _).`);
    else if (seen.has(id)) problems.push(`Gallery video ${name}: listed twice.`);
    else seen.add(id);
    if (!storedText(v.title, L.galleryTitle)) problems.push(`Gallery video ${name}: the title must be 1 to ${L.galleryTitle} characters on one line, with no spaces at either end.`);
    if (!isGalleryLabel(v.label)) problems.push(`Gallery video ${name}: the label must be one of ${GALLERY_LABELS.join(', ')}.`);
    if (v.tournament !== null && !storedText(v.tournament, L.galleryTournament)) problems.push(`Gallery video ${name}: the tournament must be 1 to ${L.galleryTournament} characters on one line, or null.`);
    if (v.year !== null && !(typeof v.year === 'number' && Number.isInteger(v.year) && v.year >= L.galleryYearMin && v.year <= L.galleryYearMax)) {
      problems.push(`Gallery video ${name}: the year must be ${L.galleryYearMin} to ${L.galleryYearMax}, or null.`);
    }
    if (typeof v.isShort !== 'boolean' || typeof v.featured !== 'boolean') problems.push(`Gallery video ${name}: isShort and featured must be true or false.`);
  });
  return problems;
}

/** Problems with the stored `media` value (null = no photo is fine). */
export function mediaProblems(value: unknown): string[] {
  if (value === null) return [];
  if (!isRecord(value)) return ['media must be an object or null.'];
  const extra = unknownKeys(value, ['heroImage']);
  if (extra.length > 0) return [`media: unknown field ${extra.join(', ')}.`];
  const img = value.heroImage;
  if (!isRecord(img) || unknownKeys(img, ['path', 'alt']).length > 0) return ['media: heroImage must be exactly a path and an alt text.'];
  const problems: string[] = [];
  if (typeof img.path !== 'string' || !POSTER_FILE.test(img.path)) problems.push('media: the photo path must be a stored picture name (32 hex characters and .jpg).');
  if (!storedText(img.alt, L.heroImageAlt)) problems.push(`media: the photo description must be 1 to ${L.heroImageAlt} characters on one line.`);
  return problems;
}
