import { describe, expect, it, vi } from 'vitest';
import { answeredFaq, faqItems } from '../../src/content/faq';
import { partners, showablePartners, type Partner } from '../../src/content/partners';
import { showableTestimonials, testimonials, type Testimonial } from '../../src/content/testimonials';
import {
  assertValidTournaments,
  publicContact,
  splitTournaments,
  tournamentProblems,
  tournaments,
  type TournamentRecord,
} from '../../src/content/tournaments';
import { OWNER_CONTACT, site } from '../../src/content/site';
import { isReleaseBuild, PREVIEW_CONTACT } from '../../src/config/env';
import { daysBetween, formatMonthYear, isIsoDate } from '../../src/lib/dates';

const base: TournamentRecord = {
  slug: 'sample-open-2026-sample-city',
  name: 'Sample Open',
  startDate: '2026-12-05',
  endDate: '2026-12-06',
  venue: 'Sample Hall',
  city: 'Sample City',
  district: null,
  level: null,
  categories: [],
  organizerName: 'Sample Association',
  description: null,
  status: 'scheduled',
  coveredByPowerSmash: false,
  showContact: false,
  contact: { name: 'Sample Person', registrationUrl: 'https://example.test/register' },
};

describe('owner-supplied content starts empty (never fabricated)', () => {
  it('has no partners, no testimonials and no tournaments yet', () => {
    expect(partners).toEqual([]);
    expect(testimonials).toEqual([]);
    expect(tournaments).toEqual([]);
    expect(() => assertValidTournaments()).not.toThrow();
  });

  it('carries the contact details the owner has supplied (OT-19, updated 2026-12-05 for domain email)', () => {
    // These three are public by design (spec 13.2 publishes them). A different value here means someone changed them without
    // the owner: update this test only together with a new owner input.
    expect(site.legalName).toBe('Power Smash');
    expect(OWNER_CONTACT.phone).toBe('+91 73733 51087');
    expect(OWNER_CONTACT.publicEmail).toBe('contact@powersmash.in');
  });

  it('shows made-up contact details in every build except the strict release build (owner decision 2026-10-31)', async () => {
    // this test run is not a release build (PS_STRICT is not "1"): the page values are the made-up ones, which reach nobody
    expect(isReleaseBuild()).toBe(false);
    expect(site.phone).toBe(PREVIEW_CONTACT.phone);
    expect(site.publicEmail).toBe(PREVIEW_CONTACT.publicEmail);
    expect(PREVIEW_CONTACT).toEqual({ phone: '+91 00000 00000', publicEmail: null, whatsappNumber: '910000000000' });
    // the release build gets the owner's real values
    const before = process.env.PS_STRICT;
    process.env.PS_STRICT = '1';
    try {
      vi.resetModules();
      const release = await import('../../src/content/site');
      expect(release.site.phone).toBe(OWNER_CONTACT.phone);
      expect(release.site.publicEmail).toBe(OWNER_CONTACT.publicEmail);
    } finally {
      if (before === undefined) delete process.env.PS_STRICT;
      else process.env.PS_STRICT = before;
      vi.resetModules();
    }
  });

  it('keeps every owner-supplied site value the owner has NOT given yet null or empty (never fabricated)', () => {
    // Owner supplied on 2026-12-05: tagline, postalAddress, grievanceOfficerName, grievanceEmail
    expect(site.tagline).toBe('Every player. Every match. Every smash.');
    expect(site.postalAddress).toBe('Doddampalayam, Sathyamangalam Taluk, Erode District, Tamil Nadu 638 401');
    expect(site.grievanceOfficerName).toBe('Owner, Power Smash');
    expect(site.grievanceEmail).toBe('sreenivasan@powersmash.in');
    // Owner supplied on 2026-12-14: the WhatsApp Channel invite link.
    expect(site.whatsappChannelUrl).toMatch(/^https:\/\/chat\.whatsapp\.com\//);
    expect(site.gstNote).toBe('All prices include GST.');
    expect(site.paymentNote).toBeNull();
    expect(site.about.story).toBeNull();
    expect(site.about.mission).toBeNull();
    expect(site.about.team).toEqual([]);
    expect(site.about.districts).toEqual([]);
  });

  it('shows the channel figures as rounded, owner-stated and dated', () => {
    expect(site.channel).toEqual({ subscribers: '88K', videos: '1.9K', asOf: 'October 2026', asOfDate: '2026-10-20' });
  });

  it('carries the as-of date as an ISO date next to its wording, so the release check can read it (review C-17)', () => {
    expect(isIsoDate(site.channel.asOfDate)).toBe(true);
    // the wording and the ISO date are the same month
    expect(formatMonthYear(site.channel.asOfDate)).toBe(site.channel.asOf);
    // a pure age rule the release check can reuse (D-016 item 5: nothing stored for more than 30 days without a re-statement)
    expect(daysBetween(site.channel.asOfDate, '2026-10-21')).toBe(1);
    expect(daysBetween(site.channel.asOfDate, '2026-11-19')).toBe(30);
  });

  it('carries the owner-supplied audience figures (OT-12)', () => {
    expect(site.audience.asOf).not.toBeNull();
    expect(site.audience.asOfDate).not.toBeNull();
    expect(site.audience.monthlyViews).not.toBeNull();
    expect(site.audience.topLocations).toEqual([]);
    expect(site.audience.ageGroups).toEqual([]);
    expect(site.audience.genderSplit).toEqual([]);
  });

  it('carries no email address other than the business address (never the owner\'s personal Gmail)', () => {
    // the page values (made up outside the release build) and the owner's record hold only business addresses
    const text = JSON.stringify({ site, OWNER_CONTACT });
    const emails = [...new Set(text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [])];
    expect(emails.sort()).toEqual(['contact@powersmash.in', 'sreenivasan@powersmash.in']);
  });
});

describe('FAQ hiding', () => {
  it('has the four spec topics and hides every item while no answer is supplied', () => {
    expect(faqItems.map((i) => i.id)).toEqual(['travel', 'live-stream-needs', 'delivery-times', 'cancellations']);
    expect(answeredFaq()).toEqual([]);
  });

  it('shows only items with a non-blank answer', () => {
    const list = [
      { id: 'a', question: 'A?', answer: 'Yes.' },
      { id: 'b', question: 'B?', answer: null },
      { id: 'c', question: 'C?', answer: '   ' },
    ];
    expect(answeredFaq(list).map((i) => i.id)).toEqual(['a']);
  });
});

describe('partners and testimonials need recorded permission', () => {
  it('hides a partner without permission or without a logo', () => {
    const list: Partner[] = [
      { name: 'A', logoPath: '/p/a.svg', logoAlt: 'A', url: null, permissionRecorded: true },
      { name: 'B', logoPath: '/p/b.svg', logoAlt: 'B', url: null, permissionRecorded: false },
      { name: 'C', logoPath: '', logoAlt: 'C', url: null, permissionRecorded: true },
    ];
    expect(showablePartners(list).map((p) => p.name)).toEqual(['A']);
    expect(showablePartners([])).toEqual([]);
  });

  it('hides a testimonial without permission or text', () => {
    const list: Testimonial[] = [
      { quote: 'Great.', attribution: 'Someone', permissionRecorded: true },
      { quote: 'Fine.', attribution: 'Other', permissionRecorded: false },
      { quote: '', attribution: 'Blank', permissionRecorded: true },
    ];
    expect(showableTestimonials(list).map((t) => t.attribution)).toEqual(['Someone']);
  });
});

describe('tournaments', () => {
  it('splits upcoming (soonest first) and past (latest first) by the IST date', () => {
    const a = { ...base, slug: 'a', name: 'A', startDate: '2026-12-05', endDate: '2026-12-06' };
    const b = { ...base, slug: 'b', name: 'B', startDate: '2026-11-01', endDate: null };
    const c = { ...base, slug: 'c', name: 'C', startDate: '2026-09-01', endDate: '2026-09-02' };
    const d = { ...base, slug: 'd', name: 'D', startDate: '2026-10-01', endDate: null };
    const { upcoming, past } = splitTournaments([a, b, c, d], '2026-10-21');
    expect(upcoming.map((t) => t.slug)).toEqual(['b', 'a']);
    expect(past.map((t) => t.slug)).toEqual(['d', 'c']);
  });

  it('keeps a multi-day tournament upcoming through its last day', () => {
    const t = { ...base, startDate: '2026-12-05', endDate: '2026-12-07' };
    expect(splitTournaments([t], '2026-12-07').upcoming).toHaveLength(1);
    expect(splitTournaments([t], '2026-12-08').past).toHaveLength(1);
  });

  it('shows organizer contact ONLY when showContact is true', () => {
    expect(publicContact({ ...base, showContact: false })).toBeNull();
    expect(publicContact({ ...base, showContact: true })).toEqual({
      name: 'Sample Person',
      registrationUrl: 'https://example.test/register',
    });
    expect(publicContact({ ...base, showContact: true, contact: null })).toBeNull();
    expect(publicContact({ ...base, showContact: true, contact: { name: ' ', registrationUrl: null } })).toBeNull();
  });

  it('has no phone or email field in the record at all (D-029: organizer contacts never sit in static HTML)', () => {
    const keys = Object.keys(base).concat(Object.keys(base.contact ?? {}));
    for (const key of keys) expect(key).not.toMatch(/phone|email|whatsapp|mobile/i);
  });

  it('reports problems in an owner-edited list', () => {
    expect(tournamentProblems([base])).toEqual([]);
    expect(tournamentProblems([{ ...base, slug: 'Bad Slug' }]).join(' ')).toMatch(/slug/);
    expect(tournamentProblems([{ ...base, slug: 'submit' }]).join(' ')).toMatch(/reserved/);
    expect(tournamentProblems([base, base]).join(' ')).toMatch(/duplicate/);
    expect(tournamentProblems([{ ...base, startDate: '2026-02-30' }]).join(' ')).toMatch(/startDate/);
    expect(tournamentProblems([{ ...base, endDate: '2026-12-01' }]).join(' ')).toMatch(/before/);
    expect(
      tournamentProblems([{ ...base, contact: { name: null, registrationUrl: 'http://example.test/x' } }]).join(' '),
    ).toMatch(/https/);
    expect(() => assertValidTournaments([{ ...base, name: '' }])).toThrow(/name is empty/);
  });
});
