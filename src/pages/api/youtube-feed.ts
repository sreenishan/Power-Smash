// YouTube channel RSS feed proxy. Fetches the public Atom feed (no API key; no quota), parses video entries
// and returns JSON. The RSS feed is public and contains no personal data. Cached 30 min at the CDN edge.
// D-016: raw titles are shown unmodified; no view counts (not in the feed); thumbnails served from i.ytimg.com
// (already in img-src CSP, see src/lib/infra/headers.ts).
import type { APIRoute } from 'astro';

export const prerender = false;

const CHANNEL_ID = 'UCRhIwO47uhJIM5Iw4uybcFQ';
const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
const MAX_VIDEOS = 12;

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function extractTag(xml: string, tag: string): string {
  const escaped = tag.replace(/:/g, '\\:');
  const m = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`));
  return m ? decodeEntities(m[1].trim()) : '';
}

function extractAttr(xml: string, tag: string, attr: string): string {
  const escaped = tag.replace(/:/g, '\\:');
  const m = xml.match(new RegExp(`<${escaped}[^>]*\\s${attr}="([^"]*)"[^>]*/?>`, 'i'));
  return m ? m[1] : '';
}

export interface YtVideo {
  id: string;
  title: string;
  published: string;
  url: string;
  thumbnail: string;
}

export const GET: APIRoute = async () => {
  const json = (body: unknown, extra?: Record<string, string>) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...extra },
    });

  try {
    const res = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'PowerSmash-Website/1.0 (+https://www.elitetournaments.in)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return json({ videos: [] });

    const xml = await res.text();
    const videos: YtVideo[] = [];

    for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const entry = m[1];
      const id = extractTag(entry, 'yt:videoId');
      const title = extractTag(entry, 'title');
      const published = extractTag(entry, 'published');
      const thumbnail =
        extractAttr(entry, 'media:thumbnail', 'url') ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

      if (id && title) {
        videos.push({ id, title, published, url: `https://www.youtube.com/watch?v=${id}`, thumbnail });
      }
      if (videos.length >= MAX_VIDEOS) break;
    }

    return json({ videos }, { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' });
  } catch {
    return json({ videos: [] });
  }
};
