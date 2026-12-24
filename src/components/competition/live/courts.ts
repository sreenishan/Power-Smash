// The Live courts page of one tournament (D-159): one card per court with the match on court (score, server), then "Up next" on that
// court. Progressive enhancement of LiveCourts.astro: without this script the page keeps the next matches as they were when it was built.
//   - The first answer of /api/live-scores/tournament/<id> replaces the printed cards; it is asked again about every minute while the
//     page is visible and a match is on court or planned for today, otherwise every five minutes.
//   - Every point comes through the Realtime topic live:all (there is no topic per tournament); rows of other tournaments are ignored.
//     The connection opens only on a playing day (data-rt-lazy), so a visitor of a finished tournament never holds one.
//   - Text only, names ready and masked, the same checks and the same freshness rule as every other live page (./client.ts).
import { el, follow, paceText, scoreTable, summaryText, type ClientMatch, type DocLike, type El } from './client';
import { compareCourts, UP_NEXT_PER_COURT, type UpNextJson } from '../../../lib/live-scores/up-next';
import { courtText } from '../helpers';

const ENDPOINT_RE = /^\/api\/live-scores\/tournament\/[0-9a-f-]{36}$/;
const TEXTS = ['id', 'court', 'when', 'title', 'sideA', 'sideB'] as const;

/** The next matches of an answer that have every field; anything else is ignored. */
export function nextOf(list: unknown): UpNextJson[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 200).filter((n): n is UpNextJson => {
    const x = (n ?? {}) as Record<string, unknown>;
    return TEXTS.every((k) => typeof x[k] === 'string') && typeof x.today === 'boolean';
  });
}

export interface CourtView {
  court: string;
  matches: ClientMatch[];
  next: UpNextJson[];
}

/** Every court with a match on it or one to come, in court order; on one court the match being played comes before a paused one. */
export function courtViews(matches: readonly ClientMatch[], next: readonly UpNextJson[]): CourtView[] {
  const courts = new Map<string, CourtView>();
  const at = (court: string): CourtView => {
    const name = court || courtText(null);
    const known = courts.get(name) ?? { court: name, matches: [], next: [] };
    courts.set(name, known);
    return known;
  };
  for (const m of [...matches].sort((a, b) => Number(b.isLive) - Number(a.isLive))) at(m.court).matches.push(m);
  for (const n of next) {
    const view = at(n.court);
    if (view.next.length < UP_NEXT_PER_COURT) view.next.push(n);
  }
  return [...courts.values()].sort((a, b) => compareCourts(a.court, b.court));
}

/** The one calm line above the courts. */
export function courtsSummary(matches: readonly ClientMatch[], next: readonly UpNextJson[]): string {
  if (matches.length > 0) return summaryText(matches);
  return next.length > 0 ? 'No match is being scored right now. The next matches are listed below.' : 'No match is being scored right now, and no more matches are planned.';
}

/** One court (the same shape as the printed cards of LiveCourts.astro). */
export function courtCard(doc: DocLike, view: CourtView): El {
  const card = el(doc, 'article', 'ps-card p-4 sm:p-5');
  card.setAttribute('data-court', view.court);
  const top = card.appendChild(el(doc, 'div', 'flex flex-wrap items-center justify-between gap-2'));
  top.appendChild(el(doc, 'h3', 'text-h4', view.court));
  const first = view.matches[0];
  top.appendChild(el(doc, 'span', `ps-chip ${first ? (first.isLive ? 'ps-chip-live' : 'ps-chip-ink') : 'ps-chip-neutral'}`, first ? first.statusText : 'No match now'));
  view.matches.forEach((m, i) => {
    const block = card.appendChild(el(doc, 'div', i === 0 ? 'mt-3' : 'mt-5'));
    block.setAttribute('data-live-match', m.id);
    // the chip above speaks for the first match; a second one on the same court says its own state in words
    block.appendChild(el(doc, 'p', 'text-small font-semibold text-fg-muted', [m.event, m.round, i > 0 ? m.statusText : ''].filter(Boolean).join(' · ')));
    scoreTable(doc, block, m);
  });
  if (view.next.length > 0) {
    card.appendChild(el(doc, 'h4', 'ps-courts-next-title', 'Up next'));
    const list = card.appendChild(el(doc, 'ol', 'ps-courts-next'));
    for (const n of view.next) {
      const li = list.appendChild(el(doc, 'li'));
      li.appendChild(el(doc, 'p', 'text-small text-fg-muted ps-num', `${n.when} · ${n.title}`));
      li.appendChild(el(doc, 'p', 'font-semibold', `${n.sideA} versus ${n.sideB}`));
    }
  }
  return card;
}

/** Wires the page's courts, if there are any. Called once by LiveCourts.astro. */
export function startLiveCourts(doc: Document = document): void {
  const root = doc.querySelector<HTMLElement>('[data-live-courts]');
  const summary = root?.querySelector<HTMLElement>('[data-live-summary]');
  const checked = root?.querySelector<HTMLElement>('[data-live-checked]');
  const list = root?.querySelector<HTMLElement>('[data-live-list]');
  const endpoint = root?.dataset.endpoint ?? '';
  if (!root || !summary || !checked || !list || !ENDPOINT_RE.test(endpoint)) return;
  const tournamentId = endpoint.slice(-36);
  let printed: unknown = [];
  try {
    printed = JSON.parse(root.dataset.next ?? '[]');
  } catch {
    // unreadable: the first answer brings the list
  }
  // a match that was on court never returns to "Up next", even when a cached answer still lists it there
  const played = new Set<string>();
  follow(doc, {
    root,
    topic: 'live:all',
    accept: (row) => row.tournament_id === tournamentId,
    start: { matches: [], upNext: nextOf(printed) },
    everyMinute: true,
    draw: (data, matches, rt) => {
      // switched off, or nothing answered yet: the printed page stays as it is
      if (!data.checkedAtText && matches.length === 0) return 0;
      for (const m of matches) played.add(m.id);
      const next = nextOf(data.upNext).filter((n) => !played.has(n.id));
      const text = courtsSummary(matches, next);
      // only a real change is announced
      if (summary.textContent !== text) summary.textContent = text;
      checked.textContent = paceText(data, rt);
      const fake = doc as unknown as DocLike;
      list.replaceChildren(
        ...courtViews(matches, next).map((view) => {
          const li = el(fake, 'li');
          li.appendChild(courtCard(fake, view));
          return li as unknown as Node;
        }),
      );
      return matches.length + next.filter((n) => n.today).length;
    },
  });
}
