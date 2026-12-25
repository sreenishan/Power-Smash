// How the coverage charge reads on the pages (D-173). PURE. One place, so the Home page, the Services, Pricing and Book pages and the
// pricing panel always show the owner's range the same way.
import { formatInr } from '../money';
import type { PricingContent } from './types';

const WORD_JOINER = '⁠'; // keeps "₹2,000–₹2,500" on one line in running text (no break after the dash)

/** "₹2,000–₹2,500", or "₹2,000" when the owner gives one fixed amount. */
export function dayChargeRange(p: PricingContent): string {
  const min = formatInr(p.dayChargeMinPaise, { trimZeroPaise: true });
  const max = formatInr(p.dayChargeMaxPaise, { trimZeroPaise: true });
  return p.dayChargeMinPaise === p.dayChargeMaxPaise ? min : `${min}–${WORD_JOINER}${max}`;
}

/** The same range in words, for screen readers: "₹2,000 to ₹2,500". */
export function dayChargeRangeLabel(p: PricingContent): string {
  const min = formatInr(p.dayChargeMinPaise, { trimZeroPaise: true });
  const max = formatInr(p.dayChargeMaxPaise, { trimZeroPaise: true });
  return p.dayChargeMinPaise === p.dayChargeMaxPaise ? min : `${min} to ${max}`;
}
