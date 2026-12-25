// The video gallery (D-173): filters, the latest-uploads fallback and the click-to-load player.
//
// Privacy (D-016, the Privacy Policy's YouTube bullet): nothing is requested from YouTube's PLAYER until the visitor taps a video; the
// player is the privacy-enhanced youtube-nocookie.com embed, and its address is re-checked before the iframe is made. Thumbnails come
// from YouTube's image host (i.ytimg.com), which the Privacy Policy names. Every card is a real link to the video on YouTube, so the
// gallery works without JavaScript and a ctrl/middle click still opens YouTube.
//
// Markup contract (src/components/marketing/VideoGallery.astro renders the same structure on the server):
//   [data-gallery] with data-source="curated" | "feed" and data-limit
//     [data-gallery-toolbar]  filter chips [data-filter-label] and selects [data-filter-tournament], [data-filter-year]
//     [data-gallery-grid]     long-form cards       [data-gallery-shorts] vertical cards (inside [data-gallery-shorts-wrap])
//     [data-gallery-status]   polite live region    [data-gallery-empty] "nothing matches"
//   article[data-video-card] data-label data-tournament data-year, holding a[data-play="<id>"][data-title][data-short]
//   dialog[data-player] with [data-player-frame], [data-player-title], a[data-player-open], button[data-player-close]
import { isAllowedEmbedSrc } from '../lib/live-facade';

interface FeedVideo {
  id: string;
  title: string;
  published: string;
  url: string;
  thumbnail: string;
  label: string;
  isShort: boolean;
}

const LABEL_TEXT: Record<string, string> = {
  final: 'Final',
  semifinal: 'Semifinal',
  quarterfinal: 'Quarterfinal',
  highlights: 'Highlights',
  rally: 'Rally Shorts',
  match: 'Full match',
  other: 'Other',
};
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const SVG_NS = 'http://www.w3.org/2000/svg';

function embedSrc(id: string): string | null {
  if (!VIDEO_ID.test(id)) return null;
  const src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
  return isAllowedEmbedSrc(src) ? src : null;
}

function playIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M8 5.5v13l10.5-6.5z');
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function timeAgo(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const days = Math.floor((Date.now() - then) / 86_400_000);
  if (days < 1) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks} week${weeks > 1 ? 's' : ''} ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months > 1 ? 's' : ''} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years > 1 ? 's' : ''} ago`;
}

/** One card built with DOM calls only (never innerHTML): titles come from YouTube and are treated as plain text. */
function feedCard(v: FeedVideo): HTMLElement {
  const label = LABEL_TEXT[v.label] ? v.label : 'other';
  const card = el('article', `ps-video-card${v.isShort ? ' ps-video-card-short' : ''}`);
  card.dataset.videoCard = '';
  card.dataset.label = label;
  card.dataset.tournament = '';
  card.dataset.year = String(new Date(v.published).getFullYear() || '');

  const thumb = el('a', 'ps-video-thumb');
  thumb.href = v.isShort ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
  thumb.target = '_blank';
  thumb.rel = 'noopener';
  thumb.dataset.play = v.id;
  thumb.dataset.title = v.title;
  thumb.dataset.short = String(v.isShort);
  const img = el('img');
  img.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
  img.alt = '';
  img.width = 480;
  img.height = 360;
  img.loading = 'lazy';
  img.decoding = 'async';
  const badges = el('span', 'ps-video-badges');
  const badge = el('span', 'ps-video-label', LABEL_TEXT[label]);
  badge.dataset.label = label;
  badges.append(badge);
  const play = el('span', 'ps-video-play');
  play.append(playIcon());
  thumb.append(img, badges, play, el('span', 'sr-only', `Play: ${v.title}`));

  const body = el('div', 'ps-video-body');
  body.append(el('h3', 'ps-video-title', v.title));
  const meta = el('p', 'ps-video-meta');
  const when = timeAgo(v.published);
  if (when) meta.append(el('span', undefined, when));
  const yt = el('a', 'ps-video-yt', 'YouTube');
  yt.href = thumb.href;
  yt.target = '_blank';
  yt.rel = 'noopener';
  yt.append(el('span', 'sr-only', ` (opens ${v.title} in a new tab)`));
  meta.append(yt);
  body.append(meta);
  card.append(thumb, body);
  return card;
}

function installPlayer(): (id: string, title: string, short: boolean) => void {
  const dialog = document.querySelector<HTMLDialogElement>('dialog[data-player]');
  if (!dialog || typeof dialog.showModal !== 'function') return () => undefined;
  const frame = dialog.querySelector<HTMLElement>('[data-player-frame]');
  const titleEl = dialog.querySelector<HTMLElement>('[data-player-title]');
  const openLink = dialog.querySelector<HTMLAnchorElement>('a[data-player-open]');
  const closeBtn = dialog.querySelector<HTMLButtonElement>('button[data-player-close]');
  let opener: HTMLElement | null = null;

  const stop = () => frame?.replaceChildren();
  dialog.addEventListener('close', () => {
    stop();
    opener?.focus();
  });
  closeBtn?.addEventListener('click', () => dialog.close());
  // a click on the dimmed backdrop (the dialog box itself, outside its content) closes the player
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  return (id, title, short) => {
    const src = embedSrc(id);
    if (!src || !frame) return;
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = title || 'YouTube video player';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.replaceChildren(iframe);
    if (titleEl) titleEl.textContent = title;
    if (openLink) openLink.href = short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
    dialog.classList.toggle('is-short', short);
    dialog.showModal();
    closeBtn?.focus();
  };
}

function installFilters(gallery: HTMLElement): () => void {
  const toolbar = gallery.querySelector<HTMLElement>('[data-gallery-toolbar]');
  const status = gallery.querySelector<HTMLElement>('[data-gallery-status]');
  const empty = gallery.querySelector<HTMLElement>('[data-gallery-empty]');
  const shortsWrap = gallery.querySelector<HTMLElement>('[data-gallery-shorts-wrap]');
  const grid = gallery.querySelector<HTMLElement>('[data-gallery-grid]');
  const chips = Array.from(gallery.querySelectorAll<HTMLButtonElement>('[data-filter-label]'));
  const tournamentSel = gallery.querySelector<HTMLSelectElement>('[data-filter-tournament]');
  const yearSel = gallery.querySelector<HTMLSelectElement>('[data-filter-year]');
  let label = 'all';

  const cards = () => Array.from(gallery.querySelectorAll<HTMLElement>('[data-video-card]'));
  const apply = (announce: boolean) => {
    const tournament = tournamentSel?.value ?? '';
    const year = yearSel?.value ?? '';
    let shown = 0;
    let shortsShown = 0;
    let longShown = 0;
    const all = cards();
    for (const card of all) {
      const ok =
        (label === 'all' || card.dataset.label === label) &&
        (tournament === '' || card.dataset.tournament === tournament) &&
        (year === '' || card.dataset.year === year);
      card.hidden = !ok;
      if (ok) {
        shown += 1;
        if (card.classList.contains('ps-video-card-short')) shortsShown += 1;
        else longShown += 1;
      }
    }
    if (shortsWrap) shortsWrap.hidden = shortsShown === 0;
    if (grid) grid.hidden = longShown === 0;
    // "nothing matches" only when there are videos and the filters hide them all (an empty or failed feed has its own message)
    if (empty) empty.hidden = all.length === 0 || shown > 0;
    if (status && announce) status.textContent = `Showing ${shown} ${shown === 1 ? 'video' : 'videos'}.`;
  };
  const refreshCounts = () => {
    const all = cards();
    for (const chip of chips) {
      const key = chip.dataset.filterLabel ?? 'all';
      const n = key === 'all' ? all.length : all.filter((c) => c.dataset.label === key).length;
      const count = chip.querySelector<HTMLElement>('[data-count]');
      if (count) count.textContent = String(n);
      chip.hidden = key !== 'all' && n === 0;
    }
    if (toolbar) toolbar.hidden = all.length < 2;
    apply(false);
  };
  for (const chip of chips) {
    chip.addEventListener('click', () => {
      label = chip.dataset.filterLabel ?? 'all';
      for (const c of chips) c.setAttribute('aria-pressed', String(c === chip));
      apply(true);
    });
  }
  tournamentSel?.addEventListener('change', () => apply(true));
  yearSel?.addEventListener('change', () => apply(true));
  return refreshCounts;
}

async function loadFeed(gallery: HTMLElement, refresh: () => void): Promise<void> {
  const grid = gallery.querySelector<HTMLElement>('[data-gallery-grid]');
  const shorts = gallery.querySelector<HTMLElement>('[data-gallery-shorts]');
  const fallback = gallery.querySelector<HTMLElement>('[data-gallery-fallback]');
  const limit = Number(gallery.dataset.limit ?? '15') || 15;
  const shortsLimit = Number(gallery.dataset.shortsLimit ?? '8') || 8;
  try {
    const res = await fetch('/api/youtube-feed', { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error('feed');
    const body = (await res.json()) as { videos?: FeedVideo[] };
    const videos = (body.videos ?? []).filter((v) => typeof v?.id === 'string' && VIDEO_ID.test(v.id) && typeof v.title === 'string');
    if (videos.length === 0) throw new Error('empty');
    const long = videos.filter((v) => !v.isShort).slice(0, limit);
    const vertical = videos.filter((v) => v.isShort).slice(0, shortsLimit);
    grid?.replaceChildren(...long.map(feedCard));
    shorts?.replaceChildren(...vertical.map(feedCard));
    gallery.setAttribute('aria-busy', 'false');
    refresh();
  } catch {
    grid?.replaceChildren();
    shorts?.replaceChildren();
    gallery.setAttribute('aria-busy', 'false');
    if (fallback) fallback.hidden = false;
    refresh();
  }
}

export function installVideoGalleries(root: ParentNode = document): void {
  const play = installPlayer();
  for (const gallery of Array.from(root.querySelectorAll<HTMLElement>('[data-gallery]'))) {
    const refresh = installFilters(gallery);
    gallery.addEventListener('click', (event) => {
      const mouse = event as MouseEvent;
      if (mouse.defaultPrevented || mouse.button !== 0 || mouse.metaKey || mouse.ctrlKey || mouse.shiftKey || mouse.altKey) return;
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[data-play]');
      if (!link || !gallery.contains(link)) return;
      const id = link.dataset.play ?? '';
      if (!embedSrc(id)) return;
      event.preventDefault();
      play(id, link.dataset.title ?? '', link.dataset.short === 'true');
    });
    if (gallery.dataset.source === 'feed') void loadFeed(gallery, refresh);
    else refresh();
  }
}
