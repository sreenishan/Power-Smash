// Saved drafts (D-141): a long form keeps what the visitor typed in THEIR OWN browser (localStorage), so a dropped signal, a closed
// tab or a phone call does not lose it. Only the fields the form lists in `draftFields` are kept: tournament details, never the
// contact person, phone, email or a consent tick (no personal data is stored on the device by us). Nothing is sent anywhere.
//  - Kept for 30 days, then ignored and removed. Removed after a successful send, and by "Start again".
//  - Every read is defensive: a broken, foreign or over-large entry is ignored. Storage blocked (private mode) = no drafts, no error.
import type { FieldValue, Values } from './types';

const PREFIX = 'ps-draft:';
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CHARS = 20_000;

interface Stored {
  v: 1;
  savedAt: number;
  values: Values;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function clean(value: unknown): FieldValue | undefined {
  if (typeof value === 'string') return value.slice(0, 2000);
  if (Array.isArray(value)) return value.filter((x): x is string => typeof x === 'string').slice(0, 50).map((x) => x.slice(0, 200));
  return undefined;
}

/** The saved values of the listed fields, or null (none, too old, broken). */
export function loadDraft(kind: string, fields: readonly string[], now = Date.now()): Values | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(PREFIX + kind);
    if (!raw || raw.length > MAX_CHARS) return null;
    const d = JSON.parse(raw) as Partial<Stored>;
    if (d.v !== 1 || typeof d.savedAt !== 'number' || now - d.savedAt > MAX_AGE_MS || now < d.savedAt - 60_000 || typeof d.values !== 'object' || d.values === null) {
      s.removeItem(PREFIX + kind);
      return null;
    }
    const out: Values = {};
    for (const f of fields) {
      const v = clean((d.values as Record<string, unknown>)[f]);
      if (v !== undefined && !(typeof v === 'string' && v === '') && !(Array.isArray(v) && v.length === 0)) out[f] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return null;
  }
}

/** Keeps the listed fields; removes the draft when they are all empty. */
export function saveDraft(kind: string, fields: readonly string[], values: Values, now = Date.now()): void {
  const s = storage();
  if (!s) return;
  const kept: Values = {};
  for (const f of fields) {
    const v = clean(values[f]);
    if (v !== undefined && !(typeof v === 'string' && v.trim() === '') && !(Array.isArray(v) && v.length === 0)) kept[f] = v;
  }
  try {
    if (Object.keys(kept).length === 0) s.removeItem(PREFIX + kind);
    else {
      const raw = JSON.stringify({ v: 1, savedAt: now, values: kept } satisfies Stored);
      if (raw.length <= MAX_CHARS) s.setItem(PREFIX + kind, raw);
    }
  } catch {
    // full or blocked storage: drafts are a convenience only
  }
}

export function clearDraft(kind: string): void {
  try {
    storage()?.removeItem(PREFIX + kind);
  } catch {
    // ignore
  }
}
