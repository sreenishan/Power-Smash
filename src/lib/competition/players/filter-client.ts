// "Find a player" on /players/: hides the names that do not fit the typed text. Only the list already printed on the page is searched
// (confirmed adults with a page, D-012); nothing is fetched, stored or sent. Without JavaScript the box stays hidden and the list is whole.
import { includesAtBoundary, normaliseQuery } from '../../archive/search';

/** True when every typed word appears in the printed name, club or district. */
export function fitsQuery(haystack: string, query: string): boolean {
  const text = normaliseQuery(haystack);
  return normaliseQuery(query)
    .split(' ')
    .filter(Boolean)
    .every((word) => includesAtBoundary(text, word));
}

export function installPlayerFilter(doc: Document): void {
  const box = doc.querySelector<HTMLInputElement>('input[data-player-filter]');
  const status = doc.querySelector<HTMLElement>('[data-player-status]');
  const form = box?.closest<HTMLElement>('[data-player-search]');
  if (!box || !status || !form) return;
  form.hidden = false;
  const rows = Array.from(doc.querySelectorAll<HTMLElement>('[data-player]'));
  const letters = Array.from(doc.querySelectorAll<HTMLElement>('[data-player-letter]'));
  const jump = doc.querySelector<HTMLElement>('[data-player-jump]');
  const run = (): void => {
    const query = box.value.trim();
    let shown = 0;
    for (const row of rows) {
      row.hidden = query !== '' && !fitsQuery(row.dataset.player ?? '', query);
      if (!row.hidden) shown += 1;
    }
    for (const letter of letters) letter.hidden = !letter.querySelector('[data-player]:not([hidden])');
    if (jump) jump.hidden = query !== '';
    status.textContent = query === '' ? '' : shown === 0 ? 'No player on this page fits that.' : `${shown} ${shown === 1 ? 'player' : 'players'} found`;
  };
  box.addEventListener('input', run);
  run(); // the browser may restore the typed text after "Back"
}
