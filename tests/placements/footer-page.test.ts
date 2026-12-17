// The admin's footer partner strip: only on the Tournaments list and an owner tournament page (never forms, player or competition pages).
import { describe, expect, it } from 'vitest';
import { footerSlotPage } from '../../src/lib/placements/footer-page';
import { checkSlotOnPage } from '../../src/lib/placements/guard';

describe('footerSlotPage', () => {
  it('the Tournaments list and a tournament page carry the strip, and the slot guard agrees', () => {
    for (const p of ['/tournaments/', '/tournaments', '/tournaments/sample-open-2026-chennai/', '/tournaments/sample-open-2026-chennai']) {
      const ctx = footerSlotPage(p);
      expect(ctx, p).not.toBeNull();
      expect(checkSlotOnPage(ctx!, 'footer_partner_strip').allowed, p).toBe(true);
    }
  });
  it('no strip anywhere else', () => {
    for (const p of ['/', '/tournaments/submit/', '/tournaments/submit', '/tournaments/x.ics', '/tournaments/a/b/', '/competitions/', '/competitions/demo-cup-2026/ms/', '/scores/', '/players/demo/', '/matches/abc/', '/book/', '/partner/', '/privacy/', '/admin/']) {
      expect(footerSlotPage(p), p).toBeNull();
    }
  });
});
