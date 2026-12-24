// Browser tests for the registration pages (D-111, D-159): /register/<tournament>/ (every event) and /register/<tournament>/<event>/ (that
// event already ticked), built from the FICTIONAL seeds in the developer build. Run with `npm run e2e` after `npm run build` (the strict
// release build carries no registration page while the switches are off). Turnstile and /api/register are stubbed; every value typed here
// is fictional. The page clock stands on a day before the sample tournament's last day to register.
import { expect, test, type Page } from '@playwright/test';
import { installStubs, waitForHydration } from './helpers';

const ALL = '/register/sample-city-open-2026/';
const SINGLES = '/register/sample-city-open-2026/ms/';
const DOUBLES = '/register/sample-city-open-2026/xd-open/';
const JUNIOR = '/register/sample-city-open-2026/bs-u15/';
const CODE = 'PSG-2026-ABCDEF';

async function stubRegister(page: Page, answer: { status: number; body: unknown }) {
  const bodies: Record<string, unknown>[] = [];
  await page.route('**/api/register', async (route) => {
    bodies.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify(answer.body) });
  });
  return bodies;
}

const regForm = (page: Page) => page.locator('form[aria-label^="Register for"]');
const heading = (page: Page, name: string) => regForm(page).getByRole('heading', { name, exact: true, level: 2 });

async function open(page: Page, path: string, day = '2026-10-20T06:00:00Z') {
  await installStubs(page);
  await page.clock.setFixedTime(new Date(day));
  await page.goto(path);
}

/** Presses the one submit button and waits for the next step (its heading takes the focus). */
async function next(page: Page, step: string) {
  await regForm(page).locator('button[type=submit]').click();
  await expect(heading(page, step)).toBeFocused();
}

/** From the first step to "Check and send", with the notice ticked. */
async function fillToTheEnd(page: Page, o: { partner?: boolean; reference?: string } = {}) {
  const f = regForm(page);
  await next(page, 'Players');
  await f.locator('input[name=player1Name]').fill('Sample Reg Alpha');
  if (o.partner) await f.getByLabel('Partner full name').fill('Sample Reg Bravo');
  await next(page, 'Contact');
  await f.locator('input[name=phone]').fill('90000 00001');
  await next(page, 'Check and send');
  if (o.reference) await f.locator('input[name=paymentReference]').fill(o.reference);
  await f.locator('input[data-field=consent]').check();
  // the stubbed spam check solves itself once the widget renders
  await page.waitForTimeout(1200);
}

