// YouTube channel feed proxy (D-173). Fetches the public Atom feed (no API key; no quota), parses the newest uploads with their
// gallery label and returns JSON. The feed is public and holds no personal data. Cached 30 minutes at the CDN edge.
// D-016: raw titles are shown unmodified; no view counts (not in the feed). Thumbnails are built from the video id on YouTube's image
// host (in img-src, src/lib/infra/headers.ts); parsing and labels live in src/lib/site-content/youtube-feed.ts.
import type { APIRoute } from 'astro';
import { FEED_URL, parseFeed, type FeedVideo } from '../../lib/site-content/youtube-feed';

export const prerender = false;

export type YtVideo = FeedVideo;

export const GET: APIRoute = async () => {
  const json = (body: unknown, extra?: Record<string, string>) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...extra },
    });

  try {
    const res = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'PowerSmash-Website/1.0 (+https://powersmash.in)' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return json({ videos: [] }, { 'Cache-Control': 'public, s-maxage=60' });
    const videos = parseFeed(await res.text());
    return json({ videos }, { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' });
  } catch {
    return json({ videos: [] }, { 'Cache-Control': 'public, s-maxage=60' });
  }
};
