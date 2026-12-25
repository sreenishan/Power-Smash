// Website > Services and charges (D-173): the five coverage services (name, summary, "what you receive" lines) and the coverage charges
// (the one-day charge as a rupee range, what it depends on, and the travel, food and estimate notes). Money is typed in rupees and kept as
// integer paise (D-020); nothing is filled in for the owner, and travel and food are notes, never amounts. Each part can go back to the
// website's default wording (stored as "not saved", so the default shows again). A save updates this screen from the answer instead of
// reloading it, so unsaved changes in the other form stay where they are.
import { useState } from 'react';
import type { SiteContentAdminView } from '../../../lib/admin/site-content/types';
import { validateServices, type PricingEditInput, type ServiceEditInput } from '../../../lib/site-content/rules';
import { SITE_CONTENT_LIMITS } from '../../../lib/site-content/types';
import { Button, Confirm, Field, TextInput, cardCls, inputCls, useAdmin, useBusy } from '../../ui';
import { chargeText, newKey, pricingFormOf, pricingInputOf, REASONS, savedText, serviceFormsOf, servicesInputOf, type PricingForm as PricingFields, type ServiceForm } from './logic';
import { FieldError, Loaded, refusalOf, SavedBadge, useResult } from './shared';

const L = SITE_CONTENT_LIMITS;

export function ServicesTab() {
  const { client } = useAdmin();
  const result = useResult(() => client.getSiteContent());
  return <Loaded result={result}>{(c) => <ServicesAndCharges initial={c} />}</Loaded>;
}

/** Both forms for loaded data (exported for the server-render test). */
export function ServicesAndCharges({ initial }: { initial: SiteContentAdminView }) {
  const [view, setView] = useState(initial);
  return (
    <div className="flex flex-col gap-6">
      <ServicesForm view={view} onSaved={setView} />
      <PricingForm view={view} onSaved={setView} />
    </div>
  );
}

/** The save of one part and its outcome (shared by the two forms below). Answers the saved content, or null when it was refused. */
function usePartSave(onSaved: (view: SiteContentAdminView) => void) {
  const { client, actor, notify, check } = useAdmin();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formText, setFormText] = useState<string | null>(null);
  const [busy, run] = useBusy();
  const save = async (input: { services?: ServiceEditInput[] | null; pricing?: PricingEditInput | null }, reason: string): Promise<SiteContentAdminView | null> => {
    const res = await run(() => client.saveSiteContent(actor, { ...input, reason }));
    if (!res) return null;
    if (res.ok) {
      setErrors({});
      setFormText(null);
      notify(savedText(res.data.fields.length > 0));
      onSaved(res.data.content);
      return res.data.content;
    }
    const refused = refusalOf(res.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    if (refused.text === null) check(res);
    return null;
  };
  /** Shows the result of the check in the browser; true when it passed. */
  const showCheck = (v: { ok: true } | { ok: false; errors: Record<string, string> }): boolean => {
    const refused = refusalOf(v.ok ? undefined : v.errors);
    setErrors(refused.fields);
    setFormText(refused.text);
    return v.ok;
  };
  return { errors, setErrors, formText, busy, save, showCheck };
}

// ----------------------------------------------------------------------------- the five services

