/** @jsxImportSource react */
// The registration form island (D-111, D-159): 1 choose events, 2 players, 3 contact, 4 check and send, then one confirmation code for
// all events. The tournament page (/register/<tournament>/) and the one-event page (that event already ticked) use the same form.
// The rules are the shared ones (src/lib/registration/constants.ts, also run by the server); steps, fees, body and answer are
// src/lib/registration/form-logic.ts; the screens are RegistrationSteps.tsx.
// There is NO age field: a self-claimed age is never asked for or trusted (D-012). Nothing is charged here, and never a card or UPI
// credential is asked for. What is typed lives in this component only: not in the address, not in browser storage.
// The checks and the later steps (rest.ts) are downloaded on the first touch; Next waits for them.
// Accessibility: a failed Next or Send moves focus to the first box to fix (going back to its step if needed), a new step moves it to
// the step's heading, success to the confirmation heading. Before hydration the controls are disabled (a tap can never post the page).
import { useEffect, useId, useRef, useState } from 'react';
import type { ConsentText } from '../../content/consent';
import { SPAM_CHECK_OFF_TOKEN } from '../../lib/contracts/spam-check';
import type { TurnstileMode, WidgetController } from '../../lib/forms/turnstile';
import {
  LAST_STEP,
  REGISTRATION_ENDPOINT,
  REGISTRATION_HONEYPOT,
  REGISTRATION_STEPS,
  chosenEvents,
  emptyRegistrationValues,
  registrationClosed,
  registrationShareLink,
  stepOfField,
  withServerFees,
  type FormEvent,
  type RegistrationFormValues,
  type RegistrationItem,
} from '../../lib/registration/basics';
import type { RegistrationPayment } from '../../lib/registration/public/model';
import { ConsentNotice } from '../forms/ConsentNotice';
import { Honeypot } from '../forms/Honeypot';
import { StepIndicator } from '../forms/StepIndicator';
import { TurnstileWidget } from '../forms/TurnstileWidget';
import { buttonPrimary, buttonQuiet, errorClass, fieldWrapClass, panelClass, stackClass } from '../forms/styles';
import { EventsStep, FieldError, RegistrationClosed } from './RegistrationStart';

type Rest = typeof import('./rest');

export interface RegistrationFormProps {
  tournamentName: string;
  /** Every event of the tournament that takes registrations. */
  events: FormEvent[];
  /** The event of the one-event page, already ticked; null on the tournament page. */
  preselected: string | null;
  payment: RegistrationPayment | null;
  /** The form closes by itself after this India calendar day (the server decides), or null. */
  lastDay: string | null;
  /** The page's full address, for the share button. */
  pageUrl: string;
  notice: ConsentText;
  privacyHref: string;
  turnstileMode: TurnstileMode;
  turnstileSiteKey: string | null;
}

type FocusTarget = { on: 'heading' | 'problem' | 'done' } | { on: 'field'; key: string };

const FIX_TEXT = 'Some details need fixing. Please check the highlighted boxes.';

