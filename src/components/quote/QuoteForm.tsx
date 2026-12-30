import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { PhotoPicker } from './PhotoPicker';
import { blobToBase64, type ShrunkPhoto } from '../../lib/shrinkPhoto';
import { useSearchParams } from 'react-router-dom';
import { services } from '../../data/services';
import { siteConfig } from '../../data/site';

type FieldName = 'service' | 'description' | 'name' | 'phone' | 'email' | 'city';
type Errors = Partial<Record<FieldName, string>>;
type Status = 'idle' | 'sending' | 'success';

const OTHER_TITLE = 'Other / not sure';

const STEPS = [
  { name: 'The surface', fields: ['service', 'description'] as FieldName[] },
  { name: 'Your details', fields: ['name', 'phone', 'email', 'city'] as FieldName[] },
];

const LABELS: Record<FieldName, string> = {
  service: 'Service needed',
  description: 'Tell us about the surface',
  name: 'Full name',
  phone: 'Phone number',
  email: 'Email address',
  city: 'City or town',
};

const METHODS = [
  { value: 'phone', label: 'Phone call', phrase: 'a phone call' },
  { value: 'text', label: 'Text message', phrase: 'a text message' },
  { value: 'email', label: 'Email', phrase: 'email' },
] as const;

type Method = (typeof METHODS)[number]['value'];

const val = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim();

/**
 * What the visitor has typed, kept for this tab only (sessionStorage), so it
 * survives a look at another page or a phone reloading the tab after the
 * camera. Photos are not kept. Cleared once the request is sent. startedAt
 * keeps the server's too-fast check honest when a restored form goes quickly.
 */
const DRAFT_KEY = 'asr-quote-draft';
const DRAFT_FIELDS = ['service', 'description', 'name', 'phone', 'email', 'city', 'contact'] as const;
type Draft = Partial<Record<(typeof DRAFT_FIELDS)[number], string>> & { startedAt?: number };

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    const d = raw ? (JSON.parse(raw) as unknown) : null;
    return d && typeof d === 'object' ? (d as Draft) : null;
  } catch {
    return null;
  }
}

function writeDraft(d: Draft | null) {
  try {
    if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Private mode or storage full: nothing is kept, and that's all.
  }
}

function validate(fd: FormData, fields: FieldName[]): Errors {
  const e: Errors = {};
  for (const f of fields) {
    if (f === 'service' && !val(fd, 'service')) e.service = 'Choose a service, or “Other / not sure”.';
    if (f === 'description' && !val(fd, 'description')) e.description = 'Describe the surface and what needs fixing.';
    if (f === 'name' && !val(fd, 'name')) e.name = 'Enter your name.';
    if (f === 'phone' && val(fd, 'phone').replace(/\D/g, '').length < 10)
      e.phone = 'Enter a phone number, including the area code.';
    if (f === 'city' && !val(fd, 'city')) e.city = 'Enter your city or town.';
    if (f === 'email') {
      const em = val(fd, 'email');
      if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) e.email = 'Enter an email address in the correct format, like name@example.com.';
    }
  }
  return e;
}

function serviceTitle(id: string) {
  return services.find((s) => s.id === id)?.title ?? OTHER_TITLE;
}

