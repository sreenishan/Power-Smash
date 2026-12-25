// Website > Home page photo (D-173): ONE optional photo for the top of the Home page (the About page uses it too), with a description
// for people who cannot see it. It uses the tournament-poster path that already exists (D-139, D-167): the picture is shrunk in the browser
// (which also drops hidden data such as the GPS position), sent privately to POST /api/poster-upload, and only "Save the photo" copies it
// to the public poster folder and records it. Taking it off keeps the brand pattern on the pages.
import { useState } from 'react';
import type { SiteContentAdminView } from '../../../lib/admin/site-content/types';
import { POSTER_ACCEPT, posterIdOf } from '../../../lib/contracts/poster';
import { sendPoster } from '../../../lib/forms/poster-picture';
import { validateHeroImage } from '../../../lib/site-content/rules';
import { SITE_CONTENT_LIMITS } from '../../../lib/site-content/types';
import { Badge, Button, Confirm, Field, TextInput, cardCls, useAdmin, useBusy } from '../../ui';
import { posterIdOfPath, REASONS, savedText } from './logic';
import { Callout, FieldError, Loaded, refusalOf, useResult } from './shared';

const OFFLINE = 'The photo could not be sent. Check your connection and choose it again.';
const NO_UPLOAD = 'Photo upload is not working right now. Please try again later.';
const CHOOSE_FIRST = 'Choose a photo first.';

type Upload = { step: 'idle' } | { step: 'working' } | { step: 'ready'; id: string; preview: string } | { step: 'failed'; message: string };

export function PhotoTab() {
  const { client } = useAdmin();
  const result = useResult(() => client.getSiteContent());
  return <Loaded result={result}>{(c) => <PhotoForm initial={c.heroImage} />}</Loaded>;
}

/** The photo form for loaded data (exported for the server-render test). */
export function PhotoForm({ initial }: { initial: SiteContentAdminView['heroImage'] }) {
  const { client, actor, notify, check, mode } = useAdmin();
  const [current, setCurrent] = useState(initial);
  const [upload, setUpload] = useState<Upload>({ step: 'idle' });
  const [alt, setAlt] = useState(initial?.alt ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formText, setFormText] = useState<string | null>(null);
  const [asking, setAsking] = useState<'save' | 'remove' | null>(null);
  const [busy, run] = useBusy();

  // the photo to save: a new upload, or the stored one (then only the description changes)
  const posterId = upload.step === 'ready' ? upload.id : current ? posterIdOfPath(current.path) : null;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setUpload({ step: 'working' });
    const sent = await sendPoster(file, OFFLINE);
    const id = sent.ok ? posterIdOf(sent.ref) : null;
    if (sent.ok && id) setUpload({ step: 'ready', id, preview: sent.preview });
    // the server's own words talk about the public listing form ("message us on WhatsApp"): not for this screen
    else setUpload({ step: 'failed', message: sent.ok || /form|WhatsApp/i.test(sent.message) ? NO_UPLOAD : sent.message });
  };
  const review = () => {
    const v = posterId === null ? { ok: false as const, errors: { 'photo.posterId': CHOOSE_FIRST } } : validateHeroImage({ posterId, alt });
    const refused = refusalOf(v.ok ? undefined : v.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (v.ok) setAsking('save');
  };
  const submit = async (id: string | null) => {
    const res = await run(() => client.saveSiteMedia(actor, { posterId: id, alt: id === null ? '' : alt, reason: id === null ? REASONS.photoOff : REASONS.photo }));
    setAsking(null);
    if (!res) return;
    if (res.ok) {
      setErrors({});
      setFormText(null);
      setCurrent(res.data.heroImage);
      setUpload({ step: 'idle' });
      setAlt(res.data.heroImage?.alt ?? '');
      notify(savedText(res.data.fields.length > 0));
      return;
    }
    const refused = refusalOf(res.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (refused.text === null) check(res);
  };

  return (
    <form className={cardCls} aria-labelledby="ws-photo-h" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ws-photo-h" className="text-body font-bold">Home page photo</h2>
        <Badge tone={current ? 'good' : 'neutral'}>{current ? 'A photo is saved' : 'No photo'}</Badge>
      </div>
      <p className="mt-1 text-small text-fg-muted">One optional photo for the top of the Home page; the About page uses it too. A wide photo works best. Everyone can see it, so check it for phone numbers and for photos of children first.</p>
      <div className="mt-3 flex flex-col gap-3">
        {current ? (
          current.viewUrl ? (
            <img src={current.viewUrl} alt={current.alt} width={320} className="h-auto w-full max-w-xs rounded-md border border-line" />
          ) : (
            <p className="text-small text-fg-muted">A photo is saved{mode === 'preview' ? ' (the preview cannot show it)' : ''}.</p>
          )
        ) : (
          <p className="text-small text-fg-muted">No photo yet: the pages show the Power Smash brand pattern.</p>
        )}
        {mode === 'preview' ? <Callout>In this preview, choosing a photo does not work: nothing is uploaded.</Callout> : null}
        <Field label={current ? 'Choose a different photo (JPG, PNG or WebP)' : 'Choose a photo (JPG, PNG or WebP)'} htmlFor="ws-photo-file">
          <input id="ws-photo-file" type="file" accept={POSTER_ACCEPT} disabled={upload.step === 'working' || busy} className="min-h-tap w-full max-w-full text-small" onChange={(e) => void choose(e.target.files?.[0])} />
        </Field>
        <p role="status" aria-live="polite" className="text-small text-fg-muted">
          {upload.step === 'working' ? 'Sending the photo...' : upload.step === 'ready' ? 'Not saved yet. Check the photo, describe it, then press the button.' : ''}
        </p>
        {upload.step === 'ready' ? <img src={upload.preview} alt="The new photo, not saved yet" width={240} className="h-auto w-60 max-w-full rounded-md border border-line" /> : null}
        {upload.step === 'failed' ? <FieldError text={upload.message} /> : null}
        <FieldError text={errors['photo.posterId']} />
        <Field label="Describe the photo" htmlFor="ws-photo-alt" hint="For people who cannot see it, for example: Players shaking hands after a final.">
          <TextInput id="ws-photo-alt" value={alt} onChange={setAlt} maxLength={SITE_CONTENT_LIMITS.heroImageAlt + 20} />
        </Field>
        <FieldError text={errors['photo.alt']} />
        <FieldError text={formText} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={upload.step === 'working'}>Review and save the photo</Button>
          {current ? <Button onClick={() => setAsking('remove')}>Take the photo off</Button> : null}
        </div>
      </div>
      {asking === 'save' ? (
        <Confirm
          title="Save the Home page photo?"
          body="Everyone will be able to see it on the Home and About pages, once the website content switch is on."
          confirmLabel="Save the photo"
          busy={busy}
          onConfirm={() => void submit(posterId)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
      {asking === 'remove' ? (
        <Confirm
          title="Take the Home page photo off?"
          body="The pages show the brand pattern instead. You can add a photo again at any time."
          confirmLabel="Take it off"
          busy={busy}
          onConfirm={() => void submit(null)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </form>
  );
}