test.describe('registration pages', () => {
  test('one-event page: one H1, noindex, the fee and the payment texts, and nowhere a card, password or age box', async ({ page }) => {
    await open(page, SINGLES);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('[data-fee]').first()).toHaveText('₹500');
    await expect(page.locator('[data-upi-id]')).toHaveText('sample-payee@okdemo');
    await waitForHydration(page);
    const f = regForm(page);
    const clean = async () => {
      await expect(f.locator('[autocomplete^=cc-], input[type=password]')).toHaveCount(0);
      await expect(f.getByLabel(/\bage\b|date of birth/i)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    };
    await expect(f.locator('input[data-event]:checked')).toHaveCount(1);
    await clean();
    await next(page, 'Players');
    await expect(f.getByLabel('Partner full name')).toHaveCount(0);
    await clean();
    await f.locator('input[name=player1Name]').fill('Sample Reg Alpha');
    await next(page, 'Contact');
    await clean();
    await f.locator('input[name=phone]').fill('90000 00001');
    await next(page, 'Check and send');
    await expect(f.locator('input[name=paymentReference]')).toHaveCount(1);
    await clean();
  });

  test('a doubles event asks for a partner, and without a fee there is no payment box', async ({ page }) => {
    await open(page, DOUBLES);
    await waitForHydration(page);
    await fillToTheEnd(page, { partner: true });
    await expect(regForm(page).getByText('The organizer will tell you').first()).toBeVisible();
    await expect(regForm(page).locator('input[name=paymentReference]')).toHaveCount(0);
  });

  test('a junior event has no registration page', async ({ page }) => {
    const res = await page.goto(JUNIOR);
    expect(res?.status()).toBe(404);
  });

  test('after the last day the page says that registration has closed', async ({ page }) => {
    await open(page, ALL, '2026-11-02T06:00:00Z');
    await page.locator('#register').scrollIntoViewIfNeeded();
    await expect(page.getByRole('heading', { name: 'Registration has closed' })).toBeVisible();
    await expect(regForm(page)).toHaveCount(0);
  });

  test('Next without an answer shows the error at its box, moves the focus there and sends nothing', async ({ page }) => {
    const bodies = await stubRegister(page, { status: 500, body: null });
    await open(page, ALL);
    await waitForHydration(page);
    const f = regForm(page);
    await f.locator('button[type=submit]').click();
    await expect(f.getByText('Please choose at least one event.')).toBeVisible();
    await expect(f.locator('[data-field=events]')).toBeFocused();
    await f.locator('input[data-event]').first().check();
    await next(page, 'Players');
    await f.locator('button[type=submit]').click();
    await expect(f.locator('input[name=player1Name]')).toBeFocused();
    await expect(f.locator('input[name=player1Name]')).toHaveAttribute('aria-invalid', 'true');
    expect(bodies).toHaveLength(0);
  });

  test('a card number typed as the payment reference is refused in the browser and never sent', async ({ page }) => {
    const bodies = await stubRegister(page, { status: 500, body: null });
    await open(page, SINGLES);
    await waitForHydration(page);
    await fillToTheEnd(page, { reference: '4111 1111 1111 1111' });
    await regForm(page).getByRole('button', { name: 'Send registration' }).click();
    await expect(regForm(page).getByText(/looks like a card number/)).toBeVisible();
    expect(bodies).toHaveLength(0);
  });

  test('two events are sent together with the notice id, and one code comes back', async ({ page }) => {
    const bodies = await stubRegister(page, { status: 201, body: { ok: true, ref: CODE, items: [], totalPaise: null, waLink: `https://wa.me/910000000000?text=${CODE}` } });
    await open(page, ALL);
    await waitForHydration(page);
    for (const box of await regForm(page).locator('input[data-event]').all()) await box.check();
    await fillToTheEnd(page, { partner: true });
    await regForm(page).getByRole('button', { name: 'Send registration' }).click();
    await expect(page.getByRole('heading', { name: 'Registration received' })).toBeFocused();
    await expect(page.locator('[data-registration-code]')).toHaveText(CODE);
    // D-149: the share text never types a player's name or the code
    const share = decodeURIComponent((await page.locator('[data-share]').getAttribute('href')) ?? '');
    expect(share).not.toMatch(/Sample Reg|PSG-/);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ player1Name: 'Sample Reg Alpha', consent: { id: 'registration-notice', given: true } });
    const events = bodies[0]!.events as { partnerName?: string }[];
    expect(events).toHaveLength(2);
    expect(events.filter((e) => e.partnerName === 'Sample Reg Bravo')).toHaveLength(1);
    expect(Object.keys(bodies[0]!)).not.toContain('ageGroup');
  });

  test('"event full" from the server is shown in plain English and the typed values stay', async ({ page }) => {
    await stubRegister(page, { status: 409, body: { ok: false, code: 'full', message: 'x', correlationId: 'c-test0002' } });
    await open(page, SINGLES);
    await waitForHydration(page);
    await fillToTheEnd(page);
    await regForm(page).getByRole('button', { name: 'Send registration' }).click();
    await expect(page.getByRole('alert')).toContainText('no places left');
    await regForm(page).getByRole('button', { name: 'Back' }).click();
    await regForm(page).getByRole('button', { name: 'Back' }).click();
    await expect(regForm(page).locator('input[name=player1Name]')).toHaveValue('Sample Reg Alpha');
  });
});
