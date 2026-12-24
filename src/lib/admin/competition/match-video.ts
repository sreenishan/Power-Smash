// The YouTube link of one match (D-160), PURE: what the owner pasted becomes the 11-character video id and the second the match starts
// at. A court stream can last all day, so a start time in the link (t= or start=: 90, 90s, 1m30s, 1h2m3s) is kept. Anything that is not
// a YouTube link or id is refused in plain words; nothing is fetched and no title is read.
import { videoIdFrom } from '../../live/rules';
import type { MatchVideo } from './types';

/** The database's limit (0037): one day. */
export const MAX_START_SECONDS = 86_400;

export const MATCH_VIDEO_MESSAGES = {
  link: 'Paste the YouTube link of the video, for example from the Share button in YouTube.',
  start: 'The start time in the link is not clear. Use a link with a time like t=90 or t=1m30s, or take the time out.',
  late: 'The start time in the link is later than 24 hours. Check the link.',
} as const;

/** Seconds in "90", "90s", "1m30s" or "1h2m3s"; null when it is none of these. */
export function startSecondsFrom(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (/^\d{1,9}$/.test(t)) return Number(t);
  const m = /^(?:(\d{1,4})h)?(?:(\d{1,6})m)?(?:(\d{1,9})s)?$/.exec(t);
  if (!m || t === '') return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** The video in what the owner typed; empty text means "no video" (null). */
export function parseMatchVideo(input: string | null): { ok: true; video: MatchVideo | null } | { ok: false; message: string } {
  const text = input?.trim() ?? '';
  if (text === '') return { ok: true, video: null };
  const videoId = videoIdFrom(text);
  if (videoId === null) return { ok: false, message: MATCH_VIDEO_MESSAGES.link };
  if (text === videoId) return { ok: true, video: { videoId, startSeconds: null } };
  // videoIdFrom accepted it, so it is a real address (with or without https://)
  const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
  const raw = url.searchParams.get('t') ?? url.searchParams.get('start') ?? (/^#t=(.+)$/.exec(url.hash)?.[1] ?? null);
  if (raw === null || raw.trim() === '') return { ok: true, video: { videoId, startSeconds: null } };
  const startSeconds = startSecondsFrom(raw);
  if (startSeconds === null) return { ok: false, message: MATCH_VIDEO_MESSAGES.start };
  if (startSeconds > MAX_START_SECONDS) return { ok: false, message: MATCH_VIDEO_MESSAGES.late };
  return { ok: true, video: { videoId, startSeconds: startSeconds === 0 ? null : startSeconds } };
}
