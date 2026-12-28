// Keeps the tournament tickets true between two deploys (D-174). The pages are static: "In 2 days" and the Upcoming group are written at
// build time, so without this they stay until the next deploy. The ticket carries its dates in data attributes; in the browser the words,
// the parts that have run out (Register, last day, entry fee) and the group are brought to today's India date. Without JavaScript the
// ticket is as built. A device clock that is behind the build is never believed. No innerHTML.
import { daysBetween, isIsoDate, isOngoing, isUpcoming, todayIst } from './dates';
import type { TournamentFilterKeys } from './tournament-filters';

export type TicketPhase = 'ongoing' | 'upcoming' | 'past';

/** Where a tournament stands on an IST calendar date; `completed` when the organiser marked it so. */
export function ticketPhase(start: string, end: string | null, completed: boolean, today: string): TicketPhase {
  if (completed) return 'past';
  if (isOngoing(start, end, today)) return 'ongoing';
  return isUpcoming(start, end, today) ? 'upcoming' : 'past';
}

/** "Happening now", "Tomorrow", "In 4 days"; null when it is over or more than 30 days away. */
export function countdownWords(start: string, phase: TicketPhase, today: string): string | null {
  if (phase === 'ongoing') return 'Happening now';
  if (phase === 'past') return null;
  const days = daysBetween(today, start);
  return days === 1 ? 'Tomorrow' : days <= 30 ? `In ${days} days` : null;
}

function refreshTicket(ticket: HTMLElement, today: string): TicketPhase | null {
  const { start, end, state, built } = ticket.dataset;
  if (!isIsoDate(start) || !isIsoDate(built) || today <= built) return null;
  const phase = ticketPhase(start, isIsoDate(end) ? end : null, state === 'completed', today);
  const chip = ticket.querySelector<HTMLElement>('[data-ticket-countdown]');
  if (chip) {
    const words = countdownWords(start, phase, today);
    chip.textContent = words ?? '';
    chip.hidden = words === null;
    chip.classList.toggle('ticket-now', phase === 'ongoing');
    chip.classList.toggle('ticket-soon', phase !== 'ongoing');
  }
  // each part names the last India date on which it is true
  for (const part of ticket.querySelectorAll<HTMLElement>('[data-ticket-last]')) if (today > (part.dataset.ticketLast ?? '')) part.hidden = true;
  if (phase !== 'upcoming') for (const words of ticket.querySelectorAll('[data-ticket-details]')) words.textContent = 'See details';
  if (phase === 'past') ticket.classList.add('is-quiet');
  return phase;
}

/** Puts a card of /tournaments/ under the heading it belongs to today, and keeps its filter status in step. */
function moveCard(card: HTMLElement, group: 'now' | 'past', root: Document, called: boolean): void {
  const list = root.querySelector<HTMLElement>(`[data-ticket-list="${group}"]`);
  if (!list || list.contains(card)) return;
  list.prepend(card);
  if (called) return;
  try {
    const keys = JSON.parse(card.dataset.keys ?? '') as TournamentFilterKeys;
    card.dataset.keys = JSON.stringify({ ...keys, status: group === 'now' ? 'on_now' : 'completed' });
  } catch {
    // a card without readable keys always shows; nothing to keep in step
  }
}

/** /tournaments/: call it before the filters start, so they read the refreshed cards. */
export function refreshTournamentList(root: Document = document, today: string = todayIst()): void {
  const moves: [HTMLElement, 'now' | 'past', string, boolean][] = [];
  for (const card of root.querySelectorAll<HTMLElement>('[data-tournament-card]')) {
    const ticket = card.querySelector<HTMLElement>('[data-ticket]');
    if (!ticket) continue;
    const phase = refreshTicket(ticket, today);
    // a cancelled or postponed tournament is never "Happening now", and its own word stays its filter status
    const called = ticket.dataset.state === 'cancelled' || ticket.dataset.state === 'postponed';
    if (phase === 'past') moves.push([card, 'past', ticket.dataset.start ?? '', called]);
    else if (phase === 'ongoing' && !called) moves.push([card, 'now', ticket.dataset.start ?? '', false]);
  }
  // the earliest goes in first, so the latest ends on top of Past
  moves.sort((a, b) => a[2].localeCompare(b[2]));
  for (const [card, group, , called] of moves) moveCard(card, group, root, called);
  for (const group of root.querySelectorAll<HTMLElement>('[data-tournament-group]')) group.hidden = !group.querySelector('[data-tournament-card]');
}

/** Home: a tournament that is over leaves "Upcoming"; when none is left the invitation to list one takes the place of the list. */
export function refreshUpcomingTeaser(root: Document = document, today: string = todayIst()): void {
  const teaser = root.querySelector<HTMLElement>('[data-upcoming-teaser]');
  if (!teaser) return;
  for (const ticket of teaser.querySelectorAll<HTMLElement>('[data-ticket]')) {
    if (refreshTicket(ticket, today) === 'past') ticket.closest('li')?.remove();
  }
  if (teaser.querySelector('[data-ticket]')) return;
  teaser.hidden = true;
  for (const el of root.querySelectorAll<HTMLElement>('[data-upcoming-none]')) el.hidden = false;
  root.querySelector('[data-upcoming-more]')?.classList.replace('mt-10', 'ps-more-grid-3');
}
