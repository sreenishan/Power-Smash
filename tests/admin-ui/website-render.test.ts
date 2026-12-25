// Server render of the admin "Website" area (D-173) with the memory store's fictional data: the switch note on top, the four tabs, the
// gallery with its thumbnails and links, the services and charges, the contact links, and the photo. Effects do not run in a server
// render, so loaded data is passed straight to the forms.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { menuFor } from '../../src/admin/AdminApp';
import { ROUTE_TITLE, TAB_LABEL } from '../../src/admin/messages';
import { Website } from '../../src/admin/screens/Website';
import { ContactLinksForm } from '../../src/admin/screens/website/Contact';
import { GalleryForm } from '../../src/admin/screens/website/Gallery';
import { CONTENT_SWITCH_NOTE } from '../../src/admin/screens/website/logic';
import { PhotoForm } from '../../src/admin/screens/website/Photo';
import { ServicesAndCharges } from '../../src/admin/screens/website/Services';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import type { Actor, StoreResult } from '../../src/lib/admin/types';

const OWNER: Actor = { userId: 'preview-owner', role: 'owner' };
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

function setup() {
  const client = new MemoryAdminStore({ now: () => new Date('2026-12-25T10:00:00.000Z') });
  const render = (el: ReactElement) => {
    const ctx: AdminCtx = { client, actor: OWNER, mode: 'preview', notify: () => undefined, check: ((r: StoreResult<unknown>) => r.ok) as AdminCtx['check'], signOut: () => undefined, version: 0, bump: () => undefined };
    return renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, el));
  };
  return { client, render };
}
function ok<T>(r: StoreResult<T>): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.data;
}

describe('the Website area', () => {
  it('is in the "Videos and pages" group of the side menu, for the owner only', () => {
    expect(ROUTE_TITLE.website).toBe('Website');
    expect(TAB_LABEL.website).toBe('Website');
    expect(menuFor('owner').find((g) => g.title === 'Videos and pages')?.routes).toContain('website');
    for (const role of ['organizer', 'scorer'] as const) expect(menuFor(role).flatMap((g) => g.routes)).not.toContain('website');
  });

  it('shows the switch note above four tabs, and the website update button below', () => {
    const { render } = setup();
    const html = render(createElement(Website));
    const t = text(html);
    expect(t).toContain(CONTENT_SWITCH_NOTE);
    expect(html).toContain('role="tablist"');
    for (const tab of ['Video gallery', 'Services and charges', 'Contact links', 'Home page photo']) expect(t).toContain(tab);
    expect(html).toContain('aria-selected="true"');
    expect(t).toContain('Update the website');
  });

  it('the gallery: every video with its picture, a YouTube link (Shorts open as Shorts), labelled fields and the two ticks', async () => {
    const { client, render } = setup();
    const videos = ok(await client.getGallery());
    const html = render(createElement(GalleryForm, { initial: videos }));
    const t = text(html);
    expect(t).toContain('Add a video');
    for (const v of videos) {
      expect(html).toContain(`src="https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg"`);
      expect(html).toContain(v.isShort ? `https://www.youtube.com/shorts/${v.videoId}` : `https://www.youtube.com/watch?v=${v.videoId}`);
    }
    expect(t).toContain(`${videos.length} videos`);
    expect(t).toContain(`${videos.filter((v) => v.featured).length} on the Home page`);
    expect(html).toMatch(/<label[^>]*for="ws-t-\d+"/);
    for (const label of ['Final', 'Semifinal', 'Quarterfinal', 'Highlights', 'Rally Shorts', 'Full match', 'Other']) expect(html).toContain(`>${label}</option>`);
    expect(t).toContain('Vertical Short or Reel');
    expect(t).toContain('Show on the Home page');
    expect(t).toContain('Move up');
    expect(t).toContain('Remove');
    expect(t).toContain('Review and save');
    expect(html).toContain('rel="noopener noreferrer"');
    // an empty gallery says what the website shows instead
    expect(text(render(createElement(GalleryForm, { initial: [] })))).toContain('the website shows the latest videos of your YouTube channel');
  });

  it('services and charges: the five services, the rupee boxes, the default-wording badges and no reset while nothing is saved', async () => {
    const { client, render } = setup();
    const view = ok(await client.getSiteContent());
    const html = render(createElement(ServicesAndCharges, { initial: view }));
    const t = text(html);
    // the names are in the text boxes; the summaries in the text areas
    for (const s of view.services) {
      expect(html).toContain(`value="${s.title}"`);
      expect(t).toContain(s.summary);
    }
    expect(html).toContain(`value="${view.pricing.dayChargeMinPaise / 100}"`);
    expect(html).toContain(`value="${view.pricing.dayChargeMaxPaise / 100}"`);
    expect(t).toContain('One-day charge from (rupees)');
    expect(t).toContain("The website's default wording");
    expect(t).not.toContain("Go back to the website's default");
    expect(t).toContain('never an amount you have not decided');
    const saved = text(render(createElement(ServicesAndCharges, { initial: { ...view, saved: { services: true, pricing: true, contact: false } } })));
    expect(saved).toContain('Your saved wording');
    expect(saved).toContain("Go back to the website's default wording");
    expect(saved).toContain("Go back to the website's default charges");
  });

  it('contact links: four labelled boxes, each with a link to check it', async () => {
    const { client, render } = setup();
    const view = ok(await client.getSiteContent());
    const html = render(createElement(ContactLinksForm, { initial: view }));
    const t = text(html);
    for (const label of ['YouTube channel', 'Instagram profile', 'Facebook page', 'WhatsApp community link (optional)']) expect(t).toContain(label);
    expect(html).toContain(`href="${view.contact.youtubeUrl}"`);
    expect(t).toContain('Open to check');
    expect(html).toContain('type="url"');
  });

  it('the photo: none yet, then a saved one; the preview says uploads do not work there', () => {
    const { render } = setup();
    const none = text(render(createElement(PhotoForm, { initial: null })));
    expect(none).toContain('No photo yet');
    expect(none).toContain('nothing is uploaded');
    expect(none).toContain('Describe the photo');
    expect(none).not.toContain('Take the photo off');
    const html = render(createElement(PhotoForm, { initial: { path: '0123456789abcdef0123456789abcdef.jpg', alt: 'Fake players shaking hands', viewUrl: 'https://fakeref.supabase.co/storage/v1/object/public/tournament-posters/0123456789abcdef0123456789abcdef.jpg' } }));
    expect(html).toContain('alt="Fake players shaking hands"');
    expect(text(html)).toContain('Take the photo off');
    expect(html).toContain('accept="image/jpeg,image/png,image/webp"');
  });
});
