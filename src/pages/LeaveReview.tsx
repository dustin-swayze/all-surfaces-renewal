import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { OwnerNote } from '../components/site/OwnerNote';
import { PageIntro } from '../components/site/PageIntro';
import { StarRatingInput } from '../components/StarRatingInput';
import { OWNER_FACTS } from '../data/owner-facts';
import { siteConfig } from '../data/site';

type Status = 'idle' | 'sending' | 'success';
type FieldName = 'name' | 'rating' | 'text' | 'email';
type Errors = Partial<Record<FieldName, string>>;

const ORDER: FieldName[] = ['name', 'rating', 'text', 'email'];
const LABELS: Record<FieldName, string> = {
  name: 'Your name',
  rating: 'Your rating',
  text: 'Your review',
  email: 'Email address',
};
const PROJECT_TYPES = [
  { value: 'Bathtub', label: 'Bathtub' },
  { value: 'Countertop', label: 'Countertop' },
  { value: 'Sink', label: 'Sink' },
  { value: 'Bathroom', label: 'Bathroom' },
  { value: 'Repair', label: 'Chip or crack repair' },
  { value: 'Other', label: 'Other' },
];

export function LeaveReview() {
  const uid = useId();
  const pid = (f: string) => `${uid}-${f}`;
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>('idle');
  const [serverError, setServerError] = useState('');
  const [run, setRun] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const startedAt = useRef(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const failRef = useRef<HTMLDivElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    startedAt.current = Date.now();
    // A star tapped or words typed before the page's scripts arrived are on the form
    // already; the rating and the review live in state, so take them from there.
    const form = formRef.current;
    const typed = form?.querySelector<HTMLTextAreaElement>('textarea[name="text"]')?.value;
    const star = form?.querySelector<HTMLInputElement>('input[name="rating"]:checked')?.value;
    if (typed) setText(typed);
    if (star) setRating(Number(star));
  }, [run]);

  const errorFields = ORDER.filter((f) => errors[f]);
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

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (status === 'sending') return;
    const fd = new FormData(formRef.current as HTMLFormElement);
    const get = (k: string) => String(fd.get(k) ?? '').trim();
    const found: Errors = {};
    if (!get('customer_name')) found.name = 'Enter your name.';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) found.rating = 'Choose a rating from 1 to 5 stars.';
    if (get('text').length < 10) found.text = 'Write at least 10 characters.';
    const em = get('email');
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em))
      found.email = 'Enter an email address in the correct format, like name@example.com.';
    setServerError('');
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    const honeypot = String(fd.get('_gotcha') ?? '');
    if (honeypot.trim() !== '') {
      setStatus('success');
      return;
    }

    setStatus('sending');
    try {
      const response = await fetch('/api/submit-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: get('customer_name'),
          rating,
          text: get('text'),
          email: em,
          project_type: String(fd.get('project_type') ?? ''),
          _gotcha: honeypot,
          _elapsed: Date.now() - startedAt.current,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setStatus('idle');
        setServerError(
          typeof data?.error === 'string' && data.error
            ? data.error
            : 'Something went wrong and your review was not sent.',
        );
        return;
      }
      setStatus('success');
    } catch {
      setStatus('idle');
      setServerError('We could not send your review. Check your connection and try again.');
    }
  }

  function another() {
    setRating(0);
    setText('');
    setErrors({});
    setServerError('');
    setStatus('idle');
    setRun((n) => n + 1);
  }

  function focusField(ev: MouseEvent<HTMLAnchorElement>, f: FieldName) {
    ev.preventDefault();
    const target =
      f === 'rating'
        ? formRef.current?.querySelector<HTMLElement>('input[name="rating"]:checked, input[name="rating"]')
        : document.getElementById(pid(f));
    target?.focus();
  }

  const errorText = (f: FieldName) =>
    errors[f] ? (
      <p id={pid(`${f}-err`)} className="field-err">
        <span aria-hidden="true">✕ </span>
        <span className="sr-only">Error: </span>
        {errors[f]}
      </p>
    ) : null;
  const describedBy = (f: FieldName, hint?: string) =>
    [hint, errors[f] ? pid(`${f}-err`) : null].filter(Boolean).join(' ') || undefined;

  const sending = status === 'sending';

  return (
    <>
      <PageIntro
        title={
          <>
            Tell us <span className="hl">how we did</span>
          </>
        }
        lead="Were we great? We’d love to hear about it. Reviews help other folks decide whether we’re the right fit for their project."
      />

      <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-20 lg:grid-cols-[minmax(0,42rem)_minmax(0,18rem)] lg:justify-between">
        <div className="min-w-0">
        {status === 'success' ? (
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
            <h2 className="mt-3 text-2xl font-semibold">Thanks, we got it.</h2>
            <p className="mt-2">
              Your review has been submitted. We read every review before publishing, so it will appear on the site
              within a business day or two.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/" className="btn btn-brand">
                Back to home
              </Link>
              <button type="button" onClick={another} className="btn btn-ghost text-[var(--brand)]">
                Submit another
              </button>
            </div>
          </div>
        ) : (
          <form key={run} ref={formRef} method="post" noValidate onSubmit={onSubmit} className="grid gap-6">
            <noscript>
              <p className="card-plain">
                The form needs JavaScript. You can also email your review to {siteConfig.email}.
              </p>
            </noscript>
            <div aria-hidden="true" className="hidden">
              <label>
                Leave this field empty
                <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" defaultValue="" />
              </label>
            </div>

            <p className="text-[0.95rem] text-[var(--muted)]">All fields are required unless marked optional.</p>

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
                <h2 className="text-xl font-semibold">Your review was not sent</h2>
                <p className="mt-1">
                  {serverError} You can try again, or call{' '}
                  <a href={siteConfig.tel} className="tap underline">
                    {siteConfig.phone}
                  </a>
                  .
                </p>
              </div>
            ) : null}

            <div className="field">
              <label htmlFor={pid('name')} className="field-label">Your name</label>
              <p id={pid('name-hint')} className="field-hint">
                First name and last initial is fine, for example “Sarah M.”, or your full name if you prefer.
              </p>
              {errorText('name')}
              <input
                id={pid('name')}
                name="customer_name"
                autoComplete="name"
                maxLength={80}
                className="input"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={describedBy('name', pid('name-hint'))}
              />
            </div>

            <div className="field">
              {errorText('rating')}
              <StarRatingInput
                value={rating}
                onChange={setRating}
                aria-invalid={!!errors.rating}
                aria-describedby={errors.rating ? pid('rating-err') : undefined}
              />
            </div>

            <div className="field">
              <label htmlFor={pid('text')} className="field-label">Your review</label>
              <p id={pid('text-hint')} className="field-hint">
                What did we do, and how was the experience? Add any details a future customer would want to know.
              </p>
              {errorText('text')}
              <textarea
                id={pid('text')}
                name="text"
                rows={6}
                maxLength={2000}
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="input"
                aria-invalid={errors.text ? true : undefined}
                aria-describedby={describedBy('text', `${pid('text-hint')} ${pid('text-count')}`)}
              />
              <p id={pid('text-count')} className="field-hint">
                {text.length} of 2000 characters
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div className="field">
                <label htmlFor={pid('email')} className="field-label">Email address (optional)</label>
                <p id={pid('email-hint')} className="field-hint">
                  Only used to follow up if needed. Never shown publicly.
                </p>
                {errorText('email')}
                <input
                  id={pid('email')}
                  name="email"
                  type="email"
                  autoComplete="email"
                  className="input"
                  aria-invalid={errors.email ? true : undefined}
                  aria-describedby={describedBy('email', pid('email-hint'))}
                />
              </div>
              <div className="field">
                <label htmlFor={pid('project')} className="field-label">Project type (optional)</label>
                <select id={pid('project')} name="project_type" defaultValue="" className="input">
                  <option value="">Select a project type</option>
                  {PROJECT_TYPES.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3">
              <div>
                <button type="submit" className="btn btn-main" aria-disabled={sending ? true : undefined}>
                  {sending ? 'Sending…' : 'Submit my review'}
                </button>
              </div>
              <p className="text-sm text-[var(--muted)]">
                Reviews are read before being published. Most appear within 1–2 business days.
              </p>
            </div>
          </form>
        )}
        </div>

        {OWNER_FACTS.googleReviewsUrl ? (
          <aside aria-labelledby="google-h" className="card-plain self-start">
            <h2 id="google-h" className="text-xl">
              Prefer Google?
            </h2>
            <p className="mt-2 text-[0.95rem] text-[var(--muted)]">
              A review there helps neighbors find us when they search.
            </p>
            <a href={OWNER_FACTS.googleReviewsUrl} className="tap mt-1 font-semibold text-[var(--brand)] underline" rel="noreferrer">
              Leave a review on Google
            </a>
          </aside>
        ) : (
          <OwnerNote fact="googleReviewsUrl" className="placeholder placeholder-sm self-start" />
        )}
      </div>
    </>
  );
}
