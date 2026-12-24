/** @jsxImportSource react */
// The screens of the registration form (D-111, D-159): the four steps, the fee summary, the payment details and the confirmation. They
// only draw what they are given (tests/registration/form-render.test.ts renders them on the server); the state, the sending and the
// focus live in RegistrationForm.tsx, the rules in src/lib/registration/form-logic.ts.
// Accessibility: every control is labelled, errors are linked with aria-describedby, tick rows and buttons are at least 44 px high.
import type { ReactNode, Ref } from 'react';
import { EMPTY_PARTNER, REGISTRATION_LIMITS, chosenEvents, feeSummary, partnerKey, type FormEvent, type PartnerValues } from '../../lib/registration/basics';
import type { RegistrationPayment } from '../../lib/registration/public/model';
import { buttonPrimary, buttonQuiet, fieldWrapClass, hintClass, inputClass, inputErrorClass, labelClass, optionalTagClass, panelClass } from '../forms/styles';
import { FieldError, boxId, type StepProps } from './RegistrationStart';

export { EventsStep, FieldError, RegistrationClosed, type StepProps } from './RegistrationStart';

interface TextFieldProps {
  uid: string;
  /** The error key; also the name the form focuses (data-field). */
  name: string;
  label: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
  maxLength: number;
  optional?: boolean;
  hint?: string;
  type?: string;
  autoComplete?: string;
  inputMode?: 'tel' | 'email' | 'text';
}

function TextField({ uid, name, label, value, error, onChange, maxLength, optional, hint, type = 'text', autoComplete = 'off', inputMode }: TextFieldProps) {
  const id = boxId(uid, name);
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className={fieldWrapClass}>
      <label className={labelClass} htmlFor={id}>
        {label}
        {optional ? <span className={optionalTagClass}>(optional)</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className={hintClass}>
          {hint}
        </p>
      ) : null}
      <input
        id={id}
        name={name}
        data-field={name}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errId].filter(Boolean).join(' ') || undefined}
        className={`${inputClass} ${error ? inputErrorClass : ''}`}
        onChange={(ev) => onChange(ev.target.value)}
      />
      <FieldError id={`${id}-err`} text={error} />
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const PLACE_HINT = 'Not shown on the website. It helps to tell players with the same name apart.';

export function PlayersStep({ uid, events, values, errors, set }: StepProps) {
  const doubles = chosenEvents(events, values).filter((e) => e.playersNeeded === 2);
  const setPartner = (id: string, change: Partial<PartnerValues>) => set({ partners: { ...values.partners, [id]: { ...(values.partners[id] ?? EMPTY_PARTNER), ...change } } });
  return (
    <>
      <TextField
        uid={uid}
        name="player1Name"
        label="Player full name"
        autoComplete="name"
        maxLength={REGISTRATION_LIMITS.name.max}
        hint="As it should appear on the entry list. Names are shown on the website only after Power Smash has checked them."
        value={values.player1Name}
        error={errors.player1Name}
        onChange={(v) => set({ player1Name: v })}
      />
      <TextField uid={uid} name="club" label="Club or academy" optional maxLength={REGISTRATION_LIMITS.club.max} hint={PLACE_HINT} value={values.club} error={errors.club} onChange={(v) => set({ club: v })} />
      <TextField uid={uid} name="district" label="District" optional maxLength={REGISTRATION_LIMITS.district.max} value={values.district} error={errors.district} onChange={(v) => set({ district: v })} />
      {doubles.map((e) => {
        const p = values.partners[e.id] ?? EMPTY_PARTNER;
        const [name, club, district] = [partnerKey('partnerName', e.id), partnerKey('partnerClub', e.id), partnerKey('partnerDistrict', e.id)];
        return (
          <fieldset key={e.id} className="m-0 flex min-w-0 flex-col gap-6 border-0 border-t border-line p-0 pt-6" data-partner-for={e.id}>
            <legend className="sr-only">Partner for {e.title}</legend>
            <p className="text-h4" aria-hidden="true">
              {e.title}: your partner
            </p>
            <TextField uid={uid} name={name} label="Partner full name" maxLength={REGISTRATION_LIMITS.name.max} value={p.name} error={errors[name]} onChange={(v) => setPartner(e.id, { name: v })} />
            <TextField uid={uid} name={club} label="Partner's club or academy" optional maxLength={REGISTRATION_LIMITS.club.max} value={p.club} error={errors[club]} onChange={(v) => setPartner(e.id, { club: v })} />
            <TextField uid={uid} name={district} label="Partner's district" optional maxLength={REGISTRATION_LIMITS.district.max} value={p.district} error={errors[district]} onChange={(v) => setPartner(e.id, { district: v })} />
          </fieldset>
        );
      })}
    </>
  );
}

export function ContactStep({ uid, values, errors, set }: StepProps) {
  return (
    <>
      <TextField
        uid={uid}
        name="phone"
        label="Contact mobile number"
        type="tel"
        autoComplete="tel"
        inputMode="tel"
        maxLength={32}
        hint="We use it only about this registration. It is never shown on the website."
        value={values.phone}
        error={errors.phone}
        onChange={(v) => set({ phone: v })}
      />
      <label className="ps-tick">
        <input type="checkbox" checked={values.whatsappOk} onChange={(ev) => set({ whatsappOk: ev.target.checked })} />
        <span>This number is on WhatsApp</span>
      </label>
      <TextField uid={uid} name="email" label="Email" optional type="email" autoComplete="email" inputMode="email" maxLength={REGISTRATION_LIMITS.email.max} value={values.email} error={errors.email} onChange={(v) => set({ email: v })} />
    </>
  );
}

