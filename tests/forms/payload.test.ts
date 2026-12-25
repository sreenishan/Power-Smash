import { describe, expect, it } from 'vitest';
import { CONSENT } from '../../src/content/consent';
import { readAttribution } from '../../src/lib/forms/attribution';
import { finishForm, initialValues } from '../../src/lib/forms/definitions';
import { ELAPSED_MS_MAX } from '../../src/lib/contracts/lead-constants';
import { buildPayload, clampElapsed, splitList } from '../../src/lib/forms/payload';
import { validateLeadRequest } from '../../src/lib/contracts/lead';
import { META, NOW, forms, fullValues, pinClock } from './helpers';

pinClock();

describe('payload', () => {
  it('stores which notice text the visitor saw (id and version), the honeypot, key and token', () => {
    const p = buildPayload(forms.coverage!, fullValues.coverage!, { ...META, elapsedMs: 4321.7 });
    expect(p.consent).toEqual({ id: CONSENT.leadNotice.id, version: CONSENT.leadNotice.version });
    expect(p.website).toBe('');
    expect(p.idempotencyKey).toBe(META.idempotencyKey);
    expect(p.token).toBe(META.token);
    expect(p.elapsedMs).toBe(4322);
    expect(p.kind).toBe('coverage');
    expect(p.lang).toBe('en');
  });

  it('the coverage enquiry sends the ticked coverage needs as a list, and leaves blanks out', () => {
    const p = buildPayload(forms.coverage!, fullValues.coverage!, META);
    expect(p).toMatchObject({ eventName: 'Sample Open 2027', venue: 'Sample Indoor Stadium, Sampletown', startDate: '2027-02-10', endDate: '2027-02-11', matchDays: '2', serviceKeys: ['finals', 'highlights'], filmingPermission: 'unsure', notes: 'Please call after 6 pm.' });
    // what the older form sent is never sent now
    for (const key of ['packageKey', 'liveStream', 'addOns', 'level', 'courts', 'categories', 'expectedEntries', 'organizerName', 'budgetRange', 'district', 'contactPreference']) {
      expect(p, key).not.toHaveProperty(key);
    }
    const bare = buildPayload(forms.coverage!, initialValues(forms.coverage!), META);
    for (const key of ['serviceKeys', 'venue', 'email', 'endDate', 'matchDays', 'filmingPermission', 'notes', 'organization']) {
      expect(bare, key).not.toHaveProperty(key);
    }
    expect(validateLeadRequest(p, { now: NOW })).toMatchObject({ ok: true, data: { serviceKeys: ['finals', 'highlights'], matchDays: 2 } });
  });

  it('turns lists and yes/no into the shapes the contract wants (a sample form, since no live form asks yes/no now)', () => {
    const sample = finishForm({
      kind: 'coverage',
      steps: [
        {
          id: 'x',
          title: 'Sample',
          fields: [
            { name: 'liveStream', label: 'Live stream?', type: 'radio', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }], optional: true, as: 'yesno' },
            { name: 'categories', label: 'Categories', type: 'text', optional: true, as: 'list' },
          ],
        },
      ],
      submitLabel: 'Send',
      noun: 'sample',
    });
    expect(buildPayload(sample, { liveStream: 'yes', categories: 'U13 boys singles, Open doubles' }, META)).toMatchObject({ liveStream: true, categories: ['U13 boys singles', 'Open doubles'] });
    // "No" is sent as false, not dropped; nothing chosen and an empty list are left out
    expect(buildPayload(sample, { liveStream: 'no', categories: '' }, META)).toMatchObject({ liveStream: false });
    const blank = buildPayload(sample, { liveStream: '', categories: ' , ' }, META);
    expect(blank).not.toHaveProperty('liveStream');
    expect(blank).not.toHaveProperty('categories');
  });

  it('the tournament public-contact consent is always on record and false unless ticked', () => {
    const untouched = buildPayload(forms.tournament_submission!, initialValues(forms.tournament_submission!), META);
    expect(untouched.publicContactConsent).toEqual({ id: CONSENT.tournamentPublicContact.id, version: CONSENT.tournamentPublicContact.version, given: false });
    expect(untouched.coverageInterest).toBe(false);
    const ticked = buildPayload(forms.tournament_submission!, { ...fullValues.tournament_submission!, publicContactConsent: true }, META);
    expect((ticked.publicContactConsent as { given: boolean }).given).toBe(true);
  });

  it('the poster is a picture field whose value is the signed reference, sent as posterUpload (D-139)', () => {
    const fields = forms.tournament_submission!.steps.flatMap((s) => s.fields);
    expect(fields.find((f) => f.name === 'posterUpload')).toMatchObject({ type: 'image', requiredByForm: true });
    expect(fields.some((f) => f.name === 'posterUrl')).toBe(false);
    const ref = `${'a'.repeat(32)}.k1.${'b'.repeat(32)}`;
    expect(buildPayload(forms.tournament_submission!, { ...fullValues.tournament_submission!, posterUpload: ref }, META).posterUpload).toBe(ref);
    expect(buildPayload(forms.tournament_submission!, { ...fullValues.tournament_submission!, posterUpload: '' }, META)).not.toHaveProperty('posterUpload');
  });

  it('whatsappOk follows the visitor\'s choice of WhatsApp, never assumed', () => {
    expect(buildPayload(forms.sponsorship!, { ...fullValues.sponsorship!, contactPreference: 'whatsapp' }, META).whatsappOk).toBe(true);
    expect(buildPayload(forms.sponsorship!, { ...fullValues.sponsorship!, contactPreference: 'call' }, META).whatsappOk).toBe(false);
    expect(buildPayload(forms.general!, fullValues.general!, META).whatsappOk).toBe(false);
    // the coverage enquiry no longer asks how to reach the visitor ("Phone or WhatsApp number" is the label): never assumed either
    expect(buildPayload(forms.coverage!, fullValues.coverage!, META).whatsappOk).toBe(false);
  });

  it('splitList handles commas and new lines and drops blanks', () => {
    expect(splitList('a, b,,\n c ,')).toEqual(['a', 'b', 'c']);
    expect(splitList('  ')).toEqual([]);
  });

  it('source carries the page path and only the five standard UTM values', () => {
    const p = buildPayload(forms.general!, fullValues.general!, { ...META, page: '/contact', search: '?utm_source=whatsapp&utm_medium=status&utm_campaign=oct&gclid=abc&utm_content=' + 'x'.repeat(100) });
    expect(p.source).toEqual({ path: '/contact', utm: { source: 'whatsapp', medium: 'status', campaign: 'oct', content: 'x'.repeat(64) } });
    expect(readAttribution('/book', '')).toEqual({ path: '/book' });
    expect(readAttribution('book', '')).toEqual({ path: '/' });
  });

  it('consent wording is never pre-ticked: the public-contact text is shown unchanged as the label', () => {
    const field = forms.tournament_submission!.steps.flatMap((s) => s.fields).find((f) => f.name === 'publicContactConsent')!;
    expect(field.label).toBe(CONSENT.tournamentPublicContact.text);
    expect(field.type).toBe('checkbox');
  });
});

