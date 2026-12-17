// One switch for the public forms' spam check, in its own tiny file so form bundles import only this (the registration pages
// sit close to the JS budget). Re-exported from ./lead-constants.

/**
 * The Cloudflare Turnstile "Verify you are human" check on every public form (enquiries, registration, email sign-up).
 * OFF since 2026-12-17 by the owner's decision (the check kept failing in some browsers). One switch for both sides: the forms do
 * not show the widget and send SPAM_CHECK_OFF_TOKEN; the servers skip the siteverify call. The other guards stay on (hidden
 * honeypot field, minimum fill time, per-phone/per-email/global limits, idempotency, same-origin check).
 * To turn the check back on: set this to true and deploy (the site key and TURNSTILE_SECRET_KEY are still configured).
 */
export const SPAM_CHECK_ENABLED: boolean = false;
/** Sent in place of a Turnstile token while the check is off (the token field stays in every contract). */
export const SPAM_CHECK_OFF_TOKEN = 'off';
