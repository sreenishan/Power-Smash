// /book: the coverage ENQUIRY (spec 7.10; owner brief 2026-12): three short, phone-friendly steps in plain English.
//   1 "Your details"      name, academy/club/organisation, phone or WhatsApp, email (optional)
//   2 "Your event"        event name, location, first day, last day (optional), expected coverage days
//   3 "Coverage you need" the coverage tick boxes (at least one), the filming-permission question (D-019, D-105: a legal record,
//                         keep it), additional details (required when "Other" is ticked)
// An enquiry is not a booking: nothing here promises a date, a price or a booking (confirmation-text.ts says so on the thank-you
// screen). The fields the older form asked (package, live stream, add-ons, level, courts, categories, entries, organizer, contact
// preference, budget, district) are gone from the form; the contract still accepts them from an old open tab.
import { COVERAGE_NEED_LABELS, COVERAGE_NEEDS, LEAD_LIMITS } from '../../contracts/lead-constants';
import type { FormDef, Option, StepDef } from '../types';
import { FILMING_PERMISSION_OPTIONS, emailField, finishForm, nameField, phoneField } from './common';

/** The "Required coverage" tick boxes, in the contract's order and words (COVERAGE_NEEDS). */
export const COVERAGE_NEED_OPTIONS: readonly Option[] = COVERAGE_NEEDS.map((value) => ({ value, label: COVERAGE_NEED_LABELS[value] }));

/**
 * Kept so the page's existing call (`coverageForm({ packages, addOns })` in book.astro) still type-checks. The enquiry form no
 * longer shows packages or add-ons, so both are ignored, and `/book/?package=<key>` pre-fills nothing (there is no preset).
 */
export interface CoverageFormOptions {
  packages?: readonly Option[];
  addOns?: readonly Option[];
}

export function coverageForm(_options: CoverageFormOptions = {}): FormDef {
  const steps: StepDef[] = [
    {
      id: 'details',
      title: 'Your details',
      intro: 'So we can reply to you. This is an enquiry: nothing is booked and you pay nothing here.',
      fields: [
        nameField(),
        {
          name: 'organization',
          label: 'Academy, club or organisation name',
          type: 'text',
          optional: true,
          autoComplete: 'organization',
          maxLength: LEAD_LIMITS.organization.max,
        },
        phoneField(),
        emailField('We will use it only to reply to you.'),
      ],
    },
    {
      id: 'event',
      title: 'Your event',
      intro: 'A best guess is fine. We confirm the details with you.',
      fields: [
        {
          name: 'eventName',
          label: 'Tournament or event name',
          type: 'text',
          maxLength: LEAD_LIMITS.shortText.max,
          summary: true,
          errors: { required: 'Please enter the name of the tournament or event.' },
        },
        {
          name: 'venue',
          label: 'Tournament location',
          type: 'text',
          requiredByForm: true,
          maxLength: LEAD_LIMITS.shortText.max,
          hint: 'Venue and town, for example: ABC Indoor Stadium, Erode',
          summary: true,
          errors: { required: 'Please tell us where the tournament is.' },
        },
        {
          name: 'startDate',
          label: 'First day',
          type: 'date',
          requiredByForm: true,
          summary: true,
          errors: { required: 'Please pick the first day.' },
        },
        { name: 'endDate', label: 'Last day (if more than one day)', type: 'date', optional: true, summary: true },
        {
          name: 'matchDays',
          label: 'Expected coverage days',
          type: 'number',
          inputMode: 'numeric',
          requiredByForm: true,
          placeholder: 'For example 2',
          hint: 'How many days you would like us to film.',
          summary: true,
          errors: { required: 'Please tell us how many days of coverage you need.', invalid: 'Please enter a number of days from 1 to 30.' },
        },
      ],
    },
    {
      id: 'coverage',
      title: 'Coverage you need',
      intro: 'Last step. Sending this is an enquiry, not a booking.',
      fields: [
        {
          name: 'serviceKeys',
          label: 'Required coverage',
          type: 'checks',
          options: COVERAGE_NEED_OPTIONS,
          requiredByForm: true,
          as: 'slugs',
          hint: 'Tick everything you need.',
          summary: true,
          errors: { required: 'Please tick at least one. Not sure? Tick "Other" and tell us below.' },
        },
        {
          name: 'filmingPermission',
          label:
            'Do you have written permission or agreement from the organizer or association for us to film the matches, publish them and earn money from them?',
          type: 'radio',
          options: FILMING_PERMISSION_OPTIONS,
          as: 'string',
          requiredByForm: true,
          hint: 'A WhatsApp message or an email counts as written. If it is not agreed yet, choose "Not yet" or "Not sure": we can help you ask.',
          errors: { required: 'Please choose one. "Not sure" is fine.' },
        },
        {
          name: 'notes',
          label: 'Additional details',
          type: 'textarea',
          optional: true,
          requiredWhen: { field: 'serviceKeys', value: 'other' },
          maxLength: LEAD_LIMITS.longText.max,
          hint: 'Anything else we should know. If you ticked "Other", tell us here what you need.',
          errors: { required: 'Tell us what other coverage you need.' },
        },
      ],
    },
  ];

  return finishForm({
    kind: 'coverage',
    steps,
    submitLabel: 'Send enquiry',
    noun: 'coverage enquiry',
    messageField: 'notes',
  });
}
