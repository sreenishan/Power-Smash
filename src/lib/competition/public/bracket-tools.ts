// D-151: the public draw's round buttons and "Find a player" (BracketView.astro has the markup, hidden until this runs).
export function initBracketTools(): void {
  const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  // D-151: jump to a round, and highlight the matches of a player whose printed name contains the typed text. Only names already
  // on the page are searched (a protected player reads "Protected player" in the page itself), and nothing is sent anywhere.
  for (const root of document.querySelectorAll<HTMLElement>('[data-bracket]')) {
    const tools = root.querySelector<HTMLElement>('[data-bracket-tools]');
    const scroller = root.querySelector<HTMLElement>('.ps-bracket-scroll');
    if (!tools || !scroller) continue;
    tools.hidden = false;
    for (const b of tools.querySelectorAll<HTMLButtonElement>('[data-jump]')) {
      b.addEventListener('click', () => {
        const col = root.querySelector<HTMLElement>(`[data-round="${b.dataset['jump']}"]`);
        if (col) scroller.scrollTo({ left: col.offsetLeft - scroller.offsetLeft, behavior });
      });
    }
    // D-156: print only this draw (the print styles in BracketView.astro hide the rest of the page while the attribute is set)
    tools.querySelector<HTMLButtonElement>('[data-print-draw]')?.addEventListener('click', () => {
      const html = document.documentElement;
      html.setAttribute('data-print-draw', '');
      window.addEventListener('afterprint', () => html.removeAttribute('data-print-draw'), { once: true });
      window.print();
    });
    const input = tools.querySelector<HTMLInputElement>('[data-find]');
    const count = tools.querySelector<HTMLElement>('[data-find-count]');
    const slots = [...root.querySelectorAll<HTMLElement>('.ps-bracket-slot')];
    input?.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let found: HTMLElement[] = [];
      for (const s of slots) {
        const names = [...s.querySelectorAll('.ps-bracket-name')].map((n) => (n.textContent ?? '').toLowerCase());
        const hit = q.length >= 2 && names.some((n) => n.includes(q));
        s.classList.toggle('is-found', hit);
        if (hit) found.push(s);
      }
      root.classList.toggle('is-finding', q.length >= 2);
      if (count) count.textContent = q.length < 2 ? '' : found.length === 0 ? 'No match in this draw.' : `${found.length} ${found.length === 1 ? 'match' : 'matches'} found.`;
      const first = found[0];
      if (first) scroller.scrollTo({ left: first.offsetLeft - scroller.offsetLeft - 16, behavior });
    });
  }
}
