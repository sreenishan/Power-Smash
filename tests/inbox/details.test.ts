// The enquiry's own answers on the owner's inbox card and in the CSV export (src/lib/inbox/details.ts). Fictional data only.
import { describe, expect, it } from 'vitest';
import { COVERAGE_NEEDS, COVERAGE_NEED_LABELS } from '../../src/lib/contracts/lead-constants';
import { DETAIL_MAX_CHARS, detailsText, labelFromKey, leadDetails } from '../../src/lib/inbox/details';
import { EXPORT_HEADER, exportLeadsCsv } from '../../src/lib/inbox/export';
import { INBOX_COLUMNS, toInboxLead } from '../../src/lib/inbox/lead';
import { MemoryAdminStore, SEED } from '../../src/lib/admin/memory-store';
import { createSupabaseAdminStore } from '../../src/lib/admin/supabase-store';
import { COVERAGE_PAYLOAD, lead } from './helpers';

const OWNER = { role: 'owner', aal: 'aal2' };
const pairs = (l: Parameters<typeof leadDetails>[0]) => leadDetails(l).map((d) => [d.label, d.value]);

describe('a coverage enquiry reads in plain English, event first, the visitor\'s words last', () => {
  it('maps the known keys to the owner\'s words, with the dates as one line and the coverage needs by name', () => {
    expect(pairs(lead({ payload: COVERAGE_PAYLOAD }))).toEqual([
      ['Tournament', 'Fictional District Open 2027'],
      ['Location', 'Fictional Indoor Stadium, Sampletown'],
      ['Dates', '10–11 February 2027'],
      ['Coverage days', '2'],
      ['Coverage needed', 'Full tournament, Reels and Shorts, Other'],
      ['Written permission to film', 'Not sure'],
      ['Additional details', 'We also need a short interview with the winners.'],
    ]);
  });

  it('every coverage need has its form label in the inbox', () => {
    const text = leadDetails(lead({ payload: { serviceKeys: [...COVERAGE_NEEDS] } }))[0]!;
    expect(text.label).toBe('Coverage needed');
    expect(text.value).toBe(COVERAGE_NEEDS.map((k) => COVERAGE_NEED_LABELS[k]).join(', '));
  });

  it('one day, or only the last day, or a date that is not a date, still reads sensibly', () => {
    expect(pairs(lead({ payload: { startDate: '2027-02-10' } }))).toEqual([['Dates', '10 February 2027']]);
    expect(pairs(lead({ payload: { startDate: '2027-02-10', endDate: '2027-02-10' } }))).toEqual([['Dates', '10 February 2027']]);
    expect(pairs(lead({ payload: { endDate: '2027-02-11' } }))).toEqual([['Dates', 'Last day 11 February 2027']]);
    expect(pairs(lead({ payload: { startDate: 'soon' } }))).toEqual([['Dates', 'soon']]);
  });

  it('the filming answer shows the words the form showed', () => {
    for (const [value, words] of [['yes', 'Yes'], ['no', 'Not yet'], ['unsure', 'Not sure']] as const) {
      expect(pairs(lead({ payload: { filmingPermission: value } }))).toEqual([['Written permission to film', words]]);
    }
  });
});

