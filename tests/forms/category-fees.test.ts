// D-171: step 2 of the tournament form asks for everything but the registration link, and one entry fee per category.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_CATEGORY_ROWS, checkFeeRows, decodeFeeRows, encodeFeeRows, feeSummary, parseRupees, shortFeeText, suggestedUnit, type FeeRow } from '../../src/lib/contracts/category-fees';
import { LISTING_DETAIL_LIMITS, checkListingDetails } from '../../src/lib/contracts/listing-details';
import { validateLeadRequest } from '../../src/lib/contracts/lead';
import { buildPayload } from '../../src/lib/forms/payload';
import { validateStep } from '../../src/lib/forms/validate';
import { META, NOW, forms, fullValues, pinClock } from './helpers';

pinClock();
const form = forms.tournament_submission!;
const full = fullValues.tournament_submission!;
const row = (category: string, fee: string, per = 'player'): FeeRow => ({ category, fee, per });
const TWO = [row("Men's singles", '500'), row("Men's doubles", '1,200', 'pair')];
const checked = (rows: FeeRow[]) => {
  const r = checkFeeRows(rows);
  if (!r.ok) throw new Error(r.problem.code);
  return r.value;
};

describe('step 2: everything is needed except the registration link', () => {
  it('an empty step names every box but that one', () => {
    const step = form.steps[1]!;
    expect(step.fields.filter((f) => f.optional).map((f) => f.name)).toEqual(['registrationLink']);
    const errors = validateStep(form, 1, form.initial, NOW);
    expect(Object.keys(errors).sort()).toEqual(step.fields.map((f) => f.name).filter((n) => n !== 'registrationLink').sort());
  });
  it('a filled step passes with and without the link', () => {
    expect(validateStep(form, 1, full, NOW)).toEqual({});
    expect(validateStep(form, 1, { ...full, registrationLink: '' }, NOW)).toEqual({});
  });
});

describe('the rows', () => {
  it('survive the trip through the one string, an empty second row included', () => {
    expect(decodeFeeRows(encodeFeeRows(TWO))).toEqual(TWO);
    expect(decodeFeeRows(encodeFeeRows([...TWO, row('', '')]))).toHaveLength(3);
    expect(encodeFeeRows([row('', '')])).toBe('');
    expect(decodeFeeRows(encodeFeeRows([row('a|b\nc', '5')]))).toEqual([row('a b c', '5')]);
  });
  it('say which box is wrong', () => {
    const problem = (rows: FeeRow[]) => { const r = checkFeeRows(rows); return r.ok ? null : r.problem; };
    expect(problem([])).toMatchObject({ code: 'required' });
    expect(problem([row('Open', '')])).toEqual({ code: 'required', row: 0, part: 'fee' });
    expect(problem([row('Open', '500'), row('', '300')])).toEqual({ code: 'required', row: 1, part: 'category' });
    expect(problem([row('Open', '500'), row('open ', '300')])).toEqual({ code: 'invalid', row: 1, part: 'category' });
    for (const fee of ['abc', '-5', '12.5', '100001', '9876543210']) expect(problem([row('Open', fee)]), fee).toMatchObject({ code: 'invalid', part: 'fee' });
    expect(problem([row('Open', '500', 'court')])).toMatchObject({ code: 'invalid' });
    expect(problem([row('Open', '500'), row('', '')])).toBeNull();
  });
  it('read the usual ways of writing rupees, and suggest per pair for doubles', () => {
    expect(['1,200', '₹1200', 'Rs 1200', 'rs. 1,200', '0'].map(parseRupees)).toEqual([1200, 1200, 1200, 1200, 0]);
    expect(["Men's doubles", 'XD', 'Mixed', "Men's singles", 'U13'].map(suggestedUnit)).toEqual(['pair', 'pair', 'pair', 'player', 'player']);
  });
});

describe('what players read', () => {
  it('one text when all cost the same, one line per category otherwise, a range on the card', () => {
    expect(feeSummary(checked([row('U13', '500'), row('U15', '500')]))).toBe('₹500 per player');
    const lines = feeSummary(checked([...TWO, row('U11', '0')]));
    expect(lines).toBe("Men's singles: ₹500 per player\nMen's doubles: ₹1,200 per pair\nU11: Free");
    expect(shortFeeText(lines)).toBe('Free to ₹1,200');
    expect(shortFeeText(feeSummary(checked(TWO)))).toBe('₹500 to ₹1,200');
    expect(shortFeeText('Rs 500 per player')).toBe('Rs 500 per player');
    expect(shortFeeText('Singles 500\nDoubles 900')).toBe('Depends on the category');
    expect(shortFeeText(null)).toBeNull();
  });
  it('the longest possible answer still fits what may be shown, and is not taken for a phone number', () => {
    const rows = Array.from({ length: MAX_CATEGORY_ROWS }, (_, i) => row(`${10 + i}${'x'.repeat(38)}`, String(99_000 + i)));
    const fees = checked(rows);
    const c = checkListingDetails({ entryFee: feeSummary(fees), categories: fees.map((f) => f.category) });
    expect(c.held).toEqual([]);
    expect(c.details.entryFee?.split('\n')).toHaveLength(MAX_CATEGORY_ROWS);
  });
});

describe('the server', () => {
  const send = (over: Record<string, unknown>) => validateLeadRequest({ ...buildPayload(form, full, META), ...over }, { now: NOW });
  it('writes the categories and the fee text from the rows, not from what the browser claims', () => {
    const r = send({ categories: ['Something else'], entryFee: 'Free' });
    expect(r.ok && r.data).toMatchObject({
      categories: ['U13 boys singles', 'Open doubles'],
      entryFee: 'U13 boys singles: ₹300 per player\nOpen doubles: ₹1,200 per pair',
      categoryFees: [{ category: 'U13 boys singles', fee: 300, per: 'player' }, { category: 'Open doubles', fee: 1200, per: 'pair' }],
    });
  });
  it('refuses bad rows on that field, and still takes the older form', () => {
    expect(send({ categoryFees: [{ category: 'Open', fee: '5.5', per: 'player' }] })).toMatchObject({ ok: false, fieldErrors: { categoryFees: 'invalid' } });
    const old = send({ categoryFees: undefined, categories: ['Open'], entryFee: 'Rs 500 per player' });
    expect(old.ok && old.data).toMatchObject({ categories: ['Open'], entryFee: 'Rs 500 per player' });
  });
});

describe('migration 0040', () => {
  it('has the same limits as the site and touches nothing else', () => {
    const code = readFileSync('supabase/migrations/0040_listing_fee_per_category.sql', 'utf8').replace(/--.*$/gm, '');
    expect(code).toContain(`length(entry_fee) between 1 and ${LISTING_DETAIL_LIMITS.entryFee})`);
    expect(code).toContain(`length(categories_text) between 1 and ${LISTING_DETAIL_LIMITS.categories})`);
    expect(code).not.toMatch(/\b(delete|update|grant|revoke|function|view|drop table|drop column)\b/i);
  });
});