export default function RegistrationForm({ tournamentName, events, preselected, payment, lastDay, pageUrl, notice, privacyHref, turnstileMode, turnstileSiteKey }: RegistrationFormProps) {
  const uid = useId();
  const [ready, setReady] = useState(false);
  const [closed, setClosed] = useState(false);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<RegistrationFormValues>(() => emptyRegistrationValues(preselected ?? (events.length === 1 ? events[0]!.id : null)));
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ message: string; waLink: string | null; correlationId: string | null } | null>(null);
  const [done, setDone] = useState<{ ref: string; items: RegistrationItem[]; waLink: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(false);
  // where the focus goes once React has drawn the change (a new object each time, so the same target can be asked for twice)
  const [focus, setFocus] = useState<FocusTarget | null>(null);
  const [rest, setRest] = useState<Rest | null>(null);
  const restRef = useRef<Promise<Rest> | null>(null);
  const keyRef = useRef<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const controllerRef = useRef<WidgetController | null>(null);
  const waiting = useRef(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const problemRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    setClosed(registrationClosed(lastDay, new Date()));
    setReady(true);
  }, [lastDay]);
  useEffect(() => {
    if (!focus) return;
    if (focus.on === 'field') {
      // the first control of a server error without a box of its own is the step heading
      const el = [...(formRef.current?.querySelectorAll<HTMLElement>('[data-field]') ?? [])].find((x) => x.dataset.field === focus.key);
      (el ?? headingRef.current)?.focus();
    } else {
      (focus.on === 'done' ? doneRef : focus.on === 'problem' ? problemRef : headingRef).current?.focus();
    }
  }, [focus]);

  /** The one download of the checks and later steps; a failed one is forgotten, so the next tap tries again. */
  const loadRest = (): Promise<Rest> => {
    if (!restRef.current) {
      restRef.current = import('./rest');
      restRef.current.then(setRest, () => (restRef.current = null));
    }
    return restRef.current;
  };
  const touch = () => {
    void loadRest().catch(() => undefined);
    if (!started) setStarted(true);
    if (startedAt.current === null) startedAt.current = Date.now();
  };
  const set = (change: Partial<RegistrationFormValues>) => setValues((v) => ({ ...v, ...change }));

  /** Shows the errors of the first step that has any, and moves there. */
  const showErrors = (messages: Record<string, string>, text: string) => {
    const first = Object.keys(messages)[0];
    setErrors(messages);
    setStatus(text);
    if (first === undefined) return;
    setStep(stepOfField(first));
    setFocus({ on: 'field', key: first });
  };
  const goTo = (n: number) => {
    setErrors({});
    setStatus(null);
    setProblem(null);
    setStep(n);
    setFocus({ on: 'heading' });
  };

  const send = async (r: Rest) => {
    setProblem(null);
    const token = turnstileMode === 'off' ? SPAM_CHECK_OFF_TOKEN : (controllerRef.current?.token() ?? '');
    keyRef.current ??= globalThis.crypto.randomUUID();
    const built = r.buildRegistrationBody({
      events,
      values,
      consent: { id: notice.id, version: notice.version },
      idempotencyKey: keyRef.current,
      token,
      honeypot,
      elapsedMs: startedAt.current === null ? 0 : Date.now() - startedAt.current,
    });
    if (!built.ok) return showErrors(r.fieldMessages(built.fieldErrors), FIX_TEXT);
    setErrors({});
    if (turnstileMode === 'widget' && token === '') {
      setStatus('Please complete the spam check first.');
      boxRef.current?.focus();
      return;
    }
    setBusy(true);
    setStatus('Sending...');
    let answer;
    try {
      const res = await fetch(REGISTRATION_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(built.body) });
      const body: unknown = await res.json().catch(() => null);
      answer = r.readRegistrationAnswer(res.status, body, Object.fromEntries(chosenEvents(events, values).map((e) => [e.id.toLowerCase(), e.title])));
    } catch {
      setBusy(false);
      setStatus(null);
      setProblem({ message: 'The registration could not be sent. Please check your internet connection and try again.', waLink: null, correlationId: null });
      setFocus({ on: 'problem' });
      return; // the token was not used: keep it and the same key
    }
    setBusy(false);
    startedAt.current = Date.now();
    if (answer.kind === 'done') {
      setStatus(null);
      setDone({ ref: answer.ref, items: answer.items, waLink: answer.waLink });
      setFocus({ on: 'done' });
      return;
    }
    if (answer.resetCheck) controllerRef.current?.reset();
    if (answer.kind === 'fields') return showErrors(answer.fieldErrors, answer.message);
    if (answer.newKey) keyRef.current = null;
    setStatus(null);
    setProblem({ message: answer.message, waLink: answer.waLink, correlationId: answer.correlationId });
    setFocus({ on: 'problem' });
  };

  const next = async () => {
    let r: Rest;
    try {
      r = await loadRest();
    } catch {
      setProblem({ message: 'The next step could not be loaded. Please check your internet connection and try again, or reload the page.', waLink: null, correlationId: null });
      setFocus({ on: 'problem' });
      return;
    }
    setRest(r); // import() returns the same module each time: drawn together with the new step
    if (step === LAST_STEP) return send(r);
    const wrong = r.stepErrors(events, values, step);
    if (Object.keys(wrong).length > 0) return showErrors(r.fieldMessages(wrong), FIX_TEXT);
    goTo(step + 1);
  };
  const onSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (busy || waiting.current) return; // a second tap while the next step is still loading does nothing
    touch();
    waiting.current = true;
    void next().finally(() => (waiting.current = false));
  };

  if (done && rest) {
    const mine = withServerFees(chosenEvents(events, values), done.items);
    return (
      <rest.RegistrationDone
        code={done.ref}
        events={mine}
        payment={payment}
        referenceSent={values.paymentReference.trim() !== ''}
        waLink={done.waLink}
        shareLink={registrationShareLink(tournamentName, mine, pageUrl)}
        headingRef={doneRef}
      />
    );
  }
  if (closed) return <RegistrationClosed tournamentName={tournamentName} />;

  const props = { uid, events, values, errors, set };
  return (
    <form ref={formRef} method="post" className={`${panelClass} ${stackClass}`} noValidate onSubmit={onSubmit} onFocus={touch} onPointerDown={touch} aria-label={`Register for ${tournamentName}`}>
      {/* disabled until the island has hydrated, like LeadForm: nothing can be typed or sent before the checks are in place */}
      <fieldset role="none" disabled={!ready} className={`m-0 min-w-0 border-0 p-0 ${stackClass}`}>
        {!ready ? <p className="ps-loading text-small text-fg-muted">Loading the form...</p> : null}
        <div className="flex flex-col gap-3">
          <StepIndicator current={step} titles={REGISTRATION_STEPS} />
          <h2 ref={headingRef} tabIndex={-1} className="scroll-mt-28 text-h3 font-bold normal-case">
            {REGISTRATION_STEPS[step]}
          </h2>
        </div>

        {step === 0 || !rest ? <EventsStep {...props} /> : step === 1 ? <rest.PlayersStep {...props} /> : step === 2 ? <rest.ContactStep {...props} /> : <rest.CheckStep {...props} payment={payment} />}

        {step === LAST_STEP ? (
          <>
            <ConsentNotice notice={notice} privacyHref={privacyHref} />
            <div className={fieldWrapClass}>
              <label className="ps-tick">
                <input
                  type="checkbox"
                  data-field="consent"
                  checked={values.consent}
                  aria-invalid={errors.consent ? true : undefined}
                  aria-describedby={errors.consent ? `${uid}-consent-err` : undefined}
                  onChange={(ev) => set({ consent: ev.target.checked })}
                />
                <span>I have read the notice above and agree.</span>
              </label>
              <FieldError id={`${uid}-consent-err`} text={errors.consent} />
            </div>
            <TurnstileWidget mode={turnstileMode} siteKey={turnstileSiteKey} started={started} controllerRef={controllerRef} boxRef={boxRef} onSolved={() => setStatus(null)} />
          </>
        ) : null}
        <Honeypot name={REGISTRATION_HONEYPOT} value={honeypot} onChange={(_n, v) => setHoneypot(v)} />

        <p role="status" aria-live="polite" className="-my-3 text-small font-semibold text-fg">
          {status ?? ''}
        </p>
        {problem ? (
          <div ref={problemRef} role="alert" tabIndex={-1} className={errorClass}>
            <span>
              {problem.message}
              {problem.correlationId ? ` (code ${problem.correlationId})` : ''}{' '}
              {problem.waLink ? (
                <a href={problem.waLink} rel="noopener">
                  Message us on WhatsApp
                </a>
              ) : null}
            </span>
          </div>
        ) : null}

        <div className={`flex flex-col-reverse gap-3 sm:flex-row ${step > 0 ? 'sm:justify-between' : 'sm:justify-end'}`}>
          {step > 0 ? (
            <button type="button" className={`${buttonQuiet} w-full sm:w-auto`} disabled={busy} onClick={() => goTo(step - 1)}>
              Back
            </button>
          ) : null}
          <button type="submit" className={`${buttonPrimary} w-full sm:w-auto`} disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Sending...' : step === LAST_STEP ? 'Send registration' : `Next: ${REGISTRATION_STEPS[step + 1]}`}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