describe('older enquiries and other kinds: nothing stored is hidden', () => {
  it('fields the old coverage form asked are shown with a label made from the name, plus the budget and contact columns', () => {
    const old = pairs(
      lead({
        payload: { eventName: 'Fictional Cup', district: 'Sampledistrict', packageKey: 'essential', liveStream: true, addOns: ['extra-court'], expectedEntries: 120, categories: ['U13 boys singles', 'Open doubles'], organizerName: 'Fictional Association' },
        budgetRange: 'Rs 25,000',
        contactPreference: 'whatsapp',
      }),
    );
    expect(old.slice(0, 2)).toEqual([['Tournament', 'Fictional Cup'], ['District', 'Sampledistrict']]);
    expect(old).toContainEqual(['Budget', 'Rs 25,000']);
    expect(old).toContainEqual(['Contact preference', 'WhatsApp']);
    expect(old).toContainEqual(['Package', 'essential']);
    expect(old).toContainEqual(['Live stream', 'Yes']);
    expect(old).toContainEqual(['Add-ons', 'extra-court']);
    expect(old).toContainEqual(['Expected entries', '120']);
    expect(old).toContainEqual(['Categories', 'U13 boys singles, Open doubles']);
    expect(old).toContainEqual(['Organizer', 'Fictional Association']);
  });

  it('a general message, a video submission and a tournament listing show their own answers', () => {
    expect(pairs(lead({ type: 'general', payload: { message: 'Do you film school events?', topic: 'essential' } }))).toEqual([
      ['Topic', 'essential'],
      ['Message', 'Do you film school events?'],
    ]);
    const video = pairs(lead({ type: 'video_submission', payload: { role: 'parent_guardian', videoUrl: 'https://video.example.test/watch/x', matchDate: '2026-10-10', adultConfirmation: { id: 'adult-confirmation', version: 'v1', given: true } } }));
    expect(video).toContainEqual(['Match date', '10 October 2026']);
    expect(video).toContainEqual(['Role', 'parent guardian']);
    expect(video).toContainEqual(['Video link', 'https://video.example.test/watch/x']);
    expect(video).toContainEqual(['Confirmed 18 or over', 'Yes']);
    const listing = pairs(lead({ type: 'tournament_submission', payload: { tournamentName: 'Fictional Junior Open', categoryFees: [{ category: 'U13 boys singles', fee: '300', per: 'player' }], posterUpload: `${'a'.repeat(32)}.k1.${'b'.repeat(32)}`, coverageInterest: true } }));
    expect(listing).toContainEqual(['Entry fees', 'U13 boys singles: 300 per player']);
    expect(listing).toContainEqual(['Poster', 'Uploaded']);
    expect(listing).toContainEqual(['Also wants coverage', 'Yes']);
    expect(pairs(lead({ payload: { from: 'tournament_submission', eventName: 'Fictional Junior Open' } }))).toContainEqual(['Came from', 'A tournament listing (the coverage box was ticked)']);
  });

  it('labels from key names read as words', () => {
    expect(labelFromKey('expectedEntries')).toBe('Expected entries');
    expect(labelFromKey('lost_reason')).toBe('Lost reason');
    expect(labelFromKey('')).toBe('Other');
  });
});

describe('robust against what a database row can hold', () => {
  it('no payload, an empty one or a malformed one gives no details (and never throws)', () => {
    for (const payload of [{}, null, undefined, [], 'text', 42]) {
      expect(leadDetails(lead({ payload: payload as never }))).toEqual([]);
    }
  });

  it('blank answers are left out; prototype-like keys and values are plain text', () => {
    expect(pairs(lead({ payload: { eventName: '   ', notes: '', venue: null, serviceKeys: [] } }))).toEqual([]);
    expect(pairs(lead({ payload: { serviceKeys: ['constructor', 'finals'] } }))).toEqual([['Coverage needed', 'constructor, Finals']]);
    const odd = JSON.parse('{"constructor":"x","__proto__":"y"}') as Record<string, unknown>;
    expect(pairs(lead({ payload: odd }))).toContainEqual(['Constructor', 'x']);
  });

  it('a very long value is cut, never the whole card', () => {
    const [notes] = leadDetails(lead({ payload: { notes: 'n'.repeat(DETAIL_MAX_CHARS + 500) } }));
    expect(Array.from(notes!.value)).toHaveLength(DETAIL_MAX_CHARS + 1);
    expect(notes!.value.endsWith('…')).toBe(true);
  });

  it('the visitor\'s own words are kept exactly (a code-like note is not reworded)', () => {
    expect(pairs(lead({ payload: { notes: 'need_two_cameras' } }))).toEqual([['Additional details', 'need_two_cameras']]);
  });
});

