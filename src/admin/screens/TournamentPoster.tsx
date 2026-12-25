// The poster of an approved tournament (D-167): choose a picture, look at it, then put it on the website; or take the poster off.
// The picture goes up privately first (POST /api/poster-upload, D-139). Only "Put it on the website" copies it to the public folder.
import { useState } from 'react';
import { POSTER_ACCEPT, posterIdOf } from '../../lib/contracts/poster';
import { sendPoster } from '../../lib/forms/poster-picture';
import { Button, Confirm, Field, useAdmin, useBusy } from '../ui';
import { deployText } from './competition/PageDetails';

const OFFLINE = 'The poster could not be sent. Check your connection and choose it again.';
const NO_UPLOAD = 'Poster upload is not working right now. Please try again later.';

type State = { step: 'idle' } | { step: 'working' } | { step: 'ready'; id: string; preview: string } | { step: 'failed'; message: string };

export function TournamentPosterForm({ tournamentId, tournamentName, onDone }: { tournamentId: string; tournamentName: string; onDone: () => void }) {
  const { client, actor, notify, check, bump } = useAdmin();
  const [state, setState] = useState<State>({ step: 'idle' });
  const [removing, setRemoving] = useState(false);
  const [busy, run] = useBusy();
  const id = `poster-${tournamentId}`;
  const choose = async (file: File | undefined) => {
    if (!file) return;
    setState({ step: 'working' });
    const sent = await sendPoster(file, OFFLINE);
    const posterId = sent.ok ? posterIdOf(sent.ref) : null;
    if (sent.ok && posterId) setState({ step: 'ready', id: posterId, preview: sent.preview });
    // the server's own words talk about the public form ("message us on WhatsApp"): not for this screen
    else setState({ step: 'failed', message: sent.ok || /form|WhatsApp/i.test(sent.message) ? NO_UPLOAD : sent.message });
  };
  const save = async (posterId: string | null) => {
    const r = await run(() => client.attachSubmissionPoster(actor, { tournamentId, posterId, reason: posterId ? 'Poster set by owner' : 'Poster taken off by owner' }));
    setRemoving(false);
    if (r && check(r)) {
      notify(`${posterId ? 'Poster saved.' : 'Poster taken off.'} ${deployText((r.data as { deploy?: string }).deploy)}`);
      bump();
      onDone();
    }
  };
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-md border border-line p-3" data-tournament-poster>
      <p className="text-small text-fg-muted">The poster shows at the top of the tournament&apos;s page. Everyone can see it, so check it for phone numbers and for photos of children first.</p>
      <Field label="Choose a picture (JPG, PNG or WebP)" htmlFor={id}>
        <input id={id} type="file" accept={POSTER_ACCEPT} disabled={state.step === 'working' || busy} className="min-h-tap w-full max-w-full text-small" onChange={(e) => void choose(e.target.files?.[0])} />
      </Field>
      <p role="status" aria-live="polite" className="text-small text-fg-muted">{state.step === 'working' ? 'Sending the picture...' : state.step === 'ready' ? 'Not on the website yet. Check the picture, then press the button.' : ''}</p>
      {state.step === 'ready' ? <img src={state.preview} alt={`New poster for ${tournamentName}`} width={160} className="h-auto w-40 rounded-md border border-line" /> : null}
      {state.step === 'failed' ? <p role="alert" className="text-small font-semibold text-ps-live">{state.message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <Button small variant="primary" busy={busy} disabled={state.step !== 'ready'} onClick={() => { if (state.step === 'ready') void save(state.id); }}>Put it on the website</Button>
        <Button small onClick={() => setRemoving(true)}>Take the poster off</Button>
        <Button small onClick={onDone}>Cancel</Button>
      </div>
      {removing ? <Confirm title={`Take the poster off "${tournamentName}"?`} body="The page shows a trophy instead after the next website update. You can add a poster again at any time." confirmLabel="Take it off" busy={busy} onConfirm={() => void save(null)} onCancel={() => setRemoving(false)} /> : null}
    </div>
  );
}