export function QuoteForm() {
  const uid = useId();
  const pid = (f: string) => `${uid}-${f}`;
  const [searchParams] = useSearchParams();
  const [step, setStep] = useState(1);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [serverError, setServerError] = useState('');
  const [summary, setSummary] = useState({ service: '' });
  const [done, setDone] = useState({ first: '', phrase: '' });
  const [run, setRun] = useState(0);
  const [photos, setPhotos] = useState<ShrunkPhoto[]>([]);
  const [photoResult, setPhotoResult] = useState<'none' | 'sent' | 'partial' | 'not-sent'>('none');
  const [restored, setRestored] = useState(false);
  const photoWork = useRef<Promise<unknown>[]>([]);
  // The photos as they are now. Sending waits for photos still being prepared, and
  // those arrive after send() started, so they are read from here, not from `photos`.
  const latestPhotos = useRef<ShrunkPhoto[]>([]);

  const formRef = useRef<HTMLFormElement>(null);
  const serviceRef = useRef<HTMLSelectElement>(null);
  const startedAt = useRef(0);
  const titles = useRef<Array<HTMLHeadingElement | null>>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const failRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  // Start time for the server's too-fast check; set after mount only.
  useEffect(() => {
    startedAt.current = Date.now();
  }, [run]);

  // Put back a draft from earlier in this tab (first mount only: "Send another
  // request" and "Start over" begin clean). After mount, so hydration matches.
  useEffect(() => {
    const form = formRef.current;
    const draft = run === 0 ? readDraft() : null;
    if (!form || !draft) return;
    let any = false;
    for (const f of DRAFT_FIELDS) {
      const v = draft[f];
      if (typeof v !== 'string' || v === '') continue;
      if (f === 'contact') {
        form.querySelectorAll<HTMLInputElement>('input[name="contact"]').forEach((r) => (r.checked = r.value === v));
        continue;
      }
      const el = form.elements.namedItem(f);
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        el.value = v;
        any = any || el.value !== '';
      }
    }
    if (typeof draft.startedAt === 'number' && draft.startedAt < Date.now()) startedAt.current = draft.startedAt;
    if (any) setRestored(true);
  }, [run]);

  function saveDraft() {
    const form = formRef.current;
    if (!form || status !== 'idle') return;
    const fd = new FormData(form);
    const d: Draft = { startedAt: startedAt.current };
    for (const f of DRAFT_FIELDS) {
      const v = fd.get(f);
      if (typeof v === 'string' && v.trim() !== '') d[f] = v;
    }
    writeDraft(d);
  }

  function startOver() {
    writeDraft(null);
    reset();
  }

  // ?service=<id> preselect, after mount so hydration matches the prerender.
  const asked = searchParams.get('service');
  useEffect(() => {
    if (asked && serviceRef.current && services.some((s) => s.id === asked)) {
      serviceRef.current.value = asked;
      // Applied once, then out of the address: after a reload the form keeps what
      // the customer picked since (saved with the draft), not the link's choice.
      const url = new URL(window.location.href);
      url.searchParams.delete('service');
      window.history.replaceState(window.history.state, '', url);
    }
  }, [asked, run]);

  // Focus the new step's title after moving.
  useEffect(() => {
    if (moved.current) titles.current[step - 1]?.focus();
  }, [step]);

  const errorFields = STEPS[step - 1].fields.filter((f) => errors[f]);
  useEffect(() => {
    if (errorFields.length > 0) summaryRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors]);

  useEffect(() => {
    if (serverError) failRef.current?.focus();
  }, [serverError]);

  useEffect(() => {
    if (status === 'success') doneRef.current?.focus();
  }, [status]);

  const getData = () => new FormData(formRef.current as HTMLFormElement);

  function goTo(n: number, direction: 'fwd' | 'back') {
    moved.current = true;
    setDir(direction);
    setErrors({});
    setServerError('');
    if (n === STEPS.length) setSummary({ service: serviceTitle(val(getData(), 'service')) });
    setStep(n);
  }

  function onContinue() {
    const found = validate(getData(), STEPS[step - 1].fields);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    goTo(step + 1, 'fwd');
  }

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (status === 'sending') return;
    if (step < STEPS.length) {
      onContinue();
      return;
    }
    const fd = getData();
    const found = validate(fd, [...STEPS[0].fields, ...STEPS[1].fields]);
    if (Object.keys(found).length > 0) {
      const earlier = STEPS[0].fields.some((f) => found[f]) ? 1 : 2;
      moved.current = true;
      setDir('back');
      setServerError('');
      setErrors(found);
      setStep(earlier);
      return;
    }

    const method = (val(fd, 'contact') || 'phone') as Method;
    const phrase = METHODS.find((m) => m.value === method)?.phrase ?? 'a phone call';
    const name = val(fd, 'name');
    const honeypot = String(fd.get('_gotcha') ?? '');
    const finish = () => {
      writeDraft(null);
      setDone({ first: name.split(/\s+/)[0] ?? name, phrase });
      setStatus('success');
    };
    if (honeypot.trim() !== '') {
      finish();
      return;
    }

    setServerError('');
    setStatus('sending');
    try {
      // Photos still being prepared are waited for, then sent as JPEG data.
      await Promise.allSettled(photoWork.current);
      const photoData = await Promise.all(
        latestPhotos.current.map(async (p, i) => ({ name: `photo-${i + 1}.jpg`, type: 'image/jpeg', data: await blobToBase64(p.blob) })),
      );
      const lead = {
        name,
        phone: val(fd, 'phone'),
        email: val(fd, 'email') || '',
        serviceType: serviceTitle(val(fd, 'service')),
        location: val(fd, 'city'),
        description: val(fd, 'description'),
        preferredContactMethod: method,
        _gotcha: honeypot,
        _elapsed: Date.now() - startedAt.current,
      };
      const post = (body: object) =>
        fetch('/api/submit-quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      let response = await post(photoData.length > 0 ? { ...lead, photos: photoData } : lead);
      let photosDropped = false;
      // Too large with the photos: send the request without them rather than lose it.
      if (response.status === 413 && photoData.length > 0) {
        response = await post(lead);
        photosDropped = true;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus('idle');
        setServerError(
          typeof data?.error === 'string' && data.error
            ? data.error
            : 'Something went wrong and your request was not sent.',
        );
        return;
      }
      const data = await response.json().catch(() => null);
      // Only what the server confirms counts as arrived.
      setPhotoResult(
        photoData.length === 0
          ? 'none'
          : photosDropped
            ? 'not-sent'
            : data?.photos === 'sent' || data?.photos === 'partial'
              ? data.photos
              : 'not-sent',
      );
      finish();
    } catch {
      setStatus('idle');
      setServerError('We could not send your request. Check your connection and try again.');
    }
  }

  // Step 1 has no submit button, so the browser won't submit on Enter:
  // treat Enter in a one-line field as Continue.
  function onKeyDown(ev: KeyboardEvent<HTMLFormElement>) {
    const t = ev.target as HTMLElement;
    if (ev.key !== 'Enter' || step >= STEPS.length || ev.nativeEvent.isComposing) return;
    if (t instanceof HTMLInputElement && t.type !== 'radio' && t.type !== 'checkbox') {
      ev.preventDefault();
      onContinue();
    }
  }

  function reset() {
    writeDraft(null);
    setRestored(false);
    moved.current = false;
    setStep(1);
    setDir('fwd');
    setErrors({});
    setServerError('');
    setStatus('idle');
    setPhotos([]);
    latestPhotos.current = [];
    setPhotoResult('none');
    photoWork.current = [];
    setRun((n) => n + 1);
  }

  function focusField(ev: MouseEvent<HTMLAnchorElement>, f: FieldName) {
    ev.preventDefault();
    document.getElementById(pid(f))?.focus();
  }

  const describedBy = (f: FieldName, hint?: string) =>
    [hint, errors[f] ? pid(`${f}-err`) : null].filter(Boolean).join(' ') || undefined;

  const errorText = (f: FieldName) =>
    errors[f] ? (
      <p id={pid(`${f}-err`)} className="field-err">
        <span aria-hidden="true">✕ </span>
        <span className="sr-only">Error: </span>
        {errors[f]}
      </p>
    ) : null;

  if (status === 'success') {
    return (
      <div ref={doneRef} tabIndex={-1} role="status" className="ok-panel is-new">
        <svg
          className="tick"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12l4.5 4.5L19 7" />
        </svg>
        <h2 className="mt-3 text-2xl font-semibold">Thanks, {done.first}. Your request is on its way.</h2>
        <p className="mt-2">We&rsquo;ll get back to you by {done.phrase} within one business day.</p>
        {photoResult === 'sent' ? <p className="mt-2">Your photos came with it, so we can look at the surface first.</p> : null}
        {photoResult === 'partial' ? (
          <p className="mt-2">Some of your photos didn&rsquo;t come through on our side, so we may ask you to send those another way.</p>
        ) : null}
        {photoResult === 'not-sent' ? (
          <p className="mt-2">Your photos didn&rsquo;t come through on our side, so we may ask you to send them another way.</p>
        ) : null}
        <button type="button" onClick={reset} className="btn btn-ghost mt-5 text-[var(--brand)]">
          Send another request
        </button>
      </div>
    );
  }

  const sending = status === 'sending';

  return (
    <form
      key={run}
      ref={formRef}
      method="post"
      noValidate
      onSubmit={onSubmit}
      onKeyDown={onKeyDown}
      onChange={saveDraft}
      data-dir={dir === 'back' ? 'back' : undefined}
      className="grid gap-6"
    >
      {/* Honeypot: hidden from real users. */}
      <div aria-hidden="true" className="hidden">
        <label>
          Leave this field empty
          <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      <div className="stepper-head">
        <p className="font-semibold">
          Step {step} of {STEPS.length}: {STEPS[step - 1].name}
        </p>
        <div className="progress" aria-hidden="true">
          <div className="progress-fill" data-step={step} />
        </div>
      </div>

      {restored && step === 1 ? (
        <p role="status" className="flex flex-wrap items-center gap-x-3 text-[0.95rem] text-[var(--muted)]">
          We kept what you typed earlier.
          <button type="button" className="tap font-semibold text-[var(--brand)] underline" onClick={startOver}>
            Start over
          </button>
        </p>
      ) : null}

      {errorFields.length > 0 ? (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="err-summary">
          <h2 className="text-xl font-semibold">
            {errorFields.length === 1 ? 'Check this field' : `Check these ${errorFields.length} fields`}
          </h2>
          <ul className="mt-2 list-disc pl-5">
            {errorFields.map((f) => (
              <li key={f}>
                <a href={`#${pid(f)}`} className="underline" onClick={(e) => focusField(e, f)}>
                  {LABELS[f]}: {errors[f]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {serverError ? (
        <div ref={failRef} tabIndex={-1} role="alert" className="err-summary">
          <h2 className="text-xl font-semibold">Your request was not sent</h2>
          <p className="mt-1">
            {serverError} You can try again, or call{' '}
            <a href={siteConfig.tel} className="tap underline">
              {siteConfig.phone}
            </a>
            .
          </p>
        </div>
      ) : null}

      <fieldset className="step-panel" hidden={step !== 1}>
        <legend className="sr-only">The surface</legend>
        <h2 ref={(el) => (titles.current[0] = el)} tabIndex={-1} className="step-title text-2xl font-semibold">
          The surface
        </h2>
        <div className="field">
          <label htmlFor={pid('service')} className="field-label">Service needed</label>
          {errorText('service')}
          <select
            ref={serviceRef}
            id={pid('service')}
            name="service"
            defaultValue=""
            className="input"
            aria-invalid={errors.service ? true : undefined}
            aria-describedby={describedBy('service')}
          >
            <option value="">Select a service</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>{s.title}</option>
            ))}
            <option value="other">{OTHER_TITLE}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={pid('description')} className="field-label">Tell us about the surface</label>
          <p id={pid('description-hint')} className="field-hint">
            What it is, what&rsquo;s wrong with it and roughly how big. For example: white tub, two chips near the drain.
          </p>
          {errorText('description')}
          <textarea
            id={pid('description')}
            name="description"
            rows={5}
            maxLength={5000}
            className="input"
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={describedBy('description', pid('description-hint'))}
          />
        </div>
        {__QUOTE_PHOTOS__ ? (
          <PhotoPicker
            id={pid('photos')}
            photos={photos}
            onChange={(next) => {
              latestPhotos.current = next;
              setPhotos(next);
            }}
            onWork={(job) => photoWork.current.push(job)}
          />
        ) : null}
      </fieldset>

      <fieldset className="step-panel" hidden={step !== 2}>
        <legend className="sr-only">Your details</legend>
        <h2 ref={(el) => (titles.current[1] = el)} tabIndex={-1} className="step-title text-2xl font-semibold">
          Your details
        </h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="field">
            <label htmlFor={pid('name')} className="field-label">Full name</label>
            {errorText('name')}
            <input
              id={pid('name')}
              name="name"
              autoComplete="name"
              maxLength={100}
              className="input"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy('name')}
            />
          </div>
          <div className="field">
            <label htmlFor={pid('phone')} className="field-label">Phone number</label>
            {errorText('phone')}
            <input
              id={pid('phone')}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              className="input"
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={describedBy('phone')}
            />
          </div>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="field">
            <label htmlFor={pid('email')} className="field-label">Email address (optional)</label>
            {errorText('email')}
            <input
              id={pid('email')}
              name="email"
              type="email"
              autoComplete="email"
              className="input"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={describedBy('email')}
            />
          </div>
          <div className="field">
            <label htmlFor={pid('city')} className="field-label">City or town</label>
            <p id={pid('city-hint')} className="field-hint">For example, Johnson City</p>
            {errorText('city')}
            <input
              id={pid('city')}
              name="city"
              autoComplete="address-level2"
              maxLength={120}
              className="input"
              aria-invalid={errors.city ? true : undefined}
              aria-describedby={describedBy('city', pid('city-hint'))}
            />
          </div>
        </div>
        <div className="field">
          <p className="field-label" id={pid('contact-label')}>How should we get back to you?</p>
          <div role="radiogroup" aria-labelledby={pid('contact-label')} className="mt-2 flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <label key={m.value} className="choice">
                <input type="radio" name="contact" value={m.value} defaultChecked={m.value === 'phone'} />
                {m.label}
              </label>
            ))}
          </div>
        </div>
        <div className="card-plain">
          <h3 className="text-lg font-semibold">The surface</h3>
          <dl className="mt-3 grid gap-3 text-[0.95rem]">
            <SummaryRow label="Service" value={summary.service} onChange={() => goTo(1, 'back')} />
            {photos.length > 0 ? (
              <SummaryRow
                label="Photos"
                value={photos.length === 1 ? '1 photo' : `${photos.length} photos`}
                onChange={() => goTo(1, 'back')}
              />
            ) : null}
          </dl>
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        {step > 1 ? (
          <button type="button" className="btn btn-ghost text-[var(--brand)]" onClick={() => goTo(step - 1, 'back')}>
            Back
          </button>
        ) : null}
        {/* Distinct keys: if React reused one <button> and flipped its type to
            "submit" during the Continue click, the browser would then submit the
            form straight from step 2. */}
        {step < STEPS.length ? (
          <button key="continue" type="button" className="btn btn-brand" onClick={onContinue}>
            Continue
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            className="btn btn-main"
            aria-disabled={sending ? true : undefined}
            data-busy={sending ? '' : undefined}
          >
            {sending ? (photos.length > 0 ? 'Sending your photos…' : 'Sending…') : 'Send my request'}
          </button>
        )}
      </div>
    </form>
  );
}

/** One row of the step 2 summary. A <dl> may hold only dt/dd (one div per pair), so the button sits in the dd. */
function SummaryRow({ label, value, onChange }: { label: string; value: string; onChange: () => void }) {
  return (
    <div>
      <dt className="font-semibold">{label}</dt>
      <dd className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 break-words">{value}</span>
        <button type="button" className="tap underline" onClick={onChange}>
          Change<span className="sr-only"> {label.toLowerCase()}</span>
        </button>
      </dd>
    </div>
  );
}