function ServicesForm({ view, onSaved }: { view: SiteContentAdminView; onSaved: (v: SiteContentAdminView) => void }) {
  const [forms, setForms] = useState<ServiceForm[]>(() => serviceFormsOf(view.services));
  const [asking, setAsking] = useState<'save' | 'reset' | null>(null);
  const part = usePartSave(onSaved);
  const err = (k: string) => <FieldError text={part.errors[k]} />;

  const setService = (i: number, patch: Partial<ServiceForm>) => setForms((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  // line errors are keyed by position: adding or removing a line of a service drops that service's line errors
  const clearLineErrors = (i: number) => part.setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`services.${i}.receives`))));
  const setLine = (i: number, key: number, text: string) =>
    setForms((fs) => fs.map((f, j) => (j === i ? { ...f, receives: f.receives.map((r) => (r.key === key ? { ...r, text } : r)) } : f)));
  const addLine = (i: number) => {
    clearLineErrors(i);
    setForms((fs) => fs.map((f, j) => (j === i ? { ...f, receives: [...f.receives, { key: newKey(), text: '' }] } : f)));
  };
  const removeLine = (i: number, key: number) => {
    clearLineErrors(i);
    setForms((fs) => fs.map((f, j) => (j === i ? { ...f, receives: f.receives.filter((r) => r.key !== key) } : f)));
  };
  const submit = async (input: ServiceEditInput[] | null) => {
    const saved = await part.save({ services: input }, input === null ? REASONS.servicesReset : REASONS.services);
    setAsking(null);
    // the form shows what is stored now: the cleaned wording, or the default wording after a reset
    if (saved) setForms(serviceFormsOf(saved.services));
  };

  return (
    <form className={cardCls} aria-labelledby="ws-services-h" noValidate onSubmit={(e) => { e.preventDefault(); if (part.showCheck(validateServices(servicesInputOf(forms)))) setAsking('save'); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ws-services-h" className="text-body font-bold">The five services</h2>
        <SavedBadge saved={view.saved.services} />
      </div>
      <p className="mt-1 text-small text-fg-muted">Shown on the website in this order. Say what the organiser receives; do not promise equipment, delivery times or anything you have not confirmed.</p>
      <ol className="mt-3 flex flex-col gap-5">
        {forms.map((f, i) => (
          <li key={f.key} className="flex flex-col gap-3 border-t border-line pt-3">
            <p className="text-small font-bold">Service {i + 1}</p>
            <Field label={`Service ${i + 1}: name`} htmlFor={`ws-s-t-${i}`}>
              <TextInput id={`ws-s-t-${i}`} value={f.title} onChange={(v) => setService(i, { title: v })} maxLength={L.serviceTitle + 20} />
            </Field>
            {err(`services.${i}.title`)}
            <Field label={`Service ${i + 1}: what it is (one or two sentences)`} htmlFor={`ws-s-s-${i}`}>
              <textarea id={`ws-s-s-${i}`} className={inputCls} rows={3} maxLength={L.serviceSummary + 50} value={f.summary} onChange={(e) => setService(i, { summary: e.target.value })} />
            </Field>
            {err(`services.${i}.summary`)}
            <fieldset className="flex min-w-0 flex-col gap-2">
              <legend className="text-small font-semibold text-heading">Service {i + 1}: what the organiser receives (1 to {L.receivesLines} lines)</legend>
              {f.receives.map((r, j) => (
                <div key={r.key} className="flex flex-col gap-1">
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Field label={`Line ${j + 1}`} htmlFor={`ws-s-r-${i}-${r.key}`}>
                        <TextInput id={`ws-s-r-${i}-${r.key}`} value={r.text} onChange={(v) => setLine(i, r.key, v)} maxLength={L.receivesLine + 20} />
                      </Field>
                    </div>
                    <Button small onClick={() => removeLine(i, r.key)} disabled={f.receives.length <= 1}>Remove</Button>
                  </div>
                  {err(`services.${i}.receives.${j}`)}
                </div>
              ))}
              {err(`services.${i}.receives`)}
              {f.receives.length < L.receivesLines ? <div><Button small onClick={() => addLine(i)}>Add a line</Button></div> : null}
            </fieldset>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-col gap-3">
        {err('services.form')}
        <FieldError text={part.formText} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">Review and save the services</Button>
          {view.saved.services ? <Button onClick={() => setAsking('reset')}>Go back to the website&apos;s default wording</Button> : null}
        </div>
      </div>
      {asking === 'save' ? (
        <Confirm
          title="Save the five services?"
          body="Your wording replaces the website's own. It shows on the site only once the website content switch is on."
          confirmLabel="Save"
          busy={part.busy}
          onConfirm={() => void submit(servicesInputOf(forms))}
          onCancel={() => setAsking(null)}
        />
      ) : null}
      {asking === 'reset' ? (
        <Confirm
          title="Go back to the website's default wording for the services?"
          body="Your saved wording for the five services is removed, and the website's own wording is used again."
          confirmLabel="Use the default wording"
          busy={part.busy}
          onConfirm={() => void submit(null)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </form>
  );
}

// ----------------------------------------------------------------------------- the coverage charges

function PricingForm({ view, onSaved }: { view: SiteContentAdminView; onSaved: (v: SiteContentAdminView) => void }) {
  const [f, setF] = useState<PricingFields>(() => pricingFormOf(view.pricing));
  const [asking, setAsking] = useState<{ kind: 'save'; value: PricingEditInput } | { kind: 'reset' } | null>(null);
  const part = usePartSave(onSaved);
  const err = (k: string) => <FieldError text={part.errors[k]} />;
  const set = (patch: Partial<PricingFields>) => setF((x) => ({ ...x, ...patch }));
  const review = () => {
    const v = pricingInputOf(f);
    if (part.showCheck(v) && v.ok) setAsking({ kind: 'save', value: v.value });
  };
  const submit = async (value: PricingEditInput | null) => {
    const saved = await part.save({ pricing: value }, value === null ? REASONS.pricingReset : REASONS.pricing);
    setAsking(null);
    if (saved) setF(pricingFormOf(saved.pricing));
  };
  const note = (key: 'dayChargeBasis' | 'travelNote' | 'foodNote', label: string, hint: string) => (
    <>
      <Field label={label} htmlFor={`ws-p-${key}`} hint={hint}>
        <TextInput id={`ws-p-${key}`} value={f[key]} onChange={(v) => set({ [key]: v })} maxLength={L.pricingNote + 20} />
      </Field>
      {err(`pricing.${key}`)}
    </>
  );

  return (
    <form className={cardCls} aria-labelledby="ws-pricing-h" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="ws-pricing-h" className="text-body font-bold">Coverage charges</h2>
        <SavedBadge saved={view.saved.pricing} />
      </div>
      <p className="mt-1 text-small text-fg-muted">The one-day charge is shown as a range. Travel and food are charged separately: write how, never an amount you have not decided.</p>
      <div className="mt-3 flex flex-col gap-3">
        <Field label="One-day charge from (rupees)" htmlFor="ws-p-min" hint="For example 2,000.">
          <TextInput id="ws-p-min" value={f.minRupees} onChange={(v) => set({ minRupees: v })} inputMode="numeric" maxLength={20} />
        </Field>
        {err('pricing.dayChargeMinPaise')}
        <Field label="One-day charge to (rupees)" htmlFor="ws-p-max" hint="For example 2,500. For one fixed charge, type the same amount in both boxes.">
          <TextInput id="ws-p-max" value={f.maxRupees} onChange={(v) => set({ maxRupees: v })} inputMode="numeric" maxLength={20} />
        </Field>
        {err('pricing.dayChargeMaxPaise')}
        {note('dayChargeBasis', 'What the charge depends on', 'For example: depending on the distance.')}
        {note('travelNote', 'Travel allowance', 'For example: Charged separately.')}
        {note('foodNote', 'Food allowance', 'For example: Charged separately.')}
        <Field label="The note under the charges" htmlFor="ws-p-estimateNote" hint="For example: the final estimate is confirmed after you talk about the place, the dates and the coverage.">
          <textarea id="ws-p-estimateNote" className={inputCls} rows={3} maxLength={L.pricingNote + 50} value={f.estimateNote} onChange={(e) => set({ estimateNote: e.target.value })} />
        </Field>
        {err('pricing.estimateNote')}
        <FieldError text={part.formText} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">Review and save the charges</Button>
          {view.saved.pricing ? <Button onClick={() => setAsking({ kind: 'reset' })}>Go back to the website&apos;s default charges</Button> : null}
        </div>
      </div>
      {asking?.kind === 'save' ? (
        <Confirm
          title="Save the coverage charges?"
          body={
            <>
              <p>One-day charge: {chargeText(asking.value)}, {asking.value.dayChargeBasis}.</p>
              <p>Travel allowance: {asking.value.travelNote}</p>
              <p>Food allowance: {asking.value.foodNote}</p>
              <p className="mt-1">It shows on the site only once the website content switch is on.</p>
            </>
          }
          confirmLabel="Save"
          busy={part.busy}
          onConfirm={() => void submit(asking.value)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
      {asking?.kind === 'reset' ? (
        <Confirm
          title="Go back to the website's default charges?"
          body="Your saved charges and notes are removed, and the charges written into the website are used again."
          confirmLabel="Use the default charges"
          busy={part.busy}
          onConfirm={() => void submit(null)}
          onCancel={() => setAsking(null)}
        />
      ) : null}
    </form>
  );
}
