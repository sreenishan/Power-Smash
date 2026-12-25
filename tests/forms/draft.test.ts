// D-141: the tournament form's saved draft: only listed fields, never contact data; 30 days; broken entries ignored.
import { beforeEach, describe, expect, it } from 'vitest';

// a plain in-memory localStorage (the test runner has no browser)
const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
};
declare const window: { localStorage: { getItem(k: string): string | null; setItem(k: string, v: string): void; clear(): void } };
import { clearDraft, loadDraft, saveDraft } from '../../src/lib/forms/draft';
import { DRAFT_FIELDS } from '../../src/lib/forms/defs/tournament';
import { tournamentSubmissionForm } from '../../src/lib/forms/defs/tournament';

const form = tournamentSubmissionForm({ publicContactText: 'Fake consent text' });
const FIELDS = DRAFT_FIELDS;
const NOW = Date.UTC(2026, 11, 19);

describe('saved drafts (D-141)', () => {
  beforeEach(() => window.localStorage.clear());

  it('the tournament form keeps tournament details only, never contact fields or ticks', () => {
    expect(FIELDS).toContain('tournamentName');
    for (const f of form.steps.flatMap((s) => s.fields)) {
      if (['tel', 'email', 'checkbox', 'image'].includes(f.type) || /name$/i.test(f.name) && f.name !== 'tournamentName') expect(FIELDS, f.name).not.toContain(f.name);
    }
  });

  it('saves, restores and clears; leaves out fields that are not listed', () => {
    saveDraft('tournament_submission', FIELDS, { tournamentName: 'Fake Cup', phone: '9000000000', categoryFees: 'U13 boys singles|300|player' }, NOW);
    expect(window.localStorage.getItem('ps-draft:tournament_submission')).not.toContain('9000000000');
    expect(loadDraft('tournament_submission', FIELDS, NOW + 1000)).toEqual({ tournamentName: 'Fake Cup', categoryFees: 'U13 boys singles|300|player' });
    clearDraft('tournament_submission');
    expect(loadDraft('tournament_submission', FIELDS, NOW)).toBeNull();
  });

  it('forgets a draft older than 30 days, and ignores a broken one', () => {
    saveDraft('tournament_submission', FIELDS, { tournamentName: 'Fake Cup' }, NOW);
    expect(loadDraft('tournament_submission', FIELDS, NOW + 31 * 86_400_000)).toBeNull();
    window.localStorage.setItem('ps-draft:tournament_submission', '{not json');
    expect(loadDraft('tournament_submission', FIELDS, NOW)).toBeNull();
  });

  it('an all-empty form removes the draft', () => {
    saveDraft('tournament_submission', FIELDS, { tournamentName: 'Fake Cup' }, NOW);
    saveDraft('tournament_submission', FIELDS, { tournamentName: '  ' }, NOW);
    expect(window.localStorage.getItem('ps-draft:tournament_submission')).toBeNull();
  });
});
