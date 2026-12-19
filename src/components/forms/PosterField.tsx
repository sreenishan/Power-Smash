/** @jsxImportSource react */
// The poster picker on /tournaments/submit (D-139). Loaded on its own (React.lazy in FieldRenderer.tsx), only when its step shows.
//
// The visitor picks a picture; the browser redraws it as a JPEG of at most POSTER_MAX_SIDE pixels (smaller, and without hidden data
// such as the GPS position a phone photo carries) and sends it to /api/poster-upload at once. The field's value is the signed
// reference the server answers, so the form only ever sends that, never the picture itself. A failed upload leaves the field empty
// with a plain message: the form can always be sent without a poster.
//
// The preview is a small data: URL drawn from the same canvas (the page's CSP allows data: images; blob: URLs are not allowed).
// Accessibility: a real file input with a visible label (the "Choose picture" button is that label), status text in a live region,
// errors linked with aria-describedby, 44 px targets.
import { useRef, useState, type ReactNode } from 'react';
import { POSTER_ACCEPT, POSTER_MAX_BYTES, POSTER_MAX_SIDE, POSTER_MAX_SOURCE_BYTES, POSTER_REF } from '../../lib/contracts/poster';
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

const TOO_BIG = 'That picture is too big. Please choose a smaller one.';
const NOT_PICTURE = 'That file is not a picture we can use. Please choose a JPG, PNG or WebP picture.';
const OFFLINE = 'The poster could not be sent. Check your connection and choose it again, or send the form without a poster.';

/** Draw the picture at most POSTER_MAX_SIDE on its long side. createImageBitmap applies the photo's own rotation (EXIF). */
async function redraw(file: File): Promise<{ canvas: HTMLCanvasElement }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, POSTER_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no_canvas');
  ctx.fillStyle = '#ffffff'; // a transparent PNG gets a white background, not black, as a JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas };
}

const toJpeg = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/** A small preview (at most 240 px wide) as a data: URL. */
function previewOf(canvas: HTMLCanvasElement): string {
  const w = Math.min(240, canvas.width);
  const small = document.createElement('canvas');
  small.width = w;
  small.height = Math.max(1, Math.round((canvas.height * w) / canvas.width));
  small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', 0.7);
}

export default function PosterField({ field: f, id, value, error, onChange, optional, hint, problem, describedBy }: PosterFieldProps) {
  const [state, setState] = useState<State>(value ? { step: 'done', preview: '' } : { step: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const statusId = `${id}-status`;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    onChange(f.name, '');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setState({ step: 'failed', message: NOT_PICTURE });
    if (file.size > POSTER_MAX_SOURCE_BYTES) return setState({ step: 'failed', message: TOO_BIG });
    setState({ step: 'working' });
    let blob: Blob | null = null;
    let preview = '';
    try {
      const { canvas } = await redraw(file);
      blob = await toJpeg(canvas, 0.85);
      if (blob && blob.size > POSTER_MAX_BYTES) blob = await toJpeg(canvas, 0.7);
      preview = previewOf(canvas);
    } catch {
      return setState({ step: 'failed', message: NOT_PICTURE });
    }
    if (!blob || blob.size > POSTER_MAX_BYTES) return setState({ step: 'failed', message: TOO_BIG });
    try {
      const res = await fetch('/api/poster-upload', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; ref?: unknown; message?: unknown } | null;
      if (res.ok && body?.ok && typeof body.ref === 'string' && POSTER_REF.test(body.ref)) {
        onChange(f.name, body.ref);
        return setState({ step: 'done', preview });
      }
      return setState({ step: 'failed', message: typeof body?.message === 'string' ? body.message : OFFLINE });
    } catch {
      return setState({ step: 'failed', message: OFFLINE });
    }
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
