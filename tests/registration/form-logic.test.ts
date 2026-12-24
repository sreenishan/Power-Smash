// The registration form's pure parts (src/lib/registration/form-logic.ts): the steps and their errors, the fee summary (an unset fee is
// never "free"), closing after the last day, the share text (no player name, no code, D-149) and how answers are read. Fictional data.
import { describe, expect, it } from 'vitest';
import {
  FEE_UNKNOWN_TEXT,
  LAST_STEP,
  REGISTRATION_STEPS,
  buildRegistrationBody,
  chosenEvents,
  emptyRegistrationValues,
  feeSummary,
  readRegistrationAnswer,
  registrationClosed,
  registrationShareLink,
  stepErrors,
  stepOfField,
  withServerFees,
  type FormEvent,
  type RegistrationFormValues,
} from '../../src/lib/registration/form-logic';
import { uuid } from './helpers';

const MS: FormEvent = { id: uuid(1), title: "Men's singles", playersNeeded: 1, feePaise: 50_000 };
const MD: FormEvent = { id: uuid(2), title: "Men's doubles", playersNeeded: 2, feePaise: 80_000 };
const XD: FormEvent = { id: uuid(3), title: 'Mixed doubles', playersNeeded: 2, feePaise: null };
const ALL = [MS, MD, XD];
const PHONE = ['90000', '00001'].join(' ');

const values = (over: Partial<RegistrationFormValues> = {}): RegistrationFormValues => ({ ...emptyRegistrationValues(), ...over });
const good = values({
  events: [MD.id, MS.id],
  player1Name: 'Fake Reg Alpha',
  partners: { [MD.id]: { name: 'Fake Reg Bravo', club: '', district: '' } },
  phone: PHONE,
  consent: true,
});
const build = (v: RegistrationFormValues) => buildRegistrationBody({ events: ALL, values: v, consent: { id: 'n', version: 'v' }, idempotencyKey: uuid(9), token: 't', honeypot: '', elapsedMs: 3000 });

describe('the steps', () => {
  it('four steps; every box belongs to one', () => {
    expect(REGISTRATION_STEPS).toHaveLength(4);
    expect(['events', 'player1Name', 'club', 'district', `partnerName:${MD.id}`, `partnerClub:${MD.id}`, 'phone', 'email', 'paymentReference', 'consent'].map(stepOfField)).toEqual([0, 1, 1, 1, 1, 1, 2, 2, LAST_STEP, LAST_STEP]);
  });

  it('each step reports only its own errors, in the order of its boxes', () => {
    const empty = values();
    expect(stepErrors(ALL, empty, 0)).toEqual({ events: 'events_required' });
    const two = values({ events: [MD.id, XD.id] });
    expect(stepErrors(ALL, two, 0)).toEqual({});
    expect(Object.keys(stepErrors(ALL, two, 1))).toEqual(['player1Name', `partnerName:${MD.id}`, `partnerName:${XD.id}`]);
    expect(stepErrors(ALL, two, 2)).toEqual({ phone: 'required' });
    expect(stepErrors(ALL, two, 3)).toEqual({ consent: 'consent_required' });
    for (const s of [0, 1, 2, 3]) expect(stepErrors(ALL, good, s)).toEqual({});
  });

  it('each doubles event has its own partner; the partner of an unticked event is kept but neither checked nor sent', () => {
    const v = { ...good, events: [MS.id, XD.id], partners: { [MD.id]: { name: '<bad>', club: '', district: '' }, [XD.id]: { name: 'Fake Reg Charlie', club: 'Fake Club', district: '' } } };
    expect(stepErrors(ALL, v, 1)).toEqual({});
    const b = build(v);
    expect(b.ok && b.body.events).toEqual([{ eventId: MS.id }, { eventId: XD.id, partnerName: 'Fake Reg Charlie', partnerClub: 'Fake Club' }]);
  });

  it('a payment reference is sent only while a chosen event has a fee', () => {
    const ref = 'UTR0000111122';
    const withFee = build({ ...good, paymentReference: ref });
    expect(withFee.ok && withFee.body.paymentReference).toBe(ref);
    const without = build({ ...good, events: [XD.id], partners: { [XD.id]: { name: 'Fake Reg Charlie', club: '', district: '' } }, paymentReference: ref });
    expect(without.ok && without.body.paymentReference).toBe(undefined);
  });

  it('the one-event page starts with its event ticked, the tournament page with none', () => {
    expect(emptyRegistrationValues(MS.id).events).toEqual([MS.id]);
    expect(emptyRegistrationValues().events).toEqual([]);
    expect(chosenEvents(ALL, { events: [XD.id, MS.id] }).map((e) => e.title)).toEqual(["Men's singles", 'Mixed doubles']);
  });
});

