// The website content rules (D-173): one module shared by the admin "Website" screens, both admin stores, the build loader and, rule
// for rule, the SQL of migration 0041. Fictional text, links and video ids only.
import { describe, expect, it } from 'vitest';
import { defaultSiteContent } from '../../src/content/site-content';
import {
  CONTACT_LINK_FIELDS,
  SITE_CONTENT_MESSAGES as M,
  contactProblems,
  facebookPageLink,
  galleryEditRowOf,
  galleryProblems,
  instagramProfileLink,
  isPlainContactLink,
  mediaProblems,
  pricingProblems,
  sameContent,
  servicesProblems,
  validateContact,
  validateGallery,
  validateHeroImage,
  validatePricing,
  validateServices,
  whatsappCommunityLink,
  youtubeChannelLink,
  type GalleryEditRow,
  type ServiceEditInput,
} from '../../src/lib/site-content/rules';
import { SERVICE_KEYS, SITE_CONTENT_LIMITS as L } from '../../src/lib/site-content/types';

// built at run time: the Unicode line and paragraph separators are never typed literally into a source file
const LINE_SEP = String.fromCharCode(0x2028);
const PARA_SEP = String.fromCharCode(0x2029);
const NEL = String.fromCharCode(0x85);

const services = (): ServiceEditInput[] =>
  SERVICE_KEYS.map((key, i) => ({ key, title: `Fake service ${i + 1}`, summary: `Fake summary number ${i + 1}.`, receives: [`Fake line ${i + 1}`] }));
const PRICING = { dayChargeMinPaise: 100000, dayChargeMaxPaise: 150000, dayChargeBasis: 'fake basis words', travelNote: 'Fake travel note', foodNote: 'Fake food note', estimateNote: 'Fake estimate note.' };
const CONTACT = { youtubeUrl: 'https://www.youtube.com/@FakeChannel', instagramUrl: 'https://www.instagram.com/fake_profile/', facebookUrl: 'https://www.facebook.com/FakePage', whatsappCommunityUrl: null };
const row = (over: Partial<GalleryEditRow> = {}): GalleryEditRow => ({ video: 'FAKEgal0001', title: 'Fake Cup 2026 Final', label: 'final', tournament: 'Fake Cup', year: '2026', isShort: false, featured: true, ...over });
const errorsOf = <T,>(v: { ok: true; value: T } | { ok: false; errors: Record<string, string> }): Record<string, string> => (v.ok ? {} : v.errors);

describe('the default wording passes the rules unchanged (the admin shows it and can save it as it is)', () => {
  it('services, charges and links of src/content/site-content.ts', () => {
    expect(validateServices(defaultSiteContent.services)).toEqual({ ok: true, value: defaultSiteContent.services });
    expect(validatePricing(defaultSiteContent.pricing)).toEqual({ ok: true, value: defaultSiteContent.pricing });
    expect(validateContact(defaultSiteContent.contact)).toEqual({ ok: true, value: defaultSiteContent.contact });
    expect(servicesProblems(defaultSiteContent.services)).toEqual([]);
    expect(pricingProblems(defaultSiteContent.pricing)).toEqual([]);
    expect(contactProblems(defaultSiteContent.contact)).toEqual([]);
    expect(galleryProblems(defaultSiteContent.gallery)).toEqual([]);
  });
});