describe('B-4 / R-ELAPSED: the time since the first touch is clamped, never a reason to refuse the form', () => {
  it('stays inside 0 to 24 hours, as whole milliseconds', () => {
    expect(ELAPSED_MS_MAX).toBe(86_400_000);
    expect(clampElapsed(0)).toBe(0);
    expect(clampElapsed(4321.7)).toBe(4322);
    expect(clampElapsed(-5)).toBe(0);
    expect(clampElapsed(86_400_000)).toBe(86_400_000);
    expect(clampElapsed(90_000_000)).toBe(86_400_000);
    expect(clampElapsed(Number.POSITIVE_INFINITY)).toBe(86_400_000);
    expect(clampElapsed(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('a value that is not a number is left out (the field is optional) instead of being sent as null', () => {
    expect(clampElapsed(Number.NaN)).toBeUndefined();
    expect(buildPayload(forms.coverage!, fullValues.coverage!, { ...META, elapsedMs: Number.NaN })).not.toHaveProperty('elapsedMs');
  });

  it('a form left open for days still sends a body the server accepts', () => {
    for (const elapsedMs of [90_000_000, 3 * 86_400_000, 1e15]) {
      const payload = buildPayload(forms.coverage!, fullValues.coverage!, { ...META, elapsedMs });
      expect(payload.elapsedMs).toBe(86_400_000);
      const result = validateLeadRequest(payload);
      expect(result.ok, JSON.stringify(result)).toBe(true);
    }
  });

  it('no timer value at all sends no elapsedMs', () => {
    expect(buildPayload(forms.coverage!, fullValues.coverage!, META)).not.toHaveProperty('elapsedMs');
  });
});
