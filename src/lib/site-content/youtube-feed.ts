// The channel's latest uploads from YouTube's PUBLIC Atom feed (no API key, no quota; D-016: raw titles, no view counts), and the
// gallery label read from each title (D-173). PURE: parsing and labelling are shared by /api/youtube-feed and the unit tests.
// The feed is used only while the owner's own gallery list (admin "Website" > Video gallery) is empty.
import type { GalleryLabel } from './types';

export const CHANNEL_ID = 'UCRhIwO47uhJIM5Iw4uybcFQ';
export const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
/** YouTube's feed carries the 15 newest uploads. */
export const MAX_FEED_VIDEOS = 15;

export interface FeedVideo {
  /** The 11-character YouTube video id. */
  readonly id: string;
  /** The raw title (D-016), entities decoded. */
  readonly title: string;
  /** ISO timestamp from the feed. */
  readonly published: string;
  /** The ordinary YouTube page for the video (a Short keeps its /shorts/ address). */
  readonly url: string;
  /** A thumbnail on YouTube's image host, built from the id (never a URL taken from the feed). */
  readonly thumbnail: string;
  readonly label: GalleryLabel;
  /** The feed links Shorts to youtube.com/shorts/<id>. */
  readonly isShort: boolean;
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function tagText(xml: string, tag: string): string {
  const escaped = tag.replace(/:/g, '\\:');
  const m = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`));
  return m ? decodeEntities(m[1]!.trim()) : '';
}

function alternateHref(xml: string): string {
  const m = xml.match(/<link\b[^>]*\brel="alternate"[^>]*\bhref="([^"]*)"/i) ?? xml.match(/<link\b[^>]*\bhref="([^"]*)"[^>]*\brel="alternate"/i);
  return m ? decodeEntities(m[1]!) : '';
}

/**
 * The gallery label a title most likely means. Knockout rounds first (final, semifinal, quarterfinal), then "highlights", then the
 * channel's short rally clips (no "vs" in the title), then a plain match, else "other". It only sorts videos into filters; the raw
 * title is always shown as it is.
 */
export function labelFromTitle(title: string): GalleryLabel {
  const t = title.toLowerCase();
  if (/\bsemi[\s-]?finals?\b|\bsemis\b|\bsf\b/.test(t)) return 'semifinal';
  if (/\bquarter[\s-]?finals?\b|\bquarters?\b|\bqf\b/.test(t)) return 'quarterfinal';
  if (/\bfinals?\b/.test(t)) return 'final';
  if (/\bhighlights?\b/.test(t)) return 'highlights';
  const isMatch = /\bvs\.?\b|\bversus\b/.test(t);
  if (!isMatch && /\b(rall(y|ies)|smash(es)?|drops?|dive|saves?|deception|placement|net shot|shorts?|reels?|trick shot)\b/.test(t)) return 'rally';
  if (isMatch) return 'match';
  return 'other';
}

export function thumbnailFor(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/** Parse the Atom feed text into at most `max` videos. Unknown or malformed entries are skipped, never guessed. */
export function parseFeed(xml: string, max = MAX_FEED_VIDEOS): FeedVideo[] {
  const out: FeedVideo[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const entry = m[1]!;
    const id = tagText(entry, 'yt:videoId');
    const title = tagText(entry, 'title');
    if (!VIDEO_ID.test(id) || title.length === 0) continue;
    const isShort = /\/shorts\//.test(alternateHref(entry));
    out.push({
      id,
      title,
      published: tagText(entry, 'published'),
      url: isShort ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      thumbnail: thumbnailFor(id),
      label: isShort ? (labelFromTitle(title) === 'other' ? 'rally' : labelFromTitle(title)) : labelFromTitle(title),
      isShort,
    });
    if (out.length >= max) break;
  }
  return out;
}
