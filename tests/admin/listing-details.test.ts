// D-141: which organizer details may be shown on the public tournament page. Fictional data only.
import { describe, expect, it } from 'vitest';
import { checkListingDetails, checkRegistrationLink, hasPhoneNumber, heldText } from '../../src/lib/contracts/listing-details';

describe('organizer listing details (D-141)', () => {
  it('keeps plain details and joins the form lists', () => {
    const c = checkListingDetails({
      organization: 'Fake Town Badminton Association',
      categories: ['U13 boys singles', ' Open doubles '],
      ageGroups: ['U13', 'U15', 'Open'],
      entryFee: 'Rs 500 per player',
      registrationDetails: 'Last date to register: 15-01-2027.\nAsk at the venue desk.',
      registrationLink: 'https://forms.example.com/fake-cup',
    });
    expect(c.held).toEqual([]);
    expect(c.details).toEqual({
      organization: 'Fake Town Badminton Association',
      categories: 'U13 boys singles, Open doubles',
      ageGroups: 'U13, U15, Open',
      entryFee: 'Rs 500 per player',
      registrationDetails: 'Last date to register: 15-01-2027.\nAsk at the venue desk.',
      registrationLink: 'https://forms.example.com/fake-cup',
    });
  });

  it.each([
    ['Call 90000 00000 to register', true],
    ['WhatsApp +91-90000-00000', true],
    ['Landline 0424 2000000', true],
    ['Phone ௯௦௦௦௦௦௦௦௦௦', true],
    ['Last date 15/01/2027', false],
    ['From 15-01-2027 to 20-01-2027', false],
    ['Rs 500 per player, Rs 900 per pair', false],
  ])('%s: phone number %s', (text, expected) => {
    expect(hasPhoneNumber(text)).toBe(expected);
  });

  it('holds back a field with a phone number, an email or a web address, and says why', () => {
    const c = checkListingDetails({
      registrationDetails: 'Call 90000 00000',
      organization: 'Mail fake [at] example',
      categories: 'see www.example.com',
      entryFee: 'Rs 300',
    });
    expect(c.details.entryFee).toBe('Rs 300');
    expect(c.details.registrationDetails).toBeNull();
    expect(c.held).toEqual([
      { field: 'organization', reason: 'email' },
      { field: 'categories', reason: 'link' },
      { field: 'registrationDetails', reason: 'phone' },
    ]);
    expect(heldText(c.held[2]!)).toBe('How to register was not shown because it has a phone number.');
  });

  it('takes only a plain https registration link', () => {
    expect(checkRegistrationLink('https://example.com/x').ok).toBe(true);
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'https://user:pw@example.com', 'https://10.0.0.1/x', 'https://exa mple.com', 'https://localhost/x']) {
      expect(checkRegistrationLink(bad).ok).toBe(false);
    }
  });

  it('refuses control characters and over-long text', () => {
    const c = checkListingDetails({ organization: 'Fake\u202eCup', registrationDetails: 'x'.repeat(801) });
    expect(c.held).toEqual([{ field: 'organization', reason: 'bad_text' }, { field: 'registrationDetails', reason: 'too_long' }]);
  });
});
