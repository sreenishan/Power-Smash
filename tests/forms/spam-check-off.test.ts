// The "Verify you are human" check is switched OFF (owner, 2026-12-17; SPAM_CHECK_ENABLED false). These tests run WITHOUT the
// switch mocked on: no widget, no siteverify call, no Turnstile secret needed, and the other guards (honeypot, fill time) still work.
import { describe, expect, it } from 'vitest';
import { SPAM_CHECK_ENABLED, SPAM_CHECK_OFF_TOKEN } from '../../src/lib/contracts/lead-constants';
import { resolveTurnstileMode } from '../../src/lib/forms/turnstile';
import { leadEndpointStatus } from '../../src/lib/leads/config';
import { createLeadHandler } from '../../src/lib/leads/handler';
import { coverageBody, createWorld, fakeConfig, leadRequest, makeDeps, readJson } from '../leads/helpers';

describe('spam check switched off', () => {
  it('is off in this build, and the forms render no widget whatever the site key', () => {
    expect(SPAM_CHECK_ENABLED).toBe(false);
    expect(resolveTurnstileMode({ siteKey: '1x00000000000000000000AA', dev: false })).toBe('off');
    expect(resolveTurnstileMode({ siteKey: null, dev: false })).toBe('off');
    expect(resolveTurnstileMode({ siteKey: 'k', dev: false, enabled: true })).toBe('widget');
  });

  it('the server is ready without a Turnstile secret', () => {
    expect(leadEndpointStatus(fakeConfig({ TURNSTILE_SECRET_KEY: undefined }))).toEqual({ ready: true });
  });

  it('a lead with the off token is stored and Cloudflare is never called', async () => {
    const world = createWorld();
    world.turnstile.mode = 'fail'; // would refuse if it were asked
    const handle = createLeadHandler(makeDeps(world, {}, { TURNSTILE_SECRET_KEY: undefined }).deps);
    const res = await handle(leadRequest(coverageBody({ token: SPAM_CHECK_OFF_TOKEN })));
    expect(res.status).toBe(201);
    expect(world.leads).toHaveLength(1);
    expect(world.callsTo('challenges.cloudflare.com')).toHaveLength(0);
  });

  it('the other guards still hold: honeypot and too-fast fill time store nothing', async () => {
    const world = createWorld();
    const handle = createLeadHandler(makeDeps(world).deps);
    const trap = await handle(leadRequest(coverageBody({ token: SPAM_CHECK_OFF_TOKEN, website: 'http://spam.example' })));
    expect(trap.status).toBeLessThan(300);
    const fast = await handle(leadRequest(coverageBody({ token: SPAM_CHECK_OFF_TOKEN, elapsedMs: 200, idempotencyKey: '00000000-0000-4000-8000-000000000009' })));
    expect(fast.status).toBe(429);
    expect((await readJson(fast)).code).toBe('rate_limited');
    expect(world.leads).toHaveLength(0);
  });
});