describe('services', () => {
  it('keeps the five services in their fixed order and cleans the text (spaces at the ends, line breaks in a paragraph)', () => {
    const input = services();
    input[0] = { ...input[0]!, title: '  Fake   coverage ', summary: 'Fake first line.\nFake second line.', receives: ['  Fake line one  ', `Fake\tline two`] };
    const v = validateServices(input);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.value.map((s) => s.key)).toEqual([...SERVICE_KEYS]);
    expect(v.value[0]).toEqual({ key: 'tournament', title: 'Fake coverage', summary: 'Fake first line. Fake second line.', receives: ['Fake line one', 'Fake line two'] });
  });
  it('refuses a missing, extra or reordered service with one plain sentence', () => {
    expect(errorsOf(validateServices(services().slice(0, 4)))).toEqual({ 'services.form': M.servicesForm });
    expect(errorsOf(validateServices([...services(), services()[0]!]))).toEqual({ 'services.form': M.servicesForm });
    const swapped = services();
    [swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!];
    expect(errorsOf(validateServices(swapped))).toEqual({ 'services.form': M.servicesForm });
  });
  it('names each bad field', () => {
    const input = services();
    input[1] = { ...input[1]!, title: ' ', summary: 's'.repeat(L.serviceSummary + 1) };
    input[2] = { ...input[2]!, receives: [] };
    input[3] = { ...input[3]!, receives: ['ok', '', 'x'.repeat(L.receivesLine + 1)] };
    input[4] = { ...input[4]!, receives: Array.from({ length: L.receivesLines + 1 }, (_, i) => `Fake ${i}`) };
    expect(errorsOf(validateServices(input))).toEqual({
      'services.1.title': M.serviceTitle,
      'services.1.summary': M.serviceSummary,
      'services.2.receives': M.receivesCount,
      'services.3.receives.1': M.receivesLine,
      'services.3.receives.2': M.receivesLine,
      'services.4.receives': M.receivesCount,
    });
  });
  it('counts characters like PostgreSQL (an emoji is one) and refuses the control characters the SQL refuses', () => {
    const sixty = `${'t'.repeat(57)}\u{1F3F8}\u{1F3F8}\u{1F3F8}`;
    const input = services();
    input[0] = { ...input[0]!, title: sixty };
    expect(validateServices(input).ok).toBe(true);
    input[0] = { ...input[0]!, title: `${sixty}t` };
    expect(errorsOf(validateServices(input))).toEqual({ 'services.0.title': M.serviceTitle });
    for (const c of ['\u0000', '\u0007', '\u007f', NEL, '\u009f']) {
      const bad = services();
      bad[0] = { ...bad[0]!, title: `Fake${c}name` };
      expect(validateServices(bad).ok, JSON.stringify(c)).toBe(false);
      expect(servicesProblems([{ ...bad[0]!, title: `Fake${c}name` }, ...defaultSiteContent.services.slice(1)]).length, JSON.stringify(c)).toBeGreaterThan(0);
    }
    // the separators are white space in a paragraph: they become one space
    const sep = services();
    sep[0] = { ...sep[0]!, summary: `Fake one.${LINE_SEP}Fake two.${PARA_SEP}Fake three.` };
    const v = validateServices(sep);
    expect(v.ok && v.value[0]!.summary).toBe('Fake one. Fake two. Fake three.');
    // Tamil text and ordinary punctuation are fine
    const ta = services();
    ta[0] = { ...ta[0]!, title: 'பூப்பந்து coverage – Fake' };
    expect(validateServices(ta).ok).toBe(true);
  });
});

describe('charges', () => {
  it('takes whole paise, lowest up to highest; one fixed amount is both ends', () => {
    expect(validatePricing(PRICING)).toEqual({ ok: true, value: PRICING });
    expect(validatePricing({ ...PRICING, dayChargeMaxPaise: PRICING.dayChargeMinPaise }).ok).toBe(true);
    expect(validatePricing({ ...PRICING, dayChargeMinPaise: 1, dayChargeMaxPaise: L.dayChargeMaxPaise }).ok).toBe(true);
  });
  it('never fills an amount in, and names each problem', () => {
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMinPaise: 0 }))).toEqual({ 'pricing.dayChargeMinPaise': M.dayChargeMin });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMinPaise: 1000.5 }))).toEqual({ 'pricing.dayChargeMinPaise': M.dayChargeMin });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMinPaise: -100 }))).toEqual({ 'pricing.dayChargeMinPaise': M.dayChargeMin });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMaxPaise: Number.NaN }))).toEqual({ 'pricing.dayChargeMaxPaise': M.dayChargeMax });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMaxPaise: L.dayChargeMaxPaise + 1 }))).toEqual({ 'pricing.dayChargeMaxPaise': M.dayChargeTooHigh });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMinPaise: L.dayChargeMaxPaise + 1, dayChargeMaxPaise: L.dayChargeMaxPaise + 2 }))).toEqual({
      'pricing.dayChargeMinPaise': M.dayChargeTooHigh,
      'pricing.dayChargeMaxPaise': M.dayChargeTooHigh,
    });
    expect(errorsOf(validatePricing({ ...PRICING, dayChargeMaxPaise: 99999 }))).toEqual({ 'pricing.dayChargeMaxPaise': M.dayChargeOrder });
  });
  it('the four notes are required, at most 300 characters, and kept as one paragraph', () => {
    expect(errorsOf(validatePricing({ ...PRICING, travelNote: '  ', foodNote: '', dayChargeBasis: 'b'.repeat(L.pricingNote + 1) }))).toEqual({
      'pricing.travelNote': M.pricingNote,
      'pricing.foodNote': M.pricingNote,
      'pricing.dayChargeBasis': M.pricingNote,
    });
    const v = validatePricing({ ...PRICING, estimateNote: 'Fake first.\n\nFake second.' });
    expect(v.ok && v.value.estimateNote).toBe('Fake first. Fake second.');
  });
});

