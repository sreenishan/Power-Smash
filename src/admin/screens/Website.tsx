// Website (D-173, owner only): the owner changes the video gallery, the services and charges, the contact links and the Home page photo
// from the phone, without code. A thin entry so the router can lazy-load it; the tabs live in ./website/. What is saved reaches the
// public site only after the one-time "Website content from the admin" switch (the build variable PS_CONTENT_SOURCE, the owner's yes),
// and then at the next "Update the website".
import { useState } from 'react';
import { Icon } from '../ui';
import { UpdateWebsiteButton } from './UpdateWebsite';
import { ContactTab } from './website/Contact';
import { GalleryTab } from './website/Gallery';
import { CONTENT_SWITCH_NOTE } from './website/logic';
import { PhotoTab } from './website/Photo';
import { ServicesTab } from './website/Services';

type Tab = 'gallery' | 'services' | 'contact' | 'photo';
const TAB_LABEL: Record<Tab, string> = { gallery: 'Video gallery', services: 'Services and charges', contact: 'Contact links', photo: 'Home page photo' };

export { CONTENT_SWITCH_NOTE };

export function Website() {
  const [tab, setTab] = useState<Tab>('gallery');
  return (
    <div className="flex flex-col gap-4">
      <p className="ps-admin-callout ps-admin-callout-warn">
        <Icon name="info" size={18} />
        <span className="min-w-0">{CONTENT_SWITCH_NOTE}</span>
      </p>
      <div role="tablist" aria-label="Parts of the website" className="ps-admin-seg">
        {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>
      {tab === 'gallery' ? <GalleryTab /> : tab === 'services' ? <ServicesTab /> : tab === 'contact' ? <ContactTab /> : <PhotoTab />}
      <div className="ps-admin-sitebar">
        <p>When the website content switch is on, press &quot;Update the website&quot; after saving, and the site shows your changes in about 2 to 3 minutes.</p>
        <UpdateWebsiteButton small primary={false} />
      </div>
    </div>
  );
}
