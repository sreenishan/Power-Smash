// Small pieces shared by the competition screens: the action runner (plain-English refusals, STALE reloads), error text tied to a field,
// a reason box and the back link. Built on the admin ui.tsx primitives (44 px targets, tokens only).
import { useCallback, useState, type ReactNode } from 'react';
import { features } from '../../../content/legal/status';
import { competitionUiFor, type CompetitionCapabilities } from '../../../lib/admin/accounts/access';
import type { Actor } from '../../../lib/admin/types';
import type { StoreResult } from '../../../lib/admin/types';
import { Field, Icon, inputCls, useAdmin } from '../../ui';
import { UpdateWebsiteButton } from '../UpdateWebsite';
import { failureText, fieldErrors, reasonProblem } from './logic';

export interface ActionState {
  busy: boolean;
  /** The plain sentence of the last refusal (null when the last action worked). */
  error: string | null;
  /** Field errors of the last refusal. */
  fields: Record<string, string>;
  clear: () => void;
  /** Runs a store call. On success returns the data; on failure shows the sentence (and reloads on STALE) and returns null. */
  run: <T>(call: () => Promise<StoreResult<T>>) => Promise<T | null>;
  /** Shows a sentence without calling the server (a check in the browser). */
  fail: (text: string, fields?: Record<string, string>) => void;
}

export function useAction(): ActionState {
  const { check, bump } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const clear = useCallback(() => {
    setError(null);
    setFields({});
  }, []);
  const fail = useCallback((text: string, f: Record<string, string> = {}) => {
    setError(text);
    setFields(f);
  }, []);
  const run = useCallback(
    async <T,>(call: () => Promise<StoreResult<T>>): Promise<T | null> => {
      setBusy(true);
      try {
        const r = await call();
        if (r.ok) {
          setError(null);
          setFields({});
          return r.data;
        }
        // the shell signs out on UNAUTHORIZED and shows its own sentence
        if (r.code === 'UNAUTHORIZED' || r.code === 'FORBIDDEN') check(r);
        setError(failureText(r));
        setFields(fieldErrors(r));
        if (r.code === 'STALE') bump();
        return null;
      } finally {
        setBusy(false);
      }
    },
    [check, bump],
  );
  return { busy, error, fields, clear, run, fail };
}

/** An error sentence; give it an id and point the field's aria-describedby at it. */
export function ErrorText({ id, text }: { id?: string; text: string | null | undefined }) {
  if (!text) return null;
  return (
    <p id={id} role="alert" className="flex items-start gap-1.5 font-semibold text-ps-live">
      <Icon name="alert" size={18} className="mt-1" />
      <span>{text}</span>
    </p>
  );
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return (
    <p className={tone === 'warn' ? 'ps-admin-callout ps-admin-callout-warn' : 'ps-admin-callout ps-admin-callout-info'}>
      <Icon name={tone === 'warn' ? 'alert' : 'info'} size={18} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** A required reason (3 to 500 characters), for steps that change what others see or cannot be undone. */
export function ReasonField({ id, value, onChange, error, label = 'Reason (kept in the record of changes)' }: { id: string; value: string; onChange: (v: string) => void; error?: string | null; label?: string }) {
  return (
    <Field label={label} htmlFor={id}>
      <textarea
        id={id}
        className={inputCls.replace('min-h-[3rem]', 'min-h-[4.5rem]')}
        value={value}
        maxLength={520}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      <ErrorText id={`${id}-error`} text={error} />
    </Field>
  );
}

export { reasonProblem };

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="ps-admin-back">
      <Icon name="arrowLeft" size={20} />
      {children}
    </a>
  );
}

/** A heading for a block inside a screen (the shell's header holds the h1). */
export function H2({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="text-h3 font-bold text-heading">
      {children}
    </h2>
  );
}

/** Shown on the competition screens while the public pages are off, so the owner knows nothing here is on the website yet. */
export function PublicSwitchNote() {
  const { actor } = useAdmin();
  if (features.competitionPages) {
    // the pages are built ahead of time (D-134): changes reach powersmash.in after "Update the website"; live scores do not wait
    return actor.role === 'owner' ? (
      <Note>
        <span className="block">Changes here show on powersmash.in after you press &quot;Update the website&quot; (about 2 to 3 minutes). Live scores update on their own.</span>
        <span className="mt-2 block"><UpdateWebsiteButton small /></span>
      </Note>
    ) : (
      <Note>Changes here show on powersmash.in after the owner updates the website. Live scores update on their own.</Note>
    );
  }
  return <Note>The public competition pages are switched off (they need your yes and the lawyer&apos;s). Nothing you do here is on the website yet.</Note>;
}

/** A text box whose error sentence (an ErrorText whose id is the box id plus "-error") is tied to it for screen readers. */
export function Input(props: { id: string; value: string; onChange: (v: string) => void; error?: string | null; inputMode?: 'numeric' | 'decimal' | 'text'; maxLength?: number; placeholder?: string; type?: string; errorId?: string }) {
  return (
    <input
      id={props.id}
      className={inputCls}
      value={props.value}
      type={props.type ?? 'text'}
      autoComplete="off"
      inputMode={props.inputMode}
      maxLength={props.maxLength}
      placeholder={props.placeholder}
      aria-invalid={props.error ? true : undefined}
      aria-describedby={props.error ? (props.errorId ?? `${props.id}-error`) : undefined}
      onChange={(e) => props.onChange(e.target.value)}
    />
  );
}

// ----------------------------------------------------------------------------- what this role may do (D-108, D-117, D-122)

/**
 * The buttons and sub-pages this signed-in role may use, from the same map the server enforces (accounts/access.ts). Hiding a control is
 * never the protection: the server and the database refuse anyway. It only keeps an organizer or scorer from pressing something that
 * cannot work.
 */
export function useCompetitionCaps(): CompetitionCapabilities {
  const { actor } = useAdmin();
  return competitionUiFor(actor.role);
}

/** Who did it, for the reason kept in the record of changes ("Entry added by organizer"). The owner's wording is unchanged. */
export function byRole(role: Actor['role']): string {
  return role === 'organizer' ? 'by organizer' : role === 'scorer' ? 'by scorer' : 'by owner';
}

/** A plain sentence where a job belongs to the owner, instead of a button that would be refused. */
export function OwnerJob({ children }: { children: ReactNode }) {
  return (
    <p className="ps-admin-callout ps-admin-callout-info">
      <Icon name="info" size={18} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