describe('contact links: https only, on the network\'s own address, in one plain form', () => {
  it('YouTube: a channel by @handle or /channel/<id>; the sharing extras and a tab are dropped', () => {
    for (const [given, plain] of [
      ['https://www.youtube.com/@FakeChannel', 'https://www.youtube.com/@FakeChannel'],
      ['youtube.com/@FakeChannel', 'https://www.youtube.com/@FakeChannel'],
      ['https://m.youtube.com/@FakeChannel?si=FAKEshare', 'https://www.youtube.com/@FakeChannel'],
      ['https://www.youtube.com/@FakeChannel/videos', 'https://www.youtube.com/@FakeChannel'],
      ['https://youtube.com/channel/UCfakefakefakefakefake00', 'https://www.youtube.com/channel/UCfakefakefakefakefake00'],
    ] as const) expect(youtubeChannelLink(given), given).toBe(plain);
    for (const bad of [
      '',
      'http://www.youtube.com/@FakeChannel',
      'https://www.youtube.com/watch?v=FAKEvid0001',
      'https://youtu.be/FAKEvid0001',
      'https://www.youtube.com/',
      'https://evil.test/@FakeChannel',
      'https://youtube.com.evil.test/@FakeChannel',
      'https://user:pass@www.youtube.com/@FakeChannel',
      'https://www.youtube.com:8443/@FakeChannel',
      "javascript:alert('x')",
      'https://www.youtube.com/@Fake"Channel',
    ]) expect(youtubeChannelLink(bad), bad).toBeNull();
  });
  it('Instagram: one profile name', () => {
    expect(instagramProfileLink('instagram.com/fake_profile')).toBe('https://www.instagram.com/fake_profile/');
    expect(instagramProfileLink('https://www.instagram.com/fake.profile?igsh=FAKEshare')).toBe('https://www.instagram.com/fake.profile/');
    for (const bad of ['https://www.instagram.com/', 'https://www.instagram.com/p/FAKEpost/', 'https://www.instagram.com/fake-profile/', `https://www.instagram.com/${'f'.repeat(31)}/`, 'https://instagram.evil.test/fake']) {
      expect(instagramProfileLink(bad), bad).toBeNull();
    }
  });
  it('Facebook: a page (up to three parts) or profile.php with its number', () => {
    for (const [given, plain] of [
      ['https://www.facebook.com/profile.php?id=12345678&mibextid=FAKE', 'https://www.facebook.com/profile.php?id=12345678'],
      ['https://m.facebook.com/FakePage/', 'https://www.facebook.com/FakePage'],
      ['facebook.com/people/Fake-Page/12345678/', 'https://www.facebook.com/people/Fake-Page/12345678'],
    ] as const) expect(facebookPageLink(given), given).toBe(plain);
    for (const bad of ['https://www.facebook.com/', 'https://www.facebook.com/profile.php', 'https://www.facebook.com/profile.php?id=fake', 'https://www.facebook.com/profile.php/x', 'https://www.facebook.com/a/b/c/d', 'https://evil.test/FakePage']) {
      expect(facebookPageLink(bad), bad).toBeNull();
    }
  });
  it('WhatsApp: a community invite or a channel, never a wa.me link (it carries a phone number)', () => {
    expect(whatsappCommunityLink('https://chat.whatsapp.com/FAKEinvite000000000000?mode=FAKE')).toBe('https://chat.whatsapp.com/FAKEinvite000000000000');
    expect(whatsappCommunityLink('https://www.whatsapp.com/channel/FAKEchannel00000000000/')).toBe('https://whatsapp.com/channel/FAKEchannel00000000000');
    for (const bad of ['https://wa.me/910000000000', 'https://api.whatsapp.com/send?phone=910000000000', 'https://chat.whatsapp.com/', 'https://chat.whatsapp.com/short', 'https://whatsapp.com/channel/short', 'http://chat.whatsapp.com/FAKEinvite000000000000']) {
      expect(whatsappCommunityLink(bad), bad).toBeNull();
    }
  });
  it('every plain form matches the stored pattern the SQL checks, and the community link may be left empty', () => {
    const v = validateContact({ youtubeUrl: ' youtube.com/@FakeChannel ', instagramUrl: 'instagram.com/fake_profile', facebookUrl: 'facebook.com/FakePage', whatsappCommunityUrl: '  ' });
    expect(v).toEqual({ ok: true, value: CONTACT });
    if (v.ok) for (const f of CONTACT_LINK_FIELDS) if (v.value[f] !== null) expect(isPlainContactLink(f, v.value[f]), f).toBe(true);
    expect(errorsOf(validateContact({ youtubeUrl: 'https://evil.test/@x', instagramUrl: '', facebookUrl: 'x', whatsappCommunityUrl: 'https://wa.me/910000000000' }))).toEqual({
      'contact.youtubeUrl': M.youtubeUrl,
      'contact.instagramUrl': M.instagramUrl,
      'contact.facebookUrl': M.facebookUrl,
      'contact.whatsappCommunityUrl': M.whatsappCommunityUrl,
    });
  });
});

