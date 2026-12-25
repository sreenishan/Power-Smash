// /tournaments/submit (spec 7.8, D-035, D-139): a pending submission. Poster = a picture, uploaded while the form is filled in.
// D-171: everything on the Details step is needed except the registration link. The contract still takes the old, shorter answers
// (requiredByForm), so a page someone opened before the change can still be sent.
import { LEAD_LIMITS } from '../../contracts/lead-constants';
import type { FormDef } from '../types';
import { features } from '../../../content/legal/status';
import { contactPreferenceField, emailField, finishForm, nameField, phoneField } from './common';

/** D-141: what the form keeps as a draft (switched by features.formDrafts): the tournament's details, never contact fields or ticks. */
export const DRAFT_FIELDS: readonly string[] = ['tournamentName', 'startDate', 'endDate', 'venue', 'city', 'district', 'categoryFees', 'ageGroups', 'registrationDetails', 'registrationLink'];

export interface TournamentFormOptions {
  /**
   * The exact text of CONSENT.tournamentPublicContact (src/content/consent.ts), shown as the label of the separate, unticked
   * "show my contact publicly" box. Passed in by the page so the consent file is not part of the first-loaded JavaScript.
   */
  publicContactText: string;
}

export function tournamentSubmissionForm(options: TournamentFormOptions): FormDef {
  return finishForm({
    kind: 'tournament_submission',
    // D-141: the tournament's own details are kept as a draft on the organizer's phone (no contact person, phone, email or ticks)
    draftFields: features.formDrafts ? DRAFT_FIELDS : undefined,
    steps: [
      {
        id: 'tournament',
        title: 'Tournament',
        intro: 'Just the basics. The next step asks for the details and the poster.',
        fields: [
          {
            name: 'tournamentName',
            label: 'Tournament name',
            type: 'text',
            maxLength: LEAD_LIMITS.shortText.max,
            summary: true,
            errors: { required: 'Please enter the name of the tournament.' },
          },
          {
            name: 'startDate',
            label: 'First day of the tournament',
            type: 'date',
            summary: true,
            errors: { required: 'Please pick the first day of the tournament.' },
          },
          nameField('Contact person'),
          phoneField({ hint: 'A 10-digit mobile number, preferably on WhatsApp. You do not need to type +91.' }),
        ],
      },
      {
        id: 'details',
        title: 'Details',
        intro: 'Please fill in everything here. Only the registration link is optional.',
        fields: [
          {
            name: 'organization',
            label: 'Organizer or association',
            type: 'text',
            requiredByForm: true,
            autoComplete: 'organization',
            maxLength: LEAD_LIMITS.organization.max,
            errors: { required: 'Please enter the organizer or association.' },
          },
          { name: 'endDate', label: 'Last day of the tournament', type: 'date', requiredByForm: true, hint: 'For a one-day tournament, pick the first day again.', errors: { required: 'Please pick the last day of the tournament.' } },
          { name: 'venue', label: 'Venue', type: 'text', requiredByForm: true, maxLength: LEAD_LIMITS.shortText.max, errors: { required: 'Please enter the venue.' } },
          { name: 'city', label: 'City or town', type: 'text', requiredByForm: true, maxLength: LEAD_LIMITS.tinyText.max, summary: true, errors: { required: 'Please enter the city or town.' } },
          { name: 'district', label: 'District', type: 'text', requiredByForm: true, maxLength: LEAD_LIMITS.tinyText.max, summary: true, errors: { required: 'Please enter the district.' } },
          {
            name: 'categoryFees',
            label: 'Categories and entry fees',
            type: 'fees',
            requiredByForm: true,
            as: 'fees',
            hint: 'Add one row for each category, with its own entry fee. Write 0 if it is free.',
            errors: {
              required: 'Please give every category a name and an entry fee (0 if it is free).',
              invalid: 'Please check this box: each category needs a different name, and a fee in whole rupees up to 1,00,000 (0 if it is free).',
            },
          },
          {
            name: 'ageGroups',
            label: 'Age groups',
            type: 'text',
            requiredByForm: true,
            as: 'list',
            placeholder: 'U13, U15, Open',
            hint: 'Separate the age groups with commas.',
            errors: { required: 'Please enter the age groups, for example U13, U15, Open.' },
          },
          {
            name: 'registrationDetails',
            label: 'How to register',
            type: 'textarea',
            requiredByForm: true,
            rows: 3,
            maxLength: LEAD_LIMITS.noteText.max,
            hint: 'Last date to register, who to ask, and so on.',
            errors: { required: 'Please tell players how to register.' },
          },
          {
            name: 'registrationLink',
            label: 'Registration link',
            type: 'url',
            optional: true,
            inputMode: 'url',
            maxLength: LEAD_LIMITS.url.max,
            placeholder: 'https://',
            hint: 'Optional. It must start with https://',
          },
          {
            name: 'posterUpload',
            label: 'Poster',
            type: 'image',
            requiredByForm: true,
            hint: 'A JPG, PNG or WebP picture of the tournament poster. We show it on the website only after we approve your listing.',
            errors: { required: 'Please add the poster, and wait until it says "Poster added."' },
          },
        ],
      },
      {
        id: 'listing',
        title: 'Listing',
        intro: 'Last step.',
        fields: [
          {
            name: 'listingType',
            label: 'Listing type',
            type: 'radio',
            options: [
              { value: 'free', label: 'Free listing' },
              { value: 'featured', label: 'Featured listing (pinned with a ribbon)' },
            ],
            hint: 'This only records your request. You do not pay on this page. We will contact you about a featured listing.',
            summary: true,
          },
          {
            name: 'publicContactConsent',
            label: options.publicContactText,
            type: 'checkbox',
            as: 'bool',
            optional: true,
          },
          {
            name: 'coverageInterest',
            label: "I'm interested in Power Smash coverage",
            type: 'checkbox',
            as: 'bool',
            optional: true,
          },
          emailField('Optional. We will use it only to reply to you.'),
          contactPreferenceField(),
        ],
      },
    ],
    submitLabel: 'Send tournament for listing',
    noun: 'tournament listing',
    messageField: 'registrationDetails',
  });
}
