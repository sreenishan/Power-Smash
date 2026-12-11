// Cancellation and Refund Policy: owner inputs filled (OT-21). Every amount, percentage, window and timeline confirmed by the owner.
// Sources: spec 15.1, 15.2; VF-D1 (Razorpay website review wants a refund policy), VF-D5 (the gateway fee is not returned on a
// refund), VF-D16 (CA: receipts, credit notes), VF-E10; D-020, D-021, D-037.
import { grievance, link, p, section, table, ul, type LegalDoc } from './model';

const refundsBase: LegalDoc = {
  key: 'refunds',
  path: '/refunds',
  title: 'Cancellation and Refund Policy',
  description: 'What happens to your payment if you cancel or change a booking with Power Smash, or if something goes wrong.',
  summary: [
    'This page explains what happens if you cancel or change a booking, or if we cannot deliver. It applies to the services you pay for, such as tournament coverage, live streaming, sponsor and partner packages, and player products like match files and highlight reels.',
  ],
  sections: [
    section('how-you-pay', 'How you pay', [
      p(
        'We ask for half of the agreed price upfront. The remaining half is due before we begin delivery.',
      ),
      p(
        'You pay through a payment link from our payment provider, or in another way shown in your quote. We give you a receipt or invoice for your payment.',
      ),
    ]),

    section('cancel-by-you', 'If you cancel', [
      p('The refund depends on how early you tell us:'),
      table(
        'Refund if you cancel',
        ['When you tell us', 'What you get back'],
        [
          ['7 or more days before the event', 'Full refund'],
          ['3 to 6 days before the event', 'Half refund'],
          ['Within 48 hours of the event, or after filming has started', 'No refund'],
        ],
      ),
      p('To cancel, write to us on WhatsApp or by email and give your reference code. Your cancellation takes effect from the moment we receive your message.'),
    ]),

    section('changing-the-date', 'Changing the date or the event', [
      p('You may reschedule once at no extra charge, provided you give us at least 7 days\' notice. Changes requested with less than 7 days\' notice, or any further reschedule, may not be possible and will be treated as a cancellation under the schedule above.'),
    ]),

    section('cancel-by-us', 'If we cancel or cannot deliver', [
      p(
        'We may have to cancel or change a service if the event is cancelled, the organiser withdraws permission, or something outside our control stops us. We will tell you as soon as we can. If we do not deliver a service you paid for, ',
        'we will offer you a full refund of the amount paid for the undelivered portion, a rescheduled date, or a credit note — whichever you prefer',
        '.',
      ),
    ]),

    section('digital-deliverables', 'Digital files (match files, highlight reels, edits)', [
      p(
        'Once a file has been delivered and accessed, we do not offer refunds. If you believe a file was not delivered as agreed, contact us and we will look into it',
        '.',
      ),
      p(
        'If a file is faulty, incomplete or not what we agreed, tell us within ',
        '48 hours',
        ' and we will ',
        'fix it or replace it',
        '.',
      ),
    ]),

    section('sponsor-packages', 'Sponsor and partner packages', [
      p('Sponsor and partner packages follow the same cancellation schedule above. If a package has been partly delivered, the refund applies only to the undelivered portion. Contact us to discuss your specific situation.'),
    ]),

    section('how-refunds-are-paid', 'How refunds are paid', [
      p(
        'A refund for a payment made through our payment provider goes back to the payment method you used, unless we agree something else with you. ',
        'Refunds are typically processed within 5 to 7 business days from the date we approve your request, depending on your bank or payment method',
        '.',
      ),
      p(
        'Our payment provider does not return its fee to us when a refund is made. ',
        'Whether the payment provider\'s fee is deducted from your refund will depend on the circumstances — contact us to discuss',
        '.',
      ),
    ]),

    section('asking-for-a-refund', 'How to ask for a refund', [
      p(
        'Write to us on WhatsApp or by email with your reference code and the reason. We will reply to confirm that we have your request and tell you the next step.',
      ),
      p(
        'If you are not happy with our answer, write to our grievance officer. The details are below, and the response times are in our ',
        link('/terms', 'Terms of Use'),
        '.',
      ),
      grievance(),
    ]),

    section('your-rights', 'Your legal rights', [
      ul(
        ['This policy does not take away any right you have under consumer law.'],
        ['Disputes are handled as set out in our ', link('/terms', 'Terms of Use'), '.'],
      ),
    ]),
  ],
};

// No feature flag changes this page: every unsettled owner input is a Todo or hidden (see the header), so the builder takes no flags.
export const buildRefundsDoc = (): LegalDoc => refundsBase;
export const refundsDoc: LegalDoc = buildRefundsDoc();
