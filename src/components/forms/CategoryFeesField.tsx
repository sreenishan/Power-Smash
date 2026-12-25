/** @jsxImportSource react */
// The categories of a tournament and the entry fee of each (D-171), on /tournaments/submit: one row per category, "Add another category"
// for the next one. Loaded on its own (React.lazy in FieldRenderer.tsx), only when its step shows. The value is one string (see
// src/lib/contracts/category-fees.ts). The first box with a problem carries the field's DOM id, so the form's focus lands on it.
import { useRef, type ReactNode } from 'react';
import { EMPTY_FEE_ROW, FEE_UNITS, MAX_CATEGORY_ROWS, checkFeeRows, decodeFeeRows, encodeFeeRows, suggestedUnit, type FeeRow } from '../../lib/contracts/category-fees';
import { LEAD_LIMITS } from '../../lib/contracts/lead-constants';
import type { FieldDef, FieldValue } from '../../lib/forms/types';
import { buttonQuiet, inputClass, inputErrorClass, labelClass } from './styles';

export interface CategoryFeesFieldProps {
  field: FieldDef;
  id: string;
  value: string;
  error: string | undefined;
  onChange: (name: string, value: FieldValue) => void;
  hint: ReactNode;
  problem: ReactNode;
  describedBy: string | undefined;
}

export default function CategoryFeesField({ field: f, id, value, error, onChange, hint, problem, describedBy }: CategoryFeesFieldProps) {
  const box = useRef<HTMLFieldSetElement>(null);
  const rows = decodeFeeRows(value);
  const checked = error ? checkFeeRows(rows) : null;
  const bad = checked && !checked.ok ? checked.problem : null;
  const set = (next: FeeRow[]) => onChange(f.name, encodeFeeRows(next));
  const edit = (i: number, change: Partial<FeeRow>) =>
    set(rows.map((r, n) => {
      if (n !== i) return r;
      const next = { ...r, ...change };
      // "per pair" follows the name (doubles, mixed) until the organizer picks something else
      if (change.category !== undefined && r.per === suggestedUnit(r.category)) next.per = suggestedUnit(change.category);
      return next;
    }));
  const focusRow = (i: number) => window.setTimeout(() => box.current?.querySelector<HTMLInputElement>(`[data-row="${i}"] input`)?.focus(), 0);
  const focusAt = bad ? `${bad.row}-${bad.part}` : '0-category';
  const control = (i: number, part: 'category' | 'fee') => {
    const wrong = bad?.row === i && bad.part === part;
    return {
      id: focusAt === `${i}-${part}` ? id : `${id}-${i}-${part}`,
      'aria-invalid': wrong ? true : undefined,
      'aria-required': true,
      'aria-describedby': wrong || (i === 0 && part === 'category') ? describedBy : undefined,
      className: `${inputClass} ${wrong ? inputErrorClass : ''}`,
    } as const;
  };
  return (
    <fieldset ref={box} className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" data-category-fees>
      <legend className={`${labelClass} mb-1 p-0`}>{f.label}</legend>
      {hint}
      {rows.map((r, i) => {
        const category = control(i, 'category');
        const fee = control(i, 'fee');
        return (
          <div key={i} data-row={i} role="group" aria-label={`Category ${i + 1}`} className="flex flex-col gap-3 rounded-md border border-line p-3 sm:p-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={category.id} className="text-small font-bold text-fg">Category {i + 1}</label>
              <input {...category} type="text" autoComplete="off" spellCheck={false} maxLength={LEAD_LIMITS.listItemText.max} placeholder={i === 0 ? "Open men's singles" : 'U13 boys doubles'} value={r.category} onChange={(e) => edit(i, { category: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={fee.id} className="text-small font-bold text-fg">Entry fee (Rs)</label>
                <input {...fee} type="text" inputMode="numeric" autoComplete="off" maxLength={12} placeholder="500" value={r.fee} onChange={(e) => edit(i, { fee: e.target.value })} />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <label htmlFor={`${id}-${i}-per`} className="text-small font-bold text-fg">For each</label>
                <select id={`${id}-${i}-per`} className={inputClass} value={r.per} onChange={(e) => edit(i, { per: e.target.value })}>
                  {FEE_UNITS.map((u) => <option key={u} value={u}>{u[0]!.toUpperCase() + u.slice(1)}</option>)}
                </select>
              </div>
            </div>
            {rows.length > 1 ? (
              <button type="button" className="min-h-tap self-start text-small font-semibold text-link underline" aria-label={`Remove category ${i + 1}`} onClick={() => { set(rows.filter((_, n) => n !== i)); focusRow(Math.max(0, i - 1)); }}>
                Remove
              </button>
            ) : null}
          </div>
        );
      })}
      {problem}
      {rows.length < MAX_CATEGORY_ROWS ? (
        <button type="button" className={`${buttonQuiet} normal-case sm:self-start`} onClick={() => { set([...rows, { ...EMPTY_FEE_ROW }]); focusRow(rows.length); }}>
          Add another category
        </button>
      ) : <p className="text-small text-fg-muted">That is the most this form takes. Tell us about any others under "How to register".</p>}
    </fieldset>
  );
}
