// Website > Video gallery (D-173): the owner pastes YouTube links from the phone, types each title as YouTube shows it (D-016), chooses
// a label, and orders the list. The shared rule (src/lib/site-content/rules.ts) reads the video id from a link. Thumbnails come from
// YouTube's image host, which the site's content rules already allow.
import { useState, type ReactNode } from 'react';
import { validateGallery } from '../../../lib/site-content/rules';
import { GALLERY_LABEL_TEXT, GALLERY_LABELS, SITE_CONTENT_LIMITS, type GalleryLabel, type GalleryVideo } from '../../../lib/site-content/types';
import { Badge, Button, Confirm, Empty, Field, TextInput, btnCls, cardCls, inputCls, Icon, useAdmin, useBusy } from '../../ui';
import { galleryInputOf, galleryRowsOf, moved, newGalleryRow, REASONS, savedText, thumbnailOf, youtubeLinkOf, type GalleryRow } from './logic';
import { FieldError, Loaded, refusalOf, useResult } from './shared';

export function GalleryTab() {
  const { client } = useAdmin();
  const result = useResult(() => client.getGallery());
  return <Loaded result={result}>{(videos) => <GalleryForm initial={videos} />}</Loaded>;
}

/** The gallery editor for loaded data (exported for the server-render test). */
export function GalleryForm({ initial }: { initial: GalleryVideo[] }) {
  const { client, actor, notify, check } = useAdmin();
  const [rows, setRows] = useState<GalleryRow[]>(() => galleryRowsOf(initial));
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formText, setFormText] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, run] = useBusy();

  const setRow = (key: number, patch: Partial<GalleryRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  // row errors are keyed by position (videos.<n>.*): any change to the order or the length makes them point at the wrong row, so drop them
  const clearRowErrors = () => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('videos.'))));
  const add = () => {
    const r = newGalleryRow(paste, rows);
    if (!r.ok) {
      setPasteError(r.error);
      return;
    }
    clearRowErrors();
    setRows((rs) => [r.row, ...rs]);
    setPaste('');
    setPasteError(null);
  };
  const remove = (key: number) => {
    clearRowErrors();
    setRows((rs) => rs.filter((r) => r.key !== key));
  };
  const move = (i: number, by: -1 | 1) => {
    clearRowErrors();
    setRows((rs) => moved(rs, i, by));
  };

  const review = () => {
    const v = validateGallery(galleryInputOf(rows));
    const refused = refusalOf(v.ok ? undefined : v.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (v.ok) setAsking(true);
  };
  const save = async () => {
    const res = await run(() => client.saveGallery(actor, { videos: galleryInputOf(rows), reason: REASONS.gallery }));
    setAsking(false);
    if (!res) return;
    if (res.ok) {
      // the list shows what is stored now (ids read from links, titles trimmed); the screen is not reloaded
      setErrors({});
      setFormText(null);
      setRows(galleryRowsOf(res.data.gallery));
      notify(savedText(res.data.fields.length > 0));
      return;
    }
    const refused = refusalOf(res.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (refused.text === null) check(res);
  };
  const err = (k: string) => <FieldError text={errors[k]} />;
  const featured = rows.filter((r) => r.featured).length;

  return (
    <div className="flex flex-col gap-4">
      {/* its own form, so the phone keyboard's Go key adds the video instead of saving the gallery */}
      <form className={cardCls} aria-labelledby="ws-add-h" noValidate onSubmit={(e) => { e.preventDefault(); add(); }}>
        <h2 id="ws-add-h" className="text-body font-bold">Add a video</h2>
        <p className="mt-1 text-small text-fg-muted">Copy the link from the YouTube app (Share, then Copy link) and paste it here. New videos go to the top of the list.</p>
        <div className="mt-3 flex flex-col gap-2">
          <Field label="YouTube link or video id" htmlFor="ws-add">
            <TextInput id="ws-add" value={paste} onChange={(v) => { setPaste(v); setPasteError(null); }} placeholder="https://youtu.be/..." maxLength={300} />
          </Field>
          <FieldError text={pasteError} />
          <div><Button small type="submit" disabled={paste.trim() === '' || rows.length >= SITE_CONTENT_LIMITS.galleryVideos}>Add a video</Button></div>
        </div>
      </form>

      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
        <section className={cardCls} aria-labelledby="ws-list-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="ws-list-h" className="text-body font-bold">The gallery</h2>
            <span className="flex flex-wrap gap-2">
              <Badge>{rows.length === 1 ? '1 video' : `${rows.length} videos`}</Badge>
              <Badge tone={featured > 0 ? 'good' : 'neutral'}>{featured} on the Home page</Badge>
            </span>
          </div>
          <p className="mt-1 text-small text-fg-muted">Shown on the website in this order. Up to {SITE_CONTENT_LIMITS.galleryVideos} videos.</p>
          {rows.length === 0 ? (
            <div className="mt-3"><Empty>No videos yet. Until you add some, the website shows the latest videos of your YouTube channel.</Empty></div>
          ) : (
            <ol className="mt-3 flex flex-col gap-4">
              {rows.map((r, i) => (
                <GalleryItem key={r.key} row={r} index={i} last={i === rows.length - 1} setRow={setRow} move={move} remove={remove} err={err} />
              ))}
            </ol>
          )}
        </section>

        <FieldError text={formText} />
        <div><Button type="submit" variant="primary">Review and save</Button></div>
        {asking ? (
          <Confirm
            title="Save the video gallery?"
            body={`${rows.length === 1 ? '1 video' : `${rows.length} videos`}, ${featured} of them on the Home page. It shows on the site only once the website content switch is on.`}
            confirmLabel="Save"
            busy={busy}
            onConfirm={() => void save()}
            onCancel={() => setAsking(false)}
          />
        ) : null}
      </form>
    </div>
  );
}

function GalleryItem(props: {
  row: GalleryRow;
  index: number;
  last: boolean;
  setRow: (key: number, patch: Partial<GalleryRow>) => void;
  move: (i: number, by: -1 | 1) => void;
  remove: (key: number) => void;
  err: (k: string) => ReactNode;
}) {
  const { row: r, index: i, setRow, err } = props;
  const thumb = thumbnailOf(r.video);
  const link = youtubeLinkOf(r.video, r.isShort);
  const n = i + 1;
  return (
    <li className="flex flex-col gap-3 border-t border-line pt-3">
      <div className="flex items-start gap-3">
        {thumb ? <img src={thumb} alt="" width={128} height={72} loading="lazy" decoding="async" className="h-auto w-32 shrink-0 rounded-md border border-line" /> : null}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-small font-bold">Video {n}</p>
          <p className="break-all text-small text-fg-muted">Video id: {r.video}</p>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className={btnCls('quiet', true)}>
              <Icon name="externalLink" size={18} />Open on YouTube<span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      </div>
      {err(`videos.${i}.video`)}
      <Field label={`Video ${n}: title, exactly as on YouTube`} htmlFor={`ws-t-${r.key}`}>
        <TextInput id={`ws-t-${r.key}`} value={r.title} onChange={(v) => setRow(r.key, { title: v })} maxLength={SITE_CONTENT_LIMITS.galleryTitle + 20} />
      </Field>
      {err(`videos.${i}.title`)}
      <Field label={`Video ${n}: what kind of video`} htmlFor={`ws-l-${r.key}`}>
        <select id={`ws-l-${r.key}`} className={inputCls} value={r.label} onChange={(e) => setRow(r.key, { label: e.target.value as GalleryLabel | '' })}>
          <option value="">Choose...</option>
          {GALLERY_LABELS.map((l) => <option key={l} value={l}>{GALLERY_LABEL_TEXT[l]}</option>)}
        </select>
      </Field>
      {err(`videos.${i}.label`)}
      <Field label={`Video ${n}: tournament (optional)`} htmlFor={`ws-tn-${r.key}`}>
        <TextInput id={`ws-tn-${r.key}`} value={r.tournament} onChange={(v) => setRow(r.key, { tournament: v })} maxLength={SITE_CONTENT_LIMITS.galleryTournament + 20} />
      </Field>
      {err(`videos.${i}.tournament`)}
      <Field label={`Video ${n}: year (optional)`} htmlFor={`ws-y-${r.key}`} hint="Four digits, for example 2026.">
        <TextInput id={`ws-y-${r.key}`} value={r.year} onChange={(v) => setRow(r.key, { year: v })} inputMode="numeric" maxLength={4} />
      </Field>
      {err(`videos.${i}.year`)}
      <label className="flex min-h-tap items-center gap-3 text-body">
        <input type="checkbox" className="h-5 w-5" checked={r.isShort} onChange={(e) => setRow(r.key, { isShort: e.target.checked })} />
        Vertical Short or Reel
      </label>
      <label className="flex min-h-tap items-center gap-3 text-body">
        <input type="checkbox" className="h-5 w-5" checked={r.featured} onChange={(e) => setRow(r.key, { featured: e.target.checked })} />
        Show on the Home page
      </label>
      <div className="flex flex-wrap gap-2">
        <Button small onClick={() => props.move(i, -1)} disabled={i === 0}>Move up</Button>
        <Button small onClick={() => props.move(i, 1)} disabled={props.last}>Move down</Button>
        <Button small variant="danger" onClick={() => props.remove(r.key)}>Remove</Button>
      </div>
    </li>
  );
}
