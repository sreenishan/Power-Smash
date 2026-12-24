// Server render of the registration form's screens (src/components/registration): labels, linked errors, the partner boxes per doubles
// event, the fee summary, the payment details and the confirmation with one code. No DOM is installed, so clicks, the focus and the
// sending are covered by tests/e2e/registration.spec.ts. Fictional data only.
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import RegistrationForm from '../../src/components/registration/RegistrationForm';
import { CheckStep, ContactStep, EventsStep, PlayersStep, RegistrationClosed, RegistrationDone } from '../../src/components/registration/RegistrationSteps';
import { REGISTRATION_CONSENT } from '../../src/lib/registration/consent';
import { emptyRegistrationValues, registrationShareLink, type FormEvent, type RegistrationFormValues } from '../../src/lib/registration/form-logic';

const MS: FormEvent = { id: 'ev-ms', title: "Men's singles", playersNeeded: 1, feePaise: 50_000 };
const XD: FormEvent = { id: 'ev-xd', title: 'Mixed doubles', playersNeeded: 2, feePaise: null };
const MD: FormEvent = { id: 'ev-md', title: "Men's doubles", playersNeeded: 2, feePaise: 80_000 };
const PAYMENT = { instructions: 'Sample instructions for paying.', upiId: 'sample-payee@okdemo', payeeName: 'Sample Payee' };
const PHONE = ['90000', '00001'].join(' ');

const html = (el: ReactElement) => renderToStaticMarkup(el);
const text = (h: string) => h.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const v = (over: Partial<RegistrationFormValues> = {}): RegistrationFormValues => ({ ...emptyRegistrationValues(), ...over });
const props = (values: RegistrationFormValues, errors: Record<string, string> = {}, events = [MS, MD, XD]) => ({ uid: 'u', events, values, errors, set: () => undefined });
/** Every visible input has a label, and every aria-describedby points at an element of the screen. */
function accessible(h: string) {
  for (const [tag] of h.matchAll(/<input[^>]*>/g)) {
    const id = /\bid="([^"]+)"/.exec(tag)?.[1];
    if (id) expect(h, tag).toContain(`for="${id}"`);
    for (const ref of (/aria-describedby="([^"]+)"/.exec(tag)?.[1] ?? '').split(' ').filter(Boolean)) expect(h, tag).toContain(`id="${ref}"`);
  }
}
const filled = v({
  events: ['ev-ms', 'ev-xd'],
  player1Name: 'Fake Reg Alpha',
  club: 'Fake Smashers',
  partners: { 'ev-xd': { name: 'Fake Reg Bravo', club: '', district: 'Erode' } },
  phone: PHONE,
});

describe('the form before it is switched on', () => {
  const form = (preselected: string | null) =>
    html(
      createElement(RegistrationForm, {
        tournamentName: 'Sample City Open 2026', events: [MS, XD], preselected, payment: PAYMENT, lastDay: null, pageUrl: 'https://fake-site.example/register/sample/',
        notice: REGISTRATION_CONSENT, privacyHref: '/privacy/', turnstileMode: 'off', turnstileSiteKey: null,
      }),
    );
  it('starts at step 1 with everything disabled; the one-event page has its event ticked', () => {
    const h = form(null);
    expect(h).toContain('Step 1 of 4');
    expect(h).toMatch(/<fieldset role="none" disabled=""/);
    expect(h).toContain('Next: Players');
    expect(h).toContain('method="post"'); // never a GET form: what is typed can never land in the address
    expect(h.match(/checked=""/g)).toBeNull();
    const one = form('ev-xd');
    expect(one.match(/checked=""/g)).toHaveLength(1);
    expect(one).toMatch(/data-event="ev-xd" checked=""/);
  });
});

