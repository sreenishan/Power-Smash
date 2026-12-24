// Server render of a registration in the admin (src/admin/screens/registrations): a registration for several events is ONE card with the
// contact, the clubs and districts, one payment check and "Add to entries" per event. Fictional data only.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RegistrationCard } from '../../src/admin/screens/registrations/Registrations';
import { AdminContext, type AdminCtx } from '../../src/admin/ui';
import { MemoryAdminStore } from '../../src/lib/admin/memory-store';
import type { RegistrationDto } from '../../src/lib/admin/registration/types';

const PHONE = ['91', '9000000001'].join('');
const dto = (n: number, over: Partial<RegistrationDto>): RegistrationDto => ({
  id: `a0000000-0000-4000-8000-00000000010${n}`, ref: `PSR-2026-G0000${n}`, eventId: `e${n}`, player1Name: 'Fake Reg Delta', player2Name: null, phone: PHONE, email: null, whatsappOk: true,
  paymentReference: null, feePaiseAtSubmit: null, status: 'submitted', verifiedAmountPaise: null, verifiedAt: null, entryId: null, convertedAt: null, rejectedReason: null, rejectedAt: null,
  revision: 1, createdAt: '2026-10-30T05:00:00.000Z', anonymisedAt: null, club: 'Fake Smashers', district: 'Erode', partnerClub: null, partnerDistrict: null, groupRef: 'PSG-2026-A1B2C3',
  names: [{ typed: 'Fake Reg Delta', candidates: [] }], needsVerification: false, event: { id: `e${n}`, category: 'MS', ageGroup: null, tournamentName: 'Sample City Open 2026' }, ...over,
});
const MS = dto(1, { feePaiseAtSubmit: 50_000, needsVerification: true });
const MD = dto(2, {
  player2Name: 'Fake Reg Echo', names: [{ typed: 'Fake Reg Delta', candidates: [] }, { typed: 'Fake Reg Echo', candidates: [] }], feePaiseAtSubmit: 80_000, needsVerification: true,
  partnerClub: 'Fake Shuttlers', event: { id: 'e2', category: 'MD', ageGroup: null, tournamentName: 'Sample City Open 2026' },
});
const XD = dto(3, { player2Name: 'Fake Reg Foxtrot', names: [{ typed: 'Fake Reg Delta', candidates: [] }, { typed: 'Fake Reg Foxtrot', candidates: [] }], event: { id: 'e3', category: 'XD', ageGroup: null, tournamentName: 'Sample City Open 2026' } });

const client = new MemoryAdminStore();
const ctx: AdminCtx = { client, actor: { userId: 'preview-owner', role: 'owner' }, mode: 'preview', notify: () => undefined, check: ((r: { ok: boolean }) => r.ok) as unknown as AdminCtx['check'], signOut: () => undefined, version: 0, bump: () => undefined };
const render = (members: RegistrationDto[]) => renderToStaticMarkup(createElement(AdminContext.Provider, { value: ctx }, createElement(RegistrationCard, { store: client, members })));
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const count = (h: string, s: string) => h.split(s).length - 1;

describe('the registration card', () => {
  it('a group: one code, one contact, one payment check for the total, and each event on its own', () => {
    const h = render([MS, MD, XD]);
    const t = text(h);
    expect(count(t, 'PSG-2026-A1B2C3')).toBe(1);
    expect(t).not.toContain('PSR-');
    expect(t).toContain('3 events');
    expect(t).toContain('Fake Reg Delta (Fake Smashers, Erode)');
    expect(t).toContain('Fake Reg Echo (Fake Shuttlers)');
    expect(count(t, PHONE)).toBe(1);
    expect(t).toMatch(/One payment for 2 events: ₹1,300 in all/);
    expect(count(t, 'Payment checked')).toBe(1);
    // the event without a fee can be added at once; the two with a fee wait for the payment check
    expect(count(h, '<legend class="font-semibold">Add to the entries</legend>')).toBe(1);
    expect(count(t, 'Check the payment first')).toBe(2);
    expect(count(t, 'Reject')).toBe(3);
  });

  it('after the payment check every event offers "Add to entries"', () => {
    const paid = [MS, MD].map((r) => ({ ...r, status: 'payment_verified' as const, verifiedAmountPaise: r.feePaiseAtSubmit, needsVerification: false }));
    const h = render([...paid, XD]);
    expect(count(h, '<legend class="font-semibold">Add to the entries</legend>')).toBe(3);
    expect(h).toContain('value="1300"'); // the amount recorded for the whole registration
  });

  it('a registration for one event, also one from before 0038, stays one simple card', () => {
    const t = text(render([{ ...MD, groupRef: null, club: null, district: null, partnerClub: null }]));
    expect(t).toContain('PSR-2026-G00002');
    expect(t).toMatch(/Player Fake Reg Delta Partner Fake Reg Echo/);
    expect(t).not.toMatch(/One payment for|null|undefined/);
    expect(count(t, 'Payment checked')).toBe(1);
  });
});