/** One row per event with its fee, and the total. An event without a fee set says so in words; nothing is ever called free. */
export function FeeTable({ events, label }: { events: readonly FormEvent[]; label: string }) {
  const s = feeSummary(events);
  return (
    <div data-fee-summary>
      <h3 className="text-h4">{label}</h3>
      <dl className="mt-2 border-y border-line">
        {s.rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line py-2.5">
            <dt className="min-w-0">{r.title}</dt>
            <dd className="ps-num font-semibold">{r.fee}</dd>
          </div>
        ))}
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
          <dt className="font-bold">Total</dt>
          <dd className="ps-num font-bold" data-fee-total>
            {s.total}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** The owner's own payment texts (never a default, never a payment button): text to copy into a payment app. */
export function PayDetails({ payment }: { payment: RegistrationPayment }) {
  return (
    <div className="flex flex-col gap-2" data-pay-details>
      <h3 className="text-h4">How to pay the entry fee</h3>
      {payment.upiId && payment.payeeName ? (
        <dl>
          <div className="flex flex-wrap gap-x-2">
            <dt>UPI id:</dt>
            <dd className="min-w-0 break-all font-mono font-semibold">{payment.upiId}</dd>
          </div>
          <div className="flex flex-wrap gap-x-2">
            <dt>Paid to:</dt>
            <dd className="min-w-0 font-semibold">{payment.payeeName}</dd>
          </div>
        </dl>
      ) : null}
      {payment.instructions ? <p className="whitespace-pre-line">{payment.instructions}</p> : null}
      <p className="text-small text-fg-muted">Check that the name in your payment app matches before you pay, and keep the transaction reference.</p>
    </div>
  );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-1.5">
      <dt className="text-small font-bold text-fg-muted">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Step 4: everything typed, read back, with the fees; the payment reference box only when a chosen event has a fee. */
export function CheckStep({ uid, events, values, errors, set, payment }: StepProps & { payment: RegistrationPayment | null }) {
  const chosen = chosenEvents(events, values);
  const { hasFee } = feeSummary(chosen);
  const place = (club: string, district: string) => [club.trim(), district.trim()].filter(Boolean).join(', ');
  const from = (club: string, district: string) => (place(club, district) ? ` (${place(club, district)})` : '');
  return (
    <>
      <dl data-registration-check>
        <Line label="Player">
          {values.player1Name.trim()}
          {from(values.club, values.district)}
        </Line>
        {chosen
          .filter((e) => e.playersNeeded === 2)
          .map((e) => {
            const p = values.partners[e.id] ?? EMPTY_PARTNER;
            return (
              <Line key={e.id} label={`Partner, ${e.title}`}>
                {p.name.trim()}
                {from(p.club, p.district)}
              </Line>
            );
          })}
        <Line label="Mobile number">
          <span className="ps-num">{values.phone.trim()}</span>
          {values.whatsappOk ? ' (WhatsApp)' : ''}
        </Line>
        {values.email.trim() ? <Line label="Email">{values.email.trim()}</Line> : null}
      </dl>
      <FeeTable events={chosen} label={`Entry fees for ${plural(chosen.length, 'event', 'events')}`} />
      {hasFee && payment ? <PayDetails payment={payment} /> : null}
      {hasFee ? (
        <TextField
          uid={uid}
          name="paymentReference"
          label="Payment reference"
          optional
          inputMode="text"
          maxLength={40}
          hint="If you have paid already, type the transaction reference (for example the 12-digit UPI reference). One payment for all events is fine. Never type a card number, PIN or password."
          value={values.paymentReference}
          error={errors.paymentReference}
          onChange={(v) => set({ paymentReference: v })}
        />
      ) : null}
    </>
  );
}

export interface DoneProps {
  /** The one code for all events. */
  code: string;
  events: readonly FormEvent[];
  payment: RegistrationPayment | null;
  /** The reference typed in the form was sent with it. */
  referenceSent: boolean;
  waLink: string | null;
  shareLink: string | null;
  headingRef?: Ref<HTMLHeadingElement>;
}

export function RegistrationDone({ code, events, payment, referenceSent, waLink, shareLink, headingRef }: DoneProps) {
  const { hasFee } = feeSummary(events);
  return (
    <div className={`${panelClass} flex flex-col gap-5`} data-registration-done>
      <h2 ref={headingRef} tabIndex={-1} className="text-h3 normal-case">
        Registration received
      </h2>
      <div>
        <p className="text-small font-bold text-fg-muted">Your confirmation code</p>
        <p className="ps-num text-h2 font-extrabold" data-registration-code>
          {code}
        </p>
        <p className="mt-1">
          {events.length > 1 ? `This one code covers all ${events.length} events. ` : ''}Please keep it.
        </p>
      </div>
      <FeeTable events={events} label="Your events" />
      {hasFee && payment && !referenceSent ? <PayDetails payment={payment} /> : null}
      <p>
        Every registration is checked by hand{hasFee ? ', including the payment,' : ''} before the entry list is made. Your registration is not an entry until it is confirmed.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {waLink ? (
          <a className={`${buttonPrimary} text-center`} href={waLink} rel="noopener">
            Send us the reference on WhatsApp
          </a>
        ) : null}
        {shareLink ? (
          <a className={`${buttonQuiet} text-center`} href={shareLink} target="_blank" rel="noopener noreferrer" data-share>
            Share on WhatsApp
          </a>
        ) : null}
      </div>
    </div>
  );
}
