/** @jsxImportSource react */
// The parts of the registration form that are on the page from the start: the first step, an error line and "closed". The other screens
// (RegistrationSteps.tsx) arrive with the first touch, together with the checks.
import { REGISTRATION_LIMITS, feeText, type FormEvent, type RegistrationFormValues } from '../../lib/registration/basics';
import { errorClass, labelClass, panelClass } from '../forms/styles';

export interface StepProps {
  /** Prefix of every element id (useId of the form). */
  uid: string;
  events: readonly FormEvent[];
  values: RegistrationFormValues;
  errors: Readonly<Record<string, string>>;
  set: (change: Partial<RegistrationFormValues>) => void;
}

export const boxId = (uid: string, name: string) => `${uid}-${name}`;

export function FieldError({ id, text }: { id: string; text: string | undefined }) {
  return text ? (
    <p id={id} className={errorClass}>
      {text}
    </p>
  ) : null;
}

export function EventsStep({ uid, events, values, errors, set }: StepProps) {
  const error = errors.events;
  const errId = boxId(uid, 'events-err');
  const toggle = (id: string, on: boolean) => set({ events: on ? [...values.events, id] : values.events.filter((x) => x !== id) });
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" aria-describedby={error ? errId : undefined}>
      <legend className={`${labelClass} mb-3 p-0`}>
        {events.length === 1 ? 'The event' : `Tick one or more events${events.length > REGISTRATION_LIMITS.events.max ? `, up to ${REGISTRATION_LIMITS.events.max}` : ''}`}
      </legend>
      {events.map((e, i) => (
        <label key={e.id} className="ps-tick">
          <input type="checkbox" data-field={i === 0 ? 'events' : undefined} data-event={e.id} checked={values.events.includes(e.id)} aria-invalid={error ? true : undefined} onChange={(ev) => toggle(e.id, ev.target.checked)} />
          <span className="flex min-w-0 flex-col">
            <strong>{e.title}</strong>
            <span className="text-small">
              {e.playersNeeded === 2 ? 'Doubles: you and a partner' : 'Singles: one player'}. Entry fee: <span className="ps-num">{feeText(e.feePaise)}</span>
            </span>
          </span>
        </label>
      ))}
      <FieldError id={errId} text={error} />
    </fieldset>
  );
}

export function RegistrationClosed({ tournamentName }: { tournamentName: string }) {
  return (
    <div className={panelClass} data-registration-closed>
      <h2 className="text-h3 normal-case">Registration has closed</h2>
      <p className="mt-3">The last day to register for {tournamentName} has passed.</p>
    </div>
  );
}
