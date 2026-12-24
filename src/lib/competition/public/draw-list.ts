// The Draws table and the Seeded entries of a tournament (D-166). PURE, no names of its own: entries come from the page model.
import type { BracketRoundView, EntryItem } from '../../../components/competition/helpers';
import { eventProgress } from './overview';

export interface DrawRow {
  key: string;
  name: string;
  href: string;
  /** Lines of a knockout ("16"), "4 groups", or '' while there is no draw. */
  size: string;
  type: 'Knockout' | 'Round robin';
  stage: 'Main draw' | 'Group stage' | 'Knockout stage';
  /** Where the event stands, in words. */
  status: string;
}

interface DrawEvent {
  code: string;
  title: string;
  path: string;
  format: string;
  drawPublished: boolean;
  podium: unknown;
  groups: ReadonlyArray<{ complete: boolean }>;
  bracket: readonly BracketRoundView[] | null;
  matches: ReadonlyArray<{ status: string; confirmed: boolean; round?: string }>;
}

/** The lines of a knockout: twice the matches of its first round. The third-place match is no round of its own size. */
export function bracketSize(rounds: readonly BracketRoundView[] | null): number | null {
  const most = Math.max(0, ...(rounds ?? []).map((r) => r.matches.length));
  return most > 0 ? most * 2 : null;
}

/** One row per draw: an event with groups and then a knockout has two. */
export function drawRows(events: readonly DrawEvent[]): DrawRow[] {
  return events.flatMap((e): DrawRow[] => {
    const status = eventProgress(e);
    const size = bracketSize(e.bracket);
    const lines = size === null ? '' : `${size}`;
    if (e.format === 'knockout') return [{ key: e.code, name: e.title, href: e.bracket ? `${e.path}#draw-heading` : e.path, size: lines, type: 'Knockout', stage: 'Main draw', status }];
    const count = e.groups.length;
    const groups: DrawRow = {
      key: `${e.code}-groups`,
      name: e.title,
      href: count > 0 ? `${e.path}#groups-title` : e.path,
      size: count === 0 ? '' : `${count} ${count === 1 ? 'group' : 'groups'}`,
      type: 'Round robin',
      stage: e.format === 'round_robin' ? 'Main draw' : 'Group stage',
      status,
    };
    if (e.format === 'round_robin') return [groups];
    const isGroup = (m: { round?: string }): boolean => m.round === 'group' || m.round === 'league';
    const part = (matches: DrawEvent['matches'], done: boolean): string => eventProgress({ ...e, podium: done ? true : null, matches, groups: [], bracket: null });
    return [
      { ...groups, name: `${e.title}: groups`, status: part(e.matches.filter(isGroup), count > 0 && e.groups.every((g) => g.complete)) },
      { key: `${e.code}-knockout`, name: `${e.title}: knockout`, href: e.bracket ? `${e.path}#draw-heading` : e.path, size: lines, type: 'Knockout', stage: 'Knockout stage', status: e.bracket ? part(e.matches.filter((m) => !isGroup(m)), Boolean(e.podium)) : 'After the groups' },
    ];
  });
}

const seedOf = (e: EntryItem): number => (typeof e.seed === 'number' && Number.isInteger(e.seed) && e.seed > 0 ? e.seed : 0);

/** The events with seeds in their published draw, each with only its seeded entries. A junior event names nobody, so it is left out. */
export function seededEvents<T extends { junior: boolean; drawPublished: boolean; entries: readonly EntryItem[] }>(events: readonly T[]): { event: T; entries: EntryItem[] }[] {
  return events
    .filter((e) => !e.junior && e.drawPublished)
    .map((event) => ({ event, entries: event.entries.filter((x) => seedOf(x) > 0 && x.status !== 'withdrawn').sort((x, y) => seedOf(x) - seedOf(y)) }))
    .filter((x) => x.entries.length > 0);
}
