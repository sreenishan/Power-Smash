// "Update the website" (tournament management step 2, D-134): the public pages are built ahead of time, so new tournaments, events,
// draws, the order of play and results show on powersmash.in only after a rebuild. This asks GitHub to rebuild and publish the site
// (the same strict deploy job as every change, D-008). Live scores do not need it: they update on their own.
import { useState } from 'react';
import { Button, Confirm, useAdmin, useBusy } from '../ui';

export const UPDATE_WEBSITE_BODY =
  'This rebuilds powersmash.in with everything you changed: new tournaments, events, entries, draws, the order of play and results. It takes about 2 to 3 minutes. Live scores update on their own and do not need this.';

export function UpdateWebsiteButton({ small, primary = true }: { small?: boolean; primary?: boolean }) {
  const { client, notify, check, bump } = useAdmin();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const go = async () => {
    setError(null);
    const r = await run(() => client.publishNow());
    setAsking(false);
    if (!r) return;
    if (r.ok) {
      notify(r.data.dispatched ? 'Update requested. powersmash.in shows your changes in about 2 to 3 minutes.' : 'Preview mode: nothing was sent.');
      bump();
    } else if (r.errors?.['form']) setError(r.errors['form']);
    else check(r);
  };
  return (
    <div>
      <Button small={small} variant={primary ? 'primary' : 'quiet'} onClick={() => { setError(null); setAsking(true); }}>Update the website</Button>
      {asking ? <Confirm title="Update the website now?" body={UPDATE_WEBSITE_BODY} confirmLabel="Update the website" busy={busy} onConfirm={() => void go()} onCancel={() => setAsking(false)} /> : null}
      {error ? <p role="alert" className="mt-2 font-semibold text-ps-live">{error}</p> : null}
    </div>
  );
}
