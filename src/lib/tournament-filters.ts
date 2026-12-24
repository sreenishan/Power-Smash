// The filter rule for /tournaments (spec 7.6: district, level, month, category; D-159: status, and district or city in one choice), shared by the page (which writes each card's keys
// into data attributes) and the small browser script (which hides cards that do not match). No imports, so the script stays tiny.

export type TournamentStatusKey = 'on_now' | 'upcoming' | 'completed' | 'cancelled';
/** "On now", never "Live": the page is a snapshot of the day it was built. */
const STATUS_LABEL: Readonly<Record<TournamentStatusKey, string>> = { on_now: 'On now', upcoming: 'Upcoming', completed: 'Completed', cancelled: 'Cancelled' };

/** The status choices some card really has, in this order. */
export function tournamentStatusChoices(keys: readonly { status?: TournamentStatusKey }[]): { value: TournamentStatusKey; label: string }[] {
  return (Object.keys(STATUS_LABEL) as TournamentStatusKey[]).filter((s) => keys.some((k) => k.status === s)).map((s) => ({ value: s, label: STATUS_LABEL[s] }));
}

/** The values one card can be filtered on. Text is trimmed; empty means "not stated". `month` is YYYY-MM of the first day. */
export interface TournamentFilterKeys {
  /** D-159: where it stood when the page was built (absent on a card without one: then only "all" matches). */
  status?: TournamentStatusKey;
  district: string;
  /** D-159: the city; the "District or city" choice matches either. */
  city?: string;
  level: string;
  month: string;
  categories: string[];
  /** D-141: the name and place in lower case, for the search box (absent on older cards: then only an empty search matches). */
  text?: string;
}

export type TournamentFilterName = 'status' | 'district' | 'level' | 'month' | 'category';
export const TOURNAMENT_FILTER_NAMES: readonly TournamentFilterName[] = ['status', 'district', 'level', 'month', 'category'];
export type TournamentFilters = Partial<Record<TournamentFilterName | 'q', string>>;

/** The search text a card is matched on: lower case, single spaces. */
export function searchText(...parts: Array<string | null | undefined>): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join(' ').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** True when a card matches every chosen filter (an empty or absent filter matches everything). */
export function matchesTournamentFilters(keys: TournamentFilterKeys, filters: TournamentFilters): boolean {
  if (filters.status && keys.status !== filters.status) return false;
  if (filters.district && keys.district !== filters.district && keys.city !== filters.district) return false;
  if (filters.level && keys.level !== filters.level) return false;
  if (filters.month && keys.month !== filters.month) return false;
  if (filters.category && !keys.categories.includes(filters.category)) return false;
  // D-141: every word typed must appear in the name or place
  const q = (filters.q ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (q && !q.split(' ').every((w) => (keys.text ?? '').includes(w))) return false;
  return true;
}
