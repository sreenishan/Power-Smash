// Small pieces shared by the "Website" tabs (D-173), built on the admin ui.tsx primitives (44 px targets, tokens, the admin styles only).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { StoreResult } from '../../../lib/admin/types';
import { Badge, Icon, LoadState, useAdmin } from '../../ui';

/** Loads once per change (the shell's `version`), keeping the whole result so a refusal's own sentence (errors.form) can be shown. */
export function useResult<T>(load: () => Promise<StoreResult<T>>): StoreResult<T> | null {
  const { version, signOut } = useAdmin();
  const [result, setResult] = useState<StoreResult<T> | null>(null);
  const seq = useRef(0);
  useEffect(() => {
    const mine = ++seq.current;
    setResult(null);
    void load().then((r) => {
      if (mine !== seq.current) return;
      if (!r.ok && r.code === 'UNAUTHORIZED') signOut();
      setResult(r);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  return result;
}

/** The loading skeleton, then the screen; a refusal shows the server's own sentence (for example "This needs the latest database update"). */
export function Loaded<T>({ result, children }: { result: StoreResult<T> | null; children: (data: T) => ReactNode }) {
  if (result === null) return <LoadState loading error={null}>{null}</LoadState>;
  if (!result.ok) {
    const form = result.errors?.['form'];
    return form ? <Callout tone="warn">{form}</Callout> : <LoadState loading={false} error={result.code}>{null}</LoadState>;
  }
  return <>{children(result.data)}</>;
}

/** An info or warning box (the admin callout styles). */
export function Callout({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return (
    <p role={tone === 'warn' ? 'alert' : undefined} className={tone === 'warn' ? 'ps-admin-callout ps-admin-callout-warn' : 'ps-admin-callout ps-admin-callout-info'}>
      <Icon name={tone === 'warn' ? 'alert' : 'info'} size={18} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** An error sentence under a field. */
export function FieldError({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return (
    <p role="alert" className="flex items-start gap-1.5 font-semibold text-ps-live">
      <Icon name="alert" size={18} className="mt-1" />
      <span className="min-w-0">{text}</span>
    </p>
  );
}

/** Whether a part shows the owner's saved wording or the website's own default wording. */
export function SavedBadge({ saved }: { saved: boolean }) {
  return <Badge tone={saved ? 'good' : 'neutral'}>{saved ? 'Your saved wording' : "The website's default wording"}</Badge>;
}

/** A refused save: the field errors to show, and the sentence for the bottom of the form (the server's own, or a pointer to the fields). */
export function refusalOf(errors: Record<string, string> | undefined): { fields: Record<string, string>; text: string | null } {
  const all = errors ?? {};
  const fields = Object.fromEntries(Object.entries(all).filter(([k]) => k !== 'form'));
  const text = all['form'] ?? (Object.keys(fields).length > 0 ? 'Some answers need a change: see the messages in red above.' : null);
  return { fields, text };
}
