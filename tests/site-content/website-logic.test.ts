// The pure helpers of the admin "Website" screens (D-173): adding a video from a pasted link, the rupee boxes, the links shown, the
// owner-facing sentences. Fictional values only.
import { describe, expect, it } from 'vitest';
import {
  chargeText,
  CONTENT_SWITCH_NOTE,
  contactFormOf,
  contactInputOf,
  galleryInputOf,
  galleryRowsOf,
  moved,
  newGalleryRow,
  posterIdOfPath,
  pricingFormOf,
  pricingInputOf,
  savedText,
  serviceFormsOf,
  servicesInputOf,
  thumbnailOf,
  youtubeLinkOf,
  type GalleryRow,
} from '../../src/admin/screens/website/logic';
import { defaultSiteContent } from '../../src/content/site-content';
import { SITE_CONTENT_MESSAGES as M } from '../../src/lib/site-content/rules';
import { SITE_CONTENT_LIMITS as L } from '../../src/lib/site-content/types';

describe('adding a video', () => {
  it('reads the id from a link, ticks "vertical" for a Shorts link, and leaves the label for the owner to choose', () => {
    const a = newGalleryRow('https://youtu.be/FAKEgal0001?si=FAKE', []);
    expect(a.ok && { ...a.row, key: 0 }).toEqual({ key: 0, video: 'FAKEgal0001', title: '', label: '', tournament: '', year: '', isShort: false, featured: false });
    const b = newGalleryRow('https://www.youtube.com/shorts/FAKEgal0002', []);
    expect(b.ok && b.row.isShort).toBe(true);
  });
  it('refuses a link that is not a YouTube video, one already listed, and a full list', () => {
    expect(newGalleryRow('https://evil.test/watch?v=FAKEgal0001', [])).toEqual({ ok: false, error: M.video });
    const rows = galleryRowsOf([{ videoId: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: null, year: null, isShort: false, featured: false }]);
    expect(newGalleryRow('https://www.youtube.com/watch?v=FAKEgal0001', rows)).toEqual({ ok: false, error: M.videoTwice });
    const full = Array.from({ length: L.galleryVideos }, (_, i) => ({ ...rows[0]!, key: i, video: `FAKEgal${String(i).padStart(4, '0')}` }));
    expect(newGalleryRow('FAKEgal9999', full)).toEqual({ ok: false, error: M.galleryTooMany });
  });
  it('turns the rows into what the store takes: empty tournament and year are not given', () => {
    const row: GalleryRow = { key: 1, video: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: '  ', year: '', isShort: true, featured: true };
    expect(galleryInputOf([row])).toEqual([{ video: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: null, year: null, isShort: true, featured: true }]);
    expect(galleryInputOf([{ ...row, tournament: 'Fake Cup', year: '2026' }])[0]).toMatchObject({ tournament: 'Fake Cup', year: '2026' });
  });
  it('moves a row up or down; the ends stay put', () => {
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
  it('the picture and the link come from YouTube only, for a real id only', () => {
    expect(thumbnailOf('FAKEgal0001')).toBe('https://i.ytimg.com/vi/FAKEgal0001/mqdefault.jpg');
    expect(youtubeLinkOf('FAKEgal0001', false)).toBe('https://www.youtube.com/watch?v=FAKEgal0001');
    expect(youtubeLinkOf('FAKEgal0001', true)).toBe('https://www.youtube.com/shorts/FAKEgal0001');
    for (const bad of ['', 'x', '"><img src=x>', 'FAKEgal000/']) {
      expect(thumbnailOf(bad)).toBeNull();
      expect(youtubeLinkOf(bad, false)).toBeNull();
    }
  });
});

describe('the rupee boxes', () => {
  it('show paise as rupees and turn them back into whole paise; nothing is filled in', () => {
    const f = pricingFormOf(defaultSiteContent.pricing);
    expect(f.minRupees).toBe(String(defaultSiteContent.pricing.dayChargeMinPaise / 100));
    expect(pricingInputOf(f)).toEqual({ ok: true, value: defaultSiteContent.pricing });
    const typed = pricingInputOf({ ...f, minRupees: '₹1,500', maxRupees: 'Rs. 2,000.50' });
    expect(typed.ok && [typed.value.dayChargeMinPaise, typed.value.dayChargeMaxPaise]).toEqual([150000, 200050]);
  });
  it('an empty or wrong box gets a sentence, with every other problem at once', () => {
    const f = pricingFormOf(defaultSiteContent.pricing);
    const empty = pricingInputOf({ ...f, minRupees: '', maxRupees: '12,34,5', travelNote: ' ' });
    expect(empty.ok).toBe(false);
    if (empty.ok) return;
    expect(empty.errors['pricing.dayChargeMinPaise']).toBe(M.dayChargeMin);
    expect(empty.errors['pricing.dayChargeMaxPaise']).toMatch(/commas/);
    expect(empty.errors['pricing.travelNote']).toBe(M.pricingNote);
    const order = pricingInputOf({ ...f, minRupees: '3000', maxRupees: '2000' });
    expect(!order.ok && order.errors).toEqual({ 'pricing.dayChargeMaxPaise': M.dayChargeOrder });
  });
  it('say the charge as a range, or one amount', () => {
    expect(chargeText({ dayChargeMinPaise: 200000, dayChargeMaxPaise: 250000 })).toBe('₹2,000 to ₹2,500');
    expect(chargeText({ dayChargeMinPaise: 200000, dayChargeMaxPaise: 200000 })).toBe('₹2,000');
  });
});

describe('services, links and the photo', () => {
  it('round-trip the default wording unchanged', () => {
    expect(servicesInputOf(serviceFormsOf(defaultSiteContent.services))).toEqual(defaultSiteContent.services.map((s) => ({ ...s, receives: [...s.receives] })));
    expect(contactInputOf(contactFormOf(defaultSiteContent.contact))).toEqual(defaultSiteContent.contact);
    expect(contactInputOf({ ...contactFormOf(defaultSiteContent.contact), whatsappCommunityUrl: '  ' }).whatsappCommunityUrl).toBeNull();
  });
  it('reads the upload id back from a stored picture name', () => {
    expect(posterIdOfPath('0123456789abcdef0123456789abcdef.jpg')).toBe('0123456789abcdef0123456789abcdef');
    expect(posterIdOfPath('../x.jpg')).toBeNull();
  });
});

describe('owner-facing sentences', () => {
  it('are plain English: no build variable, code or jargon, and they never promise the site already shows a save', () => {
    for (const t of [CONTENT_SWITCH_NOTE, savedText(true), savedText(false)]) {
      expect(t).not.toMatch(/PS_CONTENT_SOURCE|supabase|migration|RPC|SQL|JSON|[A-Z]{4,}_[A-Z]/i);
    }
    expect(CONTENT_SWITCH_NOTE).toMatch(/needs your yes/);
    expect(CONTENT_SWITCH_NOTE).toMatch(/Update the website/);
    expect(savedText(true)).toMatch(/not on the site until/);
    for (const m of Object.values(M)) expect(m).not.toMatch(/[A-Z]{4,}_[A-Z]|\b(RPC|SQL|jsonb|regex)\b/);
  });
});
