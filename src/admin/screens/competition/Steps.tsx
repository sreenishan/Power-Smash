// The tournament's seven steps as one strip (D-172): done, next, still to come. The words say it, the tick and colour only help.
import { btnCls, cx, Icon } from '../../ui';
import { nextStep, type TournamentStep } from './progress';

/** `allowed`: the steps this role may open; the others are shown as plain text. */
export function StepStrip({ steps, allowed }: { steps: readonly TournamentStep[]; allowed: (s: TournamentStep) => boolean }) {
  const next = nextStep(steps);
  return (
    <ol className="ps-admin-steps" aria-label="Steps of this tournament">
      {steps.map((s, i) => {
        const body = (
          <>
            <span className="ps-admin-step-mark" aria-hidden="true">{s.done ? <Icon name="check" size={16} /> : i + 1}</span>
            <span className="min-w-0">
              <span className="block font-bold text-heading">{s.label}<span className="sr-only">{s.done ? ' (done)' : s === next ? ' (next)' : ' (to do)'}</span></span>
              <span className="block text-small text-fg-muted">{s.detail}</span>
            </span>
          </>
        );
        return (
          <li key={s.key} className={cx(s.done && 'is-done', s === next && 'is-next')} aria-current={s === next ? 'step' : undefined}>
            {s.href && allowed(s) ? <a href={s.href} className="ps-admin-step">{body}</a> : <span className="ps-admin-step">{body}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** A slim bar for lists: "4 of 7 steps done. Next: Schedule". */
export function StepBar({ steps }: { steps: readonly TournamentStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = nextStep(steps);
  return (
    <span className="mt-3 block">
      <span aria-hidden="true" className="ps-admin-bar"><span style={{ width: `${(done / steps.length) * 100}%` }} /></span>
      <span className="ps-num mt-1.5 block text-small text-fg-muted">{done} of {steps.length} steps done.{next ? <> Next: <strong className="text-fg">{next.label}</strong></> : ' All finished.'}</span>
    </span>
  );
}

/** The one button that matters now. Nothing when the next step has no screen or is not this role's. */
export function NextStepButton({ steps, allowed }: { steps: readonly TournamentStep[]; allowed: (s: TournamentStep) => boolean }) {
  const next = nextStep(steps);
  if (!next?.href || !allowed(next)) return null;
  return <a href={next.href} className={cx(btnCls('primary'), 'sm:self-start')}>Next: {next.action}<Icon name="chevronRight" size={18} /></a>;
}
