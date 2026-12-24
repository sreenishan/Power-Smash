// Browser only: turn a chosen picture into a small JPEG and send it to POST /api/poster-upload (D-139). Shared by the listing form
// (PosterField.tsx) and the admin's "Poster" button (D-167), so both follow the same limits. Redrawing also drops hidden data such as
// the GPS position a phone photo carries.
import { POSTER_MAX_BYTES, POSTER_MAX_SIDE, POSTER_MAX_SOURCE_BYTES, POSTER_REF } from '../contracts/poster';

export const TOO_BIG = 'That picture is too big. Please choose a smaller one.';
export const NOT_PICTURE = 'That file is not a picture we can use. Please choose a JPG, PNG or WebP picture.';

export type PosterSent = { ok: true; ref: string; preview: string } | { ok: false; message: string };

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

/** A small preview (at most 240 px wide) as a data: URL (the page's CSP allows data: images, not blob: addresses). */
function previewOf(canvas: HTMLCanvasElement): string {
  const w = Math.min(240, canvas.width);
  const small = document.createElement('canvas');
  small.width = w;
  small.height = Math.max(1, Math.round((canvas.height * w) / canvas.width));
  small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL('image/jpeg', 0.7);
}

/** Why a chosen file cannot be used, before anything is read; null when it can be tried. */
export function posterFileProblem(file: { type: string; size: number }): string | null {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return NOT_PICTURE;
  return file.size > POSTER_MAX_SOURCE_BYTES ? TOO_BIG : null;
}

/** Shrink the picture and upload it. `offline` is the text shown when the server cannot be reached. */
export async function sendPoster(file: File, offline: string): Promise<PosterSent> {
  const problem = posterFileProblem(file);
  if (problem) return { ok: false, message: problem };
  let blob: Blob | null = null;
  let preview = '';
  try {
    const { canvas } = await redraw(file);
    blob = await toJpeg(canvas, 0.85);
    if (blob && blob.size > POSTER_MAX_BYTES) blob = await toJpeg(canvas, 0.7);
    preview = previewOf(canvas);
  } catch {
    return { ok: false, message: NOT_PICTURE };
  }
  if (!blob || blob.size > POSTER_MAX_BYTES) return { ok: false, message: TOO_BIG };
  try {
    const res = await fetch('/api/poster-upload', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; ref?: unknown; message?: unknown } | null;
    if (res.ok && body?.ok && typeof body.ref === 'string' && POSTER_REF.test(body.ref)) return { ok: true, ref: body.ref, preview };
    return { ok: false, message: typeof body?.message === 'string' ? body.message : offline };
  } catch {
    return { ok: false, message: offline };
  }
}