describe('gallery', () => {
  it('reads ids from pasted links, trims titles, empty tournament and year are not given', () => {
    const v = validateGallery([row({ video: 'https://youtu.be/FAKEgal0001?si=FAKE', title: '  Fake Cup 2026 Final  ' }), row({ video: 'https://www.youtube.com/shorts/FAKEgal0002', label: 'rally', tournament: ' ', year: '', isShort: true, featured: false })]);
    expect(v).toEqual({
      ok: true,
      value: [
        { videoId: 'FAKEgal0001', title: 'Fake Cup 2026 Final', label: 'final', tournament: 'Fake Cup', year: 2026, isShort: false, featured: true },
        { videoId: 'FAKEgal0002', title: 'Fake Cup 2026 Final', label: 'rally', tournament: null, year: null, isShort: true, featured: false },
      ],
    });
    expect(validateGallery([row({ year: 2026 })]).ok).toBe(true);
    expect(validateGallery([]).ok).toBe(true);
  });
  it('names each bad field', () => {
    const v = validateGallery([
      row(),
      row({ video: 'https://youtu.be/FAKEgal0001' }),
      row({ video: 'https://evil.test/watch?v=FAKEgal0003', title: '', label: 'semi' }),
      row({ video: 'FAKEgal0004', title: 'Two\nlines', tournament: 't'.repeat(L.galleryTournament + 1), year: '26' }),
      row({ video: 'FAKEgal0005', year: '2014' }),
      row({ video: 'FAKEgal0006', year: '2101' }),
      row({ video: 'FAKEgal0007', year: '2026.0' }),
    ]);
    expect(errorsOf(v)).toEqual({
      'videos.1.video': M.videoTwice,
      'videos.2.video': M.video,
      'videos.2.title': M.galleryTitle,
      'videos.2.label': M.label,
      'videos.3.title': M.galleryTitle,
      'videos.3.tournament': M.tournament,
      'videos.3.year': M.year,
      'videos.4.year': M.year,
      'videos.5.year': M.year,
      'videos.6.year': M.year,
    });
  });
  it('keeps titles as YouTube shows them: only the ends are trimmed, any control character or separator is refused', () => {
    expect(validateGallery([row({ title: 'Fake  Cup  |  QF – பூப்பந்து' })]).ok).toBe(true);
    for (const c of ['\t', '\u0000', '\u007f', NEL, LINE_SEP, PARA_SEP]) expect(validateGallery([row({ title: `Fake${c}title` })]).ok, JSON.stringify(c)).toBe(false);
    const hundred = `${'t'.repeat(97)}\u{1F3F8}\u{1F3F8}\u{1F3F8}`;
    expect(validateGallery([row({ title: hundred })]).ok).toBe(true);
    expect(validateGallery([row({ title: `${hundred}t` })]).ok).toBe(false);
  });
  it('allows at most 120 videos', () => {
    const many = Array.from({ length: L.galleryVideos + 1 }, (_, i) => row({ video: `FAKEgal${String(i).padStart(4, '0')}` }));
    expect(errorsOf(validateGallery(many)).form).toBe(M.galleryTooMany);
    expect(validateGallery(many.slice(0, L.galleryVideos)).ok).toBe(true);
  });
  it('a stored video goes back into the form and saves as the same video', () => {
    const v = validateGallery([row()]);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(validateGallery(v.value.map(galleryEditRowOf))).toEqual(v);
  });
});

