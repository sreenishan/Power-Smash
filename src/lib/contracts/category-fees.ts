// The categories of a tournament with the entry fee of each (D-171): one row per category on /tournaments/submit. PURE and without zod:
// the browser's check, the server's contract (lead.ts) and the row editor share it, so they cannot disagree.
// In the browser the rows are kept as ONE string ("Men's singles|500|player", one line per row), so the saved draft and the form engine
// treat them like any other box; `|` and line breaks can never be part of a category name (LABEL_CHARS_RE).
import { LABEL_CHARS_RE, LEAD_LIMITS, type FieldErrorCode } from './lead-constants';
import { cleanText } from '../security/text';
import { formatInr } from '../money';

export const FEE_UNITS = ['player', 'pair', 'team'] as const;
export type FeeUnit = (typeof FEE_UNITS)[number];
/** Whole rupees. 0 = free. */
export const MAX_CATEGORY_FEE = 100_000;
export const MAX_CATEGORY_ROWS = LEAD_LIMITS.listItems.max;

/** One row as typed. */
export interface FeeRow {
  category: string;
  fee: string;
  per: string;
}
/** One row after the check. */
export interface CategoryFee {
  category: string;
  fee: number;
  per: FeeUnit;
}

export const EMPTY_FEE_ROW: Readonly<FeeRow> = { category: '', fee: '', per: 'player' };

/** Doubles and mixed are normally paid per pair: only the suggestion while typing, the organizer can change it. */
export function suggestedUnit(category: string): FeeUnit {
  return /doubles|mixed|\bpairs?\b|\b[mwxbg]d\b/i.test(category) ? 'pair' : 'player';
}

const strip = (s: string): string => s.replace(/[|\r\n]/g, ' ');

export function encodeFeeRows(rows: readonly FeeRow[]): string {
  const text = rows.map((r) => [r.category, r.fee, r.per].map(strip).join('|')).join('\n');
  // nothing typed yet is an empty box: no draft is kept and "please fill this in" applies
  return rows.every((r) => isBlankRow(r)) && rows.length <= 1 ? '' : text;
}

/** The rows as typed, blank ones included (the editor shows them). Never empty. */
export function decodeFeeRows(text: string): FeeRow[] {
  if (text === '') return [{ ...EMPTY_FEE_ROW }];
  return text.split('\n').slice(0, MAX_CATEGORY_ROWS).map((line) => {
    const [category = '', fee = '', per = 'player'] = line.split('|');
    return { category, fee, per };
  });
}

export const isBlankRow = (r: FeeRow): boolean => r.category.trim() === '' && r.fee.trim() === '';

/** "1,200", "₹1200" and "Rs 1200" are 1200; null when it is not a whole amount within the limit. */
export function parseRupees(text: string): number | null {
  const t = text.trim().replace(/^(?:₹|rs\.?)\s*/i, '').replace(/,/g, '');
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return n <= MAX_CATEGORY_FEE ? n : null;
}

export interface FeeProblem {
  code: FieldErrorCode;
  /** The row (as typed) and the box in it. */
  row: number;
  part: 'category' | 'fee';
}

/** Checks the rows; blank rows are skipped. The first problem wins. */
export function checkFeeRows(rows: readonly FeeRow[]): { ok: true; value: CategoryFee[] } | { ok: false; problem: FeeProblem } {
  const value: CategoryFee[] = [];
  const seen = new Set<string>();
  const no = (code: FieldErrorCode, row: number, part: FeeProblem['part']) => ({ ok: false, problem: { code, row, part } }) as const;
  if (rows.length > MAX_CATEGORY_ROWS) return no('too_long', MAX_CATEGORY_ROWS, 'category');
  for (const [i, r] of rows.entries()) {
    if (isBlankRow(r)) continue;
    if (r.category.trim() === '') return no('required', i, 'category');
    const name = cleanText(r.category, { max: LEAD_LIMITS.listItemText.max, pattern: LABEL_CHARS_RE });
    if (!name.ok) return no(name.issue, i, 'category');
    if (seen.has(name.value.toLowerCase())) return no('invalid', i, 'category');
    seen.add(name.value.toLowerCase());
    if (r.fee.trim() === '') return no('required', i, 'fee');
    const fee = parseRupees(r.fee);
    if (fee === null || !(FEE_UNITS as readonly string[]).includes(r.per)) return no('invalid', i, 'fee');
    value.push({ category: name.value, fee, per: r.per as FeeUnit });
  }
  return value.length === 0 ? no('required', 0, 'category') : { ok: true, value };
}

const amount = (f: CategoryFee): string => (f.fee === 0 ? 'Free' : `${formatInr(f.fee * 100, { trimZeroPaise: true })} per ${f.per}`);

/** The entry fee in words: "₹500 per player" when every category costs the same, otherwise one line per category. */
export function feeSummary(fees: readonly CategoryFee[]): string {
  const same = new Set(fees.map(amount));
  return same.size === 1 ? [...same][0]! : fees.map((f) => `${f.category}: ${amount(f)}`).join('\n');
}

/** For a small card: one line stays as it is; one line per category becomes "₹500 to ₹1,200". Null when there is nothing to say. */
export function shortFeeText(text: string | null | undefined): string | null {
  const lines = (text ?? '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l !== '');
  if (lines.length <= 1) return lines[0] ?? null;
  const amounts = lines.map((l) => (/(?:^|: )Free$/.test(l) ? 0 : Number(/₹([\d,]+)(?: per \w+)?$/.exec(l)?.[1]?.replace(/,/g, '') ?? NaN)));
  if (amounts.some((n) => !Number.isFinite(n))) return 'Depends on the category';
  const say = (n: number): string => (n === 0 ? 'Free' : formatInr(n * 100, { trimZeroPaise: true }));
  const [low, high] = [Math.min(...amounts), Math.max(...amounts)];
  return low === high ? say(low) : `${say(low)} to ${say(high)}`;
}