describe('the fee summary', () => {
  it('adds whole paise; an unset fee is said in words and never called free', () => {
    expect(feeSummary([MS, MD])).toMatchObject({ total: '₹1,300', hasFee: true });
    expect(feeSummary([MS, XD])).toMatchObject({ rows: [{ fee: '₹500' }, { fee: FEE_UNKNOWN_TEXT }], total: '₹500, and the organizer will tell you the rest', hasFee: true });
    expect(feeSummary([XD])).toMatchObject({ total: FEE_UNKNOWN_TEXT, hasFee: false });
    expect(JSON.stringify([feeSummary([XD]), feeSummary([MS, XD])])).not.toMatch(/free|₹0|no fee/i);
  });

  it('the confirmation uses the fees the database stored, else the page', () => {
    expect(withServerFees([MS, XD], [{ eventId: MS.id.toUpperCase(), feePaise: 60_000 }]).map((e) => e.feePaise)).toEqual([60_000, null]);
    expect(withServerFees([MS], [{ eventId: MS.id, feePaise: null }])[0]?.feePaise).toBeNull();
  });
});

describe('closing and sharing', () => {
  it('the last day still counts, by the calendar of India', () => {
    expect(registrationClosed('2027-01-05', new Date('2027-01-05T18:29:00Z'))).toBe(false); // 23:59 in India
    expect(registrationClosed('2027-01-05', new Date('2027-01-05T18:30:00Z'))).toBe(true); // midnight in India
    expect(registrationClosed(null, new Date('2099-01-01T00:00:00Z'))).toBe(false);
  });

  it('the share text holds the tournament, the events and the page address only', () => {
    const link = registrationShareLink('Sample City Open 2026', [MS, XD], 'https://fake-site.example/register/sample-city-open-2026/');
    expect(link).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(link?.split('text=')[1] ?? '')).toBe("Register for Sample City Open 2026 (Men's singles, Mixed doubles): https://fake-site.example/register/sample-city-open-2026/");
  });
});

describe('reading a refusal', () => {
  const titles = { [MS.id]: MS.title, [XD.id]: XD.title };
  const no = (over: Record<string, unknown>) => readRegistrationAnswer(409, { ok: false, message: 'x', correlationId: 'c-1', ...over }, titles);

  it('names the event that stopped it and says that nothing was sent; one event needs no name', () => {
    const r = no({ code: 'full', eventId: XD.id });
    expect(r.kind === 'problem' && r.message).toBe('Mixed doubles: Sorry, this event has no places left. Nothing was sent. Go back, untick this event and send the others.');
    const one = readRegistrationAnswer(409, { ok: false, code: 'full', eventId: XD.id, message: 'x', correlationId: 'c-1' }, { [XD.id]: XD.title });
    expect(one.kind === 'problem' && one.message).toBe('Sorry, this event has no places left.');
  });

  it('a passed deadline closes the whole registration: no advice to untick an event', () => {
    const r = no({ code: 'closed', eventId: XD.id, reason: 'deadline_passed' });
    expect(r.kind === 'problem' && r.message).toBe('The last day to register has passed.');
  });

  it('a field error keeps its key, so the form can go back to the step of the box', () => {
    const r = readRegistrationAnswer(422, { ok: false, code: 'validation', message: 'x', fieldErrors: { [`partnerName:${XD.id}`]: 'partner_required' }, correlationId: 'c-1' }, titles);
    expect(r.kind === 'fields' && Object.keys(r.fieldErrors).map(stepOfField)).toEqual([1]);
  });
});
