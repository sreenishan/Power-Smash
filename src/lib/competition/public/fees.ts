// The entry fee of each event in words (D-170). The owner sets it per event (Registrations); an organizer's fees differ from event to event,
// so one text for the whole tournament is shown only where the events do not say it themselves. Integer paise in, never a guessed amount.
import { formatInr } from '../../money';
import { isDoublesCategory } from './protect';

/** The database allows 1 paisa to ten lakh rupees; anything else is not shown. */
export function validFee(paise: unknown): paise is number {
  return typeof paise === 'number' && Number.isSafeInteger(paise) && paise >= 1 && paise <= 100_000_000;
}

const rupees = (paise: number): string => formatInr(paise, { trimZeroPaise: true });
const unit = (category: string): string => (isDoublesCategory(category) ? 'per pair' : 'per player');

/** "₹800 per player", "₹1,200 per pair"; null without a fee. */
export function eventFeeText(category: string, paise: number | null): string | null {
  return paise === null ? null : `${rupees(paise)} ${unit(category)}`;
}

type FeeEvent = { category: string; feePaise?: number | null };

/** Every event says its own fee: the organizer's one text for the whole tournament is then left out, so the two never disagree. */
export function everyEventHasFee(events: readonly FeeEvent[]): boolean {
  return events.length > 0 && events.every((e) => typeof e.feePaise === 'number');
}

/** One line for a tournament's card: "₹800 per player", "₹500", "₹500 to ₹1,200". Null unless every event has a fee. */
export function tournamentFeeText(events: readonly FeeEvent[]): string | null {
  if (!everyEventHasFee(events)) return null;
  const fees = events.map((e) => e.feePaise as number);
  const low = Math.min(...fees);
  const high = Math.max(...fees);
  if (low !== high) return `${rupees(low)} to ${rupees(high)}`;
  const units = new Set(events.map((e) => unit(e.category)));
  return units.size === 1 ? `${rupees(low)} ${[...units][0]}` : rupees(low);
}