describe('the Home page photo', () => {
  const ID = '0123456789abcdef0123456789abcdef';
  it('a stored picture name and a description', () => {
    expect(validateHeroImage({ posterId: ID, alt: '  Fake players shaking hands ' })).toEqual({ ok: true, value: { path: `${ID}.jpg`, alt: 'Fake players shaking hands' } });
    expect(errorsOf(validateHeroImage({ posterId: '../x', alt: '' }))).toEqual({ 'photo.posterId': M.photo, 'photo.alt': M.photoAlt });
    expect(errorsOf(validateHeroImage({ posterId: ID, alt: 'a'.repeat(L.heroImageAlt + 1) }))).toEqual({ 'photo.alt': M.photoAlt });
  });
  it('the stored value: null or exactly a picture name and a description', () => {
    expect(mediaProblems(null)).toEqual([]);
    expect(mediaProblems({ heroImage: { path: `${ID}.jpg`, alt: 'Fake alt' } })).toEqual([]);
    for (const bad of [{ heroImage: { path: '../x.jpg', alt: 'Fake' } }, { heroImage: { path: `${ID}.jpg`, alt: ' Fake ' } }, { heroImage: { path: `${ID}.jpg`, alt: 'Fake', url: 'https://evil.test' } }, { heroImage: null }, { other: 1 }, 'x']) {
      expect(mediaProblems(bad).length, JSON.stringify(bad)).toBeGreaterThan(0);
    }
  });
});

describe('stored values (what the build checks)', () => {
  it('refuses what the admin could never save', () => {
    expect(servicesProblems('x').length).toBe(1);
    expect(servicesProblems(defaultSiteContent.services.slice(1)).length).toBe(1);
    expect(servicesProblems([{ ...defaultSiteContent.services[0], title: ' padded' }, ...defaultSiteContent.services.slice(1)]).length).toBe(1);
    expect(servicesProblems([{ ...defaultSiteContent.services[0], extra: 1 }, ...defaultSiteContent.services.slice(1)]).length).toBe(1);
    expect(pricingProblems({ ...PRICING, dayChargeMinPaise: '100000' }).length).toBe(1);
    expect(pricingProblems({ ...PRICING, dayChargeMinPaise: 200000 }).length).toBe(1);
    expect(pricingProblems({ ...PRICING, travelPaise: 500 }).length).toBe(1);
    expect(contactProblems({ ...CONTACT, youtubeUrl: 'https://www.youtube.com/@FakeChannel?si=x' }).length).toBe(1);
    expect(contactProblems({ ...CONTACT, whatsappCommunityUrl: 'https://wa.me/910000000000' }).length).toBe(1);
    const video = { videoId: 'FAKEgal0001', title: 'Fake', label: 'final', tournament: null, year: null, isShort: false, featured: false };
    expect(galleryProblems([video])).toEqual([]);
    expect(galleryProblems([video, video]).length).toBe(1);
    expect(galleryProblems([{ ...video, label: 'semi' }]).length).toBe(1);
    expect(galleryProblems([{ ...video, year: '2026' }]).length).toBe(1);
    expect(galleryProblems([{ ...video, isShort: 'no' }]).length).toBe(1);
  });
  it('compares content without caring about key order, but list order counts', () => {
    expect(sameContent({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 })).toBe(true);
    expect(sameContent({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameContent(null, null)).toBe(true);
    expect(sameContent(null, {})).toBe(false);
  });
});
