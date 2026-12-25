// Website > Contact links (D-173): the YouTube channel, Instagram, Facebook and the WhatsApp community link the site shows. The shared rule
// (src/lib/site-content/rules.ts) accepts only https links on each network's own address and keeps them in one plain form (sharing
// extras such as ?si= are removed). A wa.me link is never accepted: it carries a phone number (D-029).
import { useState } from 'react';
import type { SiteContentAdminView } from '../../../lib/admin/site-content/types';
import { facebookPageLink, instagramProfileLink, validateContact, whatsappCommunityLink, youtubeChannelLink } from '../../../lib/site-content/rules';
import { Button, Confirm, Field, Icon, TextInput, btnCls, cardCls, useAdmin, useBusy } from '../../ui';
import { contactFormOf, contactInputOf, REASONS, savedText, type ContactForm } from './logic';
import { FieldError, Loaded, refusalOf, SavedBadge, useResult } from './shared';

type LinkField = keyof ContactForm;

const LINKS: readonly { key: LinkField; label: string; hint: string; plain: (s: string) => string | null }[] = [
  { key: 'youtubeUrl', label: 'YouTube channel', hint: 'For example https://www.youtube.com/@YourChannel', plain: youtubeChannelLink },
  { key: 'instagramUrl', label: 'Instagram profile', hint: 'For example https://www.instagram.com/yourname/', plain: instagramProfileLink },
  { key: 'facebookUrl', label: 'Facebook page', hint: 'For example https://www.facebook.com/yourpage', plain: facebookPageLink },
  {
    key: 'whatsappCommunityUrl',
    label: 'WhatsApp community link (optional)',
    hint: 'The invite link of your community or group (https://chat.whatsapp.com/...) or your channel (https://whatsapp.com/channel/...). Leave it empty to hide it.',
    plain: whatsappCommunityLink,
  },
];

export function ContactTab() {
  const { client } = useAdmin();
  const result = useResult(() => client.getSiteContent());
  return <Loaded result={result}>{(c) => <ContactLinksForm initial={c} />}</Loaded>;
}

/** The links form for loaded data (exported for the server-render test). */
export function ContactLinksForm({ initial }: { initial: SiteContentAdminView }) {
  const { client, actor, notify, check } = useAdmin();
  const [saved, setSaved] = useState(initial.saved.contact);
  const [f, setF] = useState<ContactForm>(() => contactFormOf(initial.contact));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formText, setFormText] = useState<string | null>(null);
  const [asking, setAsking] = useState<'save' | 'reset' | null>(null);
  const [busy, run] = useBusy();

  const review = () => {
    const v = validateContact(contactInputOf(f));
    const refused = refusalOf(v.ok ? undefined : v.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (v.ok) setAsking('save');
  };
  const submit = async (reset: boolean) => {
    const res = await run(() => client.saveSiteContent(actor, { contact: reset ? null : contactInputOf(f), reason: reset ? REASONS.contactReset : REASONS.contact }));
    setAsking(null);
    if (!res) return;
    if (res.ok) {
      setErrors({});
      setFormText(null);
      // the boxes show the links as stored: in their plain form, or the website's own links after a reset
      setF(contactFormOf(res.data.content.contact));
      setSaved(res.data.content.saved.contact);
      notify(savedText(res.data.fields.length > 0));
      return;
    }
    const refused = refusalOf(res.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (refused.text === null) check(res);
  };

  return (
    <form className={cardCls} aria-labelledby="ws-contact-h" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ws-contact-h" className="text-body font-bold">Contact links</h2>
        <SavedBadge saved={saved} />
      </div>
      <p className="mt-1 text-small text-fg-muted">Copy each link from the app (Share, then Copy link) and paste it here. Check it with &quot;Open to check&quot; before you save.</p>
      <div className="mt-3 flex flex-col gap-4">
        {LINKS.map((l) => {
          const plain = l.plain(f[l.key]);
          return (
            <div key={l.key} className="flex flex-col gap-2">
              <Field label={l.label} htmlFor={`ws-c-${l.key}`} hint={l.hint}>
                <TextInput id={`ws-c-${l.key}`} type="url" value={f[l.key]} onChange={(v) => setF((x) => ({ ...x, [l.key]: v }))} placeholder="https://" maxLength={600} />
              </Field>
              <FieldError text={errors[`contact.${l.key}`]} />
              {plain ? (
                <div>
                  <a href={plain} target="_blank" rel="noopener noreferrer" className={btnCls('quiet', true)}>
                    <Icon name="externalLink" size={18} />Open to check<span className="sr-only"> {l.label} (opens in a new tab)</span>
                  </a>
                </div>
              ) : null}
            </div>
          );
        })}
        <FieldError text={formText} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">Review and save the links</Button>
          {saved ? <Button onClick={() => setAsking('reset')}>Go back to the website&apos;s default links</Button> : null}
        </div>
      </div>
      {asking === 'save' ? (
        <Confirm
          title="Save the contact links?"
          body="Each link is saved in its plain form. They show on the site only once the website content switch is on."
          confirmLabel="Save"
          busy={busy}
          onConfirm={() => void submit(false)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
      {asking === 'reset' ? (
        <Confirm
          title="Go back to the website's default links?"
          body="Your saved links are removed, and the links written into the website are used again."
          confirmLabel="Use the default links"
          busy={busy}
          onConfirm={() => void submit(true)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </form>
  );
}
