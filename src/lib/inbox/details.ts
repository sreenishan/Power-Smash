// An enquiry's own answers as plain-English "label: value" lines for the owner's inbox card and the CSV export. PURE.
// Source: the `payload` jsonb of public.leads (everything the form sent beyond the contact columns) plus the budget and
// contact-preference columns. PRIVATE data (notes and messages are the visitor's own words): admin only, never a public page.
// Known keys get fixed labels and a fixed order (the event first, free text last); any other key is shown with a label made from
// its name, so nothing a form stores is hidden from the owner.
import { COVERAGE_NEED_LABELS } from '../contracts/lead-constants';
import { formatDate, formatDateRange, formatMonthYear, isIsoDate } from '../dates';
import { CONTACT_PREFERENCE_OPTIONS, FILMING_PERMISSION_OPTIONS } from '../forms/defs/common';
import type { Option } from '../forms/types';
import type { InboxLead } from './lead';

export interface LeadDetail {
  label: string;
  value: string;
}

/** At most this many lines per enquiry, and this many characters per value (the contract's longest text is 1,500). */
export const DETAILS_MAX_LINES = 40;
export const DETAIL_MAX_CHARS = 2000;

/** The event and the coverage first, in this order. `startDate` stands for the one "Dates" line (with `endDate`). */
const FIRST: ReadonlyArray<readonly [string, string]> = [
  ['eventName', 'Tournament'],
  ['tournamentName', 'Tournament'],
  ['venue', 'Location'],
  ['city', 'City'],
  ['district', 'District'],
  ['startDate', 'Dates'],
  ['matchDate', 'Match date'],
  ['matchDays', 'Coverage days'],
  ['serviceKeys', 'Coverage needed'],
  ['filmingPermission', 'Written permission to film'],
];

/** The visitor's own words, last (they can be long). */
const LAST: ReadonlyArray<readonly [string, string]> = [
  ['objectives', 'Objectives'],
  ['registrationDetails', 'Registration details'],
  ['message', 'Message'],
  ['details', 'Details'],
  ['notes', 'Additional details'],
];

/** Labels for other known keys where the key name alone would read oddly. Every other key: its name in words ("expectedEntries" = "Expected entries"). */
const LABELS: Readonly<Record<string, string>> = {
  from: 'Came from',
  organizerName: 'Organizer',
  packageKey: 'Package',
  addOns: 'Add-ons',
  companyUrl: 'Company website',
  videoUrl: 'Video link',
  registrationLink: 'Registration link',
  posterUrl: 'Poster link',
  posterUpload: 'Poster',
  categoryFees: 'Entry fees',
  coverageInterest: 'Also wants coverage',
  publicContactConsent: 'Contact may be shown publicly',
  minorsVisible: 'Under-18 players visible',
  adultConfirmation: 'Confirmed 18 or over',
  what: 'Profile, video or page',
  productKey: 'Product',
  matchRefs: 'Match videos',
};

const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);
const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** "expectedEntries" -> "Expected entries", "lost_reason" -> "Lost reason". */
export function labelFromKey(key: string): string {
  const words = key
    .slice(0, 60)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words === '' ? 'Other' : words.charAt(0).toUpperCase() + words.slice(1);
}

function clip(text: string): string {
  const chars = Array.from(text.trim());
  return chars.length > DETAIL_MAX_CHARS ? `${chars.slice(0, DETAIL_MAX_CHARS).join('')}…` : chars.join('');
}

/** A choice stored as its value ("unsure") shown with the words the form showed ("Not sure"); an unknown value as it is. */
function optionLabel(options: readonly Option[], value: unknown): string {
  if (typeof value !== 'string') return plain(value);
  return options.find((o) => o.value === value)?.label ?? value;
}

/**
 * Any stored value as text: a string as it is (a snake_case code such as "parent_guardian" in words), a number, Yes or No, a list
 * joined with commas, a consent record ({ id, version, given }) as Yes or No, an entry-fee row as "category: fee per unit", any
 * other object as "Key: value" pairs. Nesting deeper than a few levels is left out.
 */
function plain(value: unknown, depth = 0): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') {
    const text = value.trim();
    return /^[a-z]+(?:_[a-z]+)+$/.test(text) ? text.replace(/_/g, ' ') : text;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (depth > 2) return '';
  if (Array.isArray(value)) {
    const items = value.map((v) => plain(v, depth + 1)).filter((s) => s !== '');
    return items.join(value.some(isRecord) ? '; ' : ', ');
  }
  if (isRecord(value)) {
    if (typeof value.given === 'boolean') return value.given ? 'Yes' : 'No';
    if (typeof value.category === 'string' && own(value, 'fee')) {
      const per = typeof value.per === 'string' && value.per.trim() !== '' ? ` per ${value.per.trim()}` : '';
      return `${value.category.trim()}: ${plain(value.fee, depth + 1)}${per}`;
    }
    return Object.keys(value)
      .map((k) => {
        const text = plain(value[k], depth + 1);
        return text === '' ? '' : `${labelFromKey(k)}: ${text}`;
      })
      .filter((s) => s !== '')
      .join(', ');
  }
  return '';
}