describe('the steps', () => {
  it('1: every event with its kind and fee; an unset fee is not "free"; the error is linked', () => {
    const h = html(createElement(EventsStep, props(v(), { events: 'Please choose at least one event.' })));
    const t = text(h);
    expect(t).toContain("Men's singles Singles: one player. Entry fee: ₹500");
    expect(t).toContain('Mixed doubles Doubles: you and a partner. Entry fee: The organizer will tell you');
    expect(t).not.toMatch(/free/i);
    expect(h).toContain('<fieldset class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" aria-describedby="u-events-err">');
    expect(h).toContain('id="u-events-err"');
    expect(h.match(/class="ps-tick"/g)).toHaveLength(3); // the framed 44 px rows
  });

  it('2: one player, a partner per ticked doubles event, optional clubs and districts', () => {
    const h = html(createElement(PlayersStep, props(v({ events: ['ev-ms', 'ev-xd'] }), { 'partnerName:ev-xd': 'Partner please.' })));
    accessible(h);
    expect(h.match(/data-partner-for=/g)).toHaveLength(1);
    expect(h).toContain('data-field="partnerName:ev-xd"');
    expect(h).toMatch(/data-field="partnerName:ev-xd"[^>]*aria-invalid="true"/);
    expect(text(h)).toMatch(/Club or academy \(optional\)[\s\S]*District \(optional\)/);
    expect(text(h)).not.toMatch(/date of birth|\bage\b/i);
    expect(html(createElement(PlayersStep, props(v({ events: ['ev-ms'] }))))).not.toContain('data-partner-for');
  });

  it('3: the contact', () => {
    const h = html(createElement(ContactStep, props(v(), { phone: 'Please fill this in.' })));
    accessible(h);
    expect(h).toMatch(/type="tel"[^>]*autoComplete="tel"/i);
    expect(text(h)).toContain('never shown on the website');
  });

  it('4: reads everything back with the fees and the total; the payment part only with a fee', () => {
    const h = html(createElement(CheckStep, { ...props(filled), payment: PAYMENT }));
    accessible(h);
    const t = text(h);
    expect(t).toContain('Player Fake Reg Alpha (Fake Smashers)');
    expect(t).toContain('Partner, Mixed doubles Fake Reg Bravo (Erode)');
    expect(t).toContain('Entry fees for 2 events');
    expect(t).toContain('Total ₹500, and the organizer will tell you the rest');
    expect(t).toContain('sample-payee@okdemo');
    expect(h).toContain('data-field="paymentReference"');
    const noFee = html(createElement(CheckStep, { ...props({ ...filled, events: ['ev-xd'] }), payment: PAYMENT }));
    expect(noFee).not.toContain('paymentReference');
    expect(noFee).not.toContain('sample-payee');
    expect(text(noFee)).toContain('Total The organizer will tell you');
  });
});

describe('after sending', () => {
  const done = (over: Partial<Parameters<typeof RegistrationDone>[0]> = {}) =>
    html(
      createElement(RegistrationDone, {
        code: 'PSG-2026-ABCDEF', events: [MS, MD], payment: PAYMENT, referenceSent: false, waLink: 'https://wa.me/910000000000?text=x',
        shareLink: registrationShareLink('Sample City Open 2026', [MS, MD], 'https://fake-site.example/register/sample/'), ...over,
      }),
    );
  it('one code for all events, the fees, how to pay, and both WhatsApp buttons', () => {
    const h = done();
    const t = text(h);
    expect(h.match(/PSG-2026-ABCDEF/g)).toHaveLength(1);
    expect(t).toContain('This one code covers all 2 events.');
    expect(t).toContain('Total ₹1,300');
    expect(t).toContain('How to pay the entry fee');
    expect(t).toContain('Send us the reference on WhatsApp');
    expect(t).toContain('Share on WhatsApp');
    const share = /href="(https:\/\/wa\.me\/\?text=[^"]*)"/.exec(h)?.[1] ?? '';
    expect(share).not.toBe('');
    expect(decodeURIComponent(share)).not.toMatch(/PSG|Fake/);
  });
  it('without a number, a fee or a second event those parts are left out', () => {
    const t = text(done({ events: [XD], waLink: null }));
    expect(t).not.toMatch(/Send us the reference|covers all|How to pay|including the payment/);
    expect(text(done({ referenceSent: true }))).not.toContain('How to pay');
  });
  it('after the last day the form is replaced by one plain sentence', () => {
    expect(text(html(createElement(RegistrationClosed, { tournamentName: 'Sample City Open 2026' })))).toBe('Registration has closed The last day to register for Sample City Open 2026 has passed.');
  });
});
