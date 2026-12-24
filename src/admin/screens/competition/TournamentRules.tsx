// A tournament's own rules and the last day to register (0037), for any approved tournament. The same check as the server runs first in
// the browser (src/lib/contracts/tournament-rules.ts); text that breaks it is refused with the reason, never cleaned up.
import { useState } from 'react';
import { formatDate, isIsoDate, todayIst } from '../../../lib/dates';
import { registrationDeadlinePassed, TOURNAMENT_RULES_LABELS, TOURNAMENT_RULES_LIMITS, validateTournamentRules, type TournamentRules, type TournamentRulesField } from '../../../lib/contracts/tournament-rules';
import { messageFor } from '../../messages';
import { Button, cx, Field, inputCls, LoadState, useAdmin, useAsync, useBusy } from '../../ui';
import { deployText } from './PageDetails';

export function TournamentRulesForm({ tournamentId, onDone }: { tournamentId: string; onDone: () => void }) {
  const { client } = useAdmin();
  const q = useAsync(() => client.getTournamentRules({ tournamentId }), [tournamentId]);
  return (
    <div className="mt-2 flex flex-col gap-3 rounded-md border border-line p-3" data-tournament-rules>
      <LoadState loading={q.loading && !q.data} error={q.error}>
        {q.data ? <TournamentRulesFields tournamentId={tournamentId} initial={q.data} today={todayIst()} onDone={onDone} /> : null}
      </LoadState>
    </div>
  );
}

/** What the chosen last day means, in one sentence. */
export function deadlineText(deadline: string, today: string): string {
  if (!isIsoDate(deadline)) return 'Leave it empty for no last day.';
  return registrationDeadlinePassed(deadline, today)
    ? 'This day has passed, so the website takes no more registrations for this tournament.'
    : `The website takes registrations until the end of ${formatDate(deadline)}, India time.`;
}

/** The form once loaded (split out so tests render it without effects). */
export function TournamentRulesFields({ tournamentId, initial, today, onDone }: { tournamentId: string; initial: TournamentRules; today: string; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [rules, setRules] = useState(initial.rulesText ?? '');
  const [deadline, setDeadline] = useState(initial.registrationDeadline ?? '');
  const [errors, setErrors] = useState<Partial<Record<TournamentRulesField | 'form', string>>>({});
  const [busy, run] = useBusy();
  const rulesId = `tr-rules-${tournamentId}`;
  const dayId = `tr-day-${tournamentId}`;
  const length = [...rules].length;
  const over = length > TOURNAMENT_RULES_LIMITS.rulesText;
  const save = async () => {
    const v = validateTournamentRules({ rulesText: rules, registrationDeadline: deadline });
    setErrors(v.ok ? {} : v.fieldErrors);
    if (!v.ok) return;
    const res = await run(() => client.setTournamentRules(actor, { tournamentId, ...v.rules, reason: 'Tournament rules and registration deadline edited by owner' }));
    if (!res) return;
    if (check(res)) {
      notify(res.data.changed.length === 0 ? 'Nothing changed.' : `Saved. ${deployText((res.data as { deploy?: string }).deploy)}`);
      bump();
      onDone();
    } else setErrors(res.errors ?? { form: messageFor(res.code) });
  };
  const err = (id: string, text: string | undefined) => (text ? <p id={id} role="alert" className="text-small font-semibold text-ps-live">{text}</p> : null);
  return (
    <form aria-label="Rules and registration deadline" className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <Field label={TOURNAMENT_RULES_LABELS.registrationDeadline} htmlFor={dayId} hint={deadlineText(deadline, today)}>
        <input id={dayId} type="date" className={inputCls} value={deadline} aria-invalid={errors.registrationDeadline ? true : undefined} aria-describedby={errors.registrationDeadline ? `${dayId}-error` : undefined} onChange={(e) => setDeadline(e.target.value)} />
        {err(`${dayId}-error`, errors.registrationDeadline)}
      </Field>
      <Field label={TOURNAMENT_RULES_LABELS.rulesText} htmlFor={rulesId} hint="Shown on the tournament's page. No phone numbers, email addresses or web addresses.">
        <textarea id={rulesId} className={inputCls} rows={10} value={rules} aria-invalid={errors.rulesText ? true : undefined} aria-describedby={errors.rulesText ? `${rulesId}-error ${rulesId}-count` : `${rulesId}-count`} onChange={(e) => setRules(e.target.value)} />
        <span id={`${rulesId}-count`} className={cx('ps-num text-small', over ? 'font-semibold text-ps-live' : 'text-fg-muted')}>{`${length} of ${TOURNAMENT_RULES_LIMITS.rulesText} characters${over ? ': too long' : ''}`}</span>
        {err(`${rulesId}-error`, errors.rulesText)}
      </Field>
      {err(`${rulesId}-form`, errors.form)}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" small variant="primary" busy={busy}>Save</Button>
        <Button small onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}