/** "10–11 February 2027" from the two event dates; one date when there is one; the text as stored when it is not a date. */
function datesText(start: unknown, end: unknown): string {
  const s = typeof start === 'string' ? start.trim() : '';
  const e = typeof end === 'string' ? end.trim() : '';
  if (isIsoDate(s) && isIsoDate(e)) return e >= s ? formatDateRange(s, e) : `${formatDate(s)} to ${formatDate(e)}`;
  if (isIsoDate(s)) return e === '' ? formatDate(s) : `${formatDate(s)} to ${e}`;
  if (isIsoDate(e)) return s === '' ? `Last day ${formatDate(e)}` : `${s} to ${formatDate(e)}`;
  return [s, e].filter((x) => x !== '').join(' to ');
}

function valueOf(key: string, value: unknown): string {
  switch (key) {
    case 'serviceKeys':
      // The coverage needs as the form showed them ("Finals, Reels and Shorts"); an unknown code as it is.
      if (!Array.isArray(value)) return plain(value);
      return value
        .map((v) => (typeof v === 'string' && own(COVERAGE_NEED_LABELS, v) ? COVERAGE_NEED_LABELS[v as keyof typeof COVERAGE_NEED_LABELS] : plain(v)))
        .filter((s) => s !== '')
        .join(', ');
    case 'filmingPermission':
      return optionLabel(FILMING_PERMISSION_OPTIONS, value);
    case 'matchDate':
      return typeof value === 'string' && isIsoDate(value.trim()) ? formatDate(value.trim()) : plain(value);
    case 'startMonth':
      return typeof value === 'string' && isIsoDate(`${value.trim()}-01`) ? formatMonthYear(`${value.trim()}-01`) : plain(value);
    case 'from':
      return value === 'tournament_submission' ? 'A tournament listing (the coverage box was ticked)' : plain(value);
    case 'posterUpload':
      // the signed file reference means nothing to a person: say that there is a poster
      return typeof value === 'string' && value.trim() !== '' ? 'Uploaded' : '';
    default:
      return plain(value);
  }
}

/**
 * The enquiry's answers, in order: event and coverage, budget and contact preference, any other stored answer (by label), then the
 * visitor's own words. Empty answers are left out. Accepts a missing or malformed payload (reads as none).
 */
export function leadDetails(lead: Pick<InboxLead, 'payload' | 'budgetRange' | 'contactPreference'>): LeadDetail[] {
  const payload: Readonly<Record<string, unknown>> = isRecord(lead.payload) ? lead.payload : {};
  const out: LeadDetail[] = [];
  const add = (label: string, value: string): void => {
    const text = clip(value);
    if (text !== '') out.push({ label, value: text });
  };
  const shown = new Set<string>(['endDate', ...FIRST.map(([k]) => k), ...LAST.map(([k]) => k)]);

  for (const [key, label] of FIRST) {
    if (key === 'startDate') add(label, datesText(payload.startDate, payload.endDate));
    else if (own(payload, key)) add(label, valueOf(key, payload[key]));
  }
  add('Budget', lead.budgetRange ?? '');
  if (lead.contactPreference) add('Contact preference', optionLabel(CONTACT_PREFERENCE_OPTIONS, lead.contactPreference));
  const rest = Object.keys(payload)
    .filter((key) => !shown.has(key))
    .map((key) => ({ key, label: own(LABELS, key) ? (LABELS[key] as string) : labelFromKey(key) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en'));
  for (const { key, label } of rest) add(label, valueOf(key, payload[key]));
  for (const [key, label] of LAST) {
    // the visitor's own words exactly as stored (never reworded like a code)
    const value = payload[key];
    if (own(payload, key)) add(label, typeof value === 'string' ? value : plain(value));
  }
  return out.slice(0, DETAILS_MAX_LINES);
}

/** The details as one text cell for the CSV export: one "Label: value" per line. Empty when there are none. */
export function detailsText(lead: Pick<InboxLead, 'payload' | 'budgetRange' | 'contactPreference'>): string {
  return leadDetails(lead)
    .map((d) => `${d.label}: ${d.value}`)
    .join('\n');
}
