/** @jsxImportSource react */
// The poster picker on /tournaments/submit (D-139). Loaded on its own (React.lazy in FieldRenderer.tsx), only when its step shows.
//
// The visitor picks a picture; the browser redraws it as a JPEG of at most POSTER_MAX_SIDE pixels (smaller, and without hidden data
// such as the GPS position a phone photo carries) and sends it to /api/poster-upload at once. The field's value is the signed
// reference the server answers, so the form only ever sends that, never the picture itself. A failed upload leaves the field empty
// with a plain message. The form needs a poster (D-171), so the message points to WhatsApp when the upload keeps failing.
//
// The preview is a small data: URL drawn from the same canvas (the page's CSP allows data: images; blob: URLs are not allowed).
// Accessibility: a real file input with a visible label (the "Choose picture" button is that label), status text in a live region,
// errors linked with aria-describedby, 44 px targets.
import { useRef, useState, type ReactNode } from 'react';
import { POSTER_ACCEPT } from '../../lib/contracts/poster';
import { sendPoster } from '../../lib/forms/poster-picture';
import type { FieldDef, FieldValue } from '../../lib/forms/types';
import { buttonQuiet, errorClass, fieldWrapClass, labelClass } from './styles';
import { AlertIcon } from './icons';

export interface PosterFieldProps {
  field: FieldDef;
  id: string;
  value: string;
  error: string | undefined;
  onChange: (name: string, value: FieldValue) => void;
  optional: ReactNode;
  hint: ReactNode;
  problem: ReactNode;
  describedBy: string | undefined;
}

type State = { step: 'idle' } | { step: 'working' } | { step: 'done'; preview: string } | { step: 'failed'; message: string };

const OFFLINE = 'The poster could not be sent. Check your connection and choose it again. If it keeps failing, message us on WhatsApp.';

export default function PosterField({ field: f, id, value, error, onChange, optional, hint, problem, describedBy }: PosterFieldProps) {
  const [state, setState] = useState<State>(value ? { step: 'done', preview: '' } : { step: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const statusId = `${id}-status`;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    onChange(f.name, '');
    setState({ step: 'working' });
    const sent = await sendPoster(file, OFFLINE);
    if (!sent.ok) return setState({ step: 'failed', message: sent.message });
    onChange(f.name, sent.ref);
    setState({ step: 'done', preview: sent.preview });
  };

  const remove = () => {
    onChange(f.name, '');
    setState({ step: 'idle' });
    if (input.current) input.current.value = '';
  };

  const working = state.step === 'working';
  const describe = [describedBy, statusId].filter(Boolean).join(' ');
  return (
    <div className={fieldWrapClass}>
      <span className={labelClass}>
        {f.label}
        {optional}
      </span>
      {hint}
      <div className="flex flex-wrap items-center gap-3">
        {/* the label is the visible button; the real file input stays reachable by keyboard and screen readers */}
        <label htmlFor={id} className={`${buttonQuiet} cursor-pointer normal-case has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ps-court`}>
          {state.step === 'done' ? 'Choose another picture' : 'Choose picture'}
          <input
            ref={input}
            id={id}
            name={f.name}
            type="file"
            accept={POSTER_ACCEPT}
            className="sr-only"
            disabled={working}
            aria-required={f.optional ? undefined : true}
            aria-describedby={describe || undefined}
            aria-invalid={error || state.step === 'failed' ? true : undefined}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
        </label>
        {state.step === 'done' ? (
          <button type="button" className={`${buttonQuiet} normal-case`} onClick={remove}>
            Remove
          </button>
        ) : null}
      </div>
      <p id={statusId} role="status" aria-live="polite" className="text-small text-fg-muted">
        {working ? 'Sending the picture...' : state.step === 'done' ? 'Poster added.' : ''}
      </p>
      {state.step === 'done' && state.preview ? <img src={state.preview} alt="Your poster" width={120} className="h-auto w-[120px] rounded-md border border-line" /> : null}
      {state.step === 'failed' ? (
        <p role="alert" className={errorClass}>
          <AlertIcon className="mt-0.5 shrink-0" width={16} height={16} />
          <span>{state.message}</span>
        </p>
      ) : null}
      {problem}
    </div>
  );
}