describe('database row: the inbox reads the payload (owner-only) with an explicit column list', () => {
  const row = { id: '30000000-0000-4000-8000-000000000998', ref_code: 'PS-2026-7K3QDM', type: 'coverage', status: 'new', name: 'Fictional Person', phone: '910000000000', whatsapp_ok: false, created_at: '2026-10-20T06:30:00Z' };

  it('INBOX_COLUMNS selects the payload, budget and contact preference, and never *', () => {
    const cols = INBOX_COLUMNS.split(',');
    expect(cols).toEqual(expect.arrayContaining(['payload', 'budget_range', 'contact_preference']));
    expect(cols).not.toContain('*');
    expect(new Set(cols).size).toBe(cols.length);
  });

  it('maps the payload and the two columns; anything but a JSON object reads as no payload', () => {
    expect(toInboxLead({ ...row, payload: COVERAGE_PAYLOAD, budget_range: 'Rs 25,000', contact_preference: 'call' })).toMatchObject({ payload: COVERAGE_PAYLOAD, budgetRange: 'Rs 25,000', contactPreference: 'call' });
    for (const payload of [undefined, null, [], 'x', 5]) {
      expect(toInboxLead({ ...row, payload })).toMatchObject({ payload: {}, budgetRange: null, contactPreference: null });
    }
  });

  it('the Supabase store asks for the payload and hands it to the inbox', async () => {
    const urls: string[] = [];
    const f = (async (url: string) => {
      urls.push(decodeURIComponent(url));
      return new Response(JSON.stringify([{ ...row, payload: COVERAGE_PAYLOAD }]), { status: 200 });
    }) as unknown as typeof fetch;
    const store = createSupabaseAdminStore({ url: 'https://fakeref.supabase.co', secretKey: ['sb', 'secret', 'FAKE'].join('_'), fetch: f, now: () => new Date('2026-10-22T10:00:00Z') });
    const r = await store.listLeads({ limit: 50 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(urls.find((u) => u.includes('/rest/v1/leads?'))).toContain(`select=${INBOX_COLUMNS}`);
    expect(pairs(r.data[0]!)).toContainEqual(['Coverage needed', 'Full tournament, Reels and Shorts, Other']);
  });

  it('the fictional preview seed shows details on its coverage enquiry', async () => {
    const r = await new MemoryAdminStore().listLeads({ limit: 10 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const coverage = r.data.find((l) => l.id === SEED.l1)!;
    const shown = pairs(coverage);
    expect(shown).toContainEqual(['Coverage needed', 'Finals, Highlights, Other']);
    expect(shown.map(([label]) => label)).toEqual(expect.arrayContaining(['Tournament', 'Location', 'Dates', 'Coverage days', 'Written permission to film', 'Additional details']));
    // every seed lead carries a payload object, and the organizer listing's details match its submission preview data
    for (const l of r.data) expect(typeof l.payload).toBe('object');
    expect(r.data.find((l) => l.id === SEED.l4)!.payload).toMatchObject({ tournamentName: 'Demo Shuttle Open 2026', venue: 'Demo Indoor Hall' });
  });
});

describe('CSV export: one Details cell per enquiry', () => {
  it('the header ends with Details and the cell holds one "Label: value" per line', () => {
    expect(EXPORT_HEADER.at(-1)).toBe('Details');
    const l = lead({ refCode: 'PS-2026-7K3QDM', payload: COVERAGE_PAYLOAD });
    const r = exportLeadsCsv(OWNER, [l], '2026-10-22');
    if (!r.ok) throw new Error('expected ok');
    expect(r.csv).toContain(`"${detailsText(l)}"`);
    expect(detailsText(l).split('\n')).toEqual([
      'Tournament: Fictional District Open 2027',
      'Location: Fictional Indoor Stadium, Sampletown',
      'Dates: 10–11 February 2027',
      'Coverage days: 2',
      'Coverage needed: Full tournament, Reels and Shorts, Other',
      'Written permission to film: Not sure',
      'Additional details: We also need a short interview with the winners.',
    ]);
  });

  it('a lead with no answers has an empty Details cell; a formula typed by a visitor never starts a cell', () => {
    expect(detailsText(lead())).toBe('');
    const r = exportLeadsCsv(OWNER, [lead({ payload: { notes: '=HYPERLINK("http://x.example","click")' } })], '2026-10-22');
    if (!r.ok) throw new Error('expected ok');
    const cells = r.csv.replace(/^﻿/, '').split('\r\n')[1] ?? '';
    expect(cells).not.toMatch(/(^|,)"?[=+@-]/);
    expect(cells).toContain('Additional details: =HYPERLINK');
  });
});
