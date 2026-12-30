import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { BeforeAfter, fitFrame } from '../components/motion/BeforeAfter';
import { JobCard } from '../components/gallery/JobCard';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { altFor, CATEGORY_LABELS } from '../data/galleryItems';
import { useGalleryItems } from '../hooks/useGalleryItems';
import { useHydrating } from '../lib/hydration';
import { imgAttrs } from '../lib/images';
import { jobPath } from '../lib/jobs';
import type { GalleryCategory, GalleryItem } from '../types';

type Filter = 'all' | GalleryCategory;
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const CATEGORY_ORDER: GalleryCategory[] = ['bathtub', 'bathroom', 'countertop', 'sink', 'repair', 'other'];
const LIGHTBOX_SIZES = '(min-width: 1024px) 700px, 94vw';
/** Jobs shown at first, and added by each "Show more jobs". */
const PAGE = 24;
/** Enough whole pages to show the first `n` jobs. */
const pagesFor = (n: number) => Math.max(PAGE, Math.ceil(n / PAGE) * PAGE);

/** Frame proportions for the original photos (known sizes); dashboard photos size themselves on load. */
function aspectFor(url: string): string {
  const { width, height } = imgAttrs(url, '');
  if (!width || !height) return 'aspect-[4/5]';
  if (width === height) return 'aspect-square';
  return width > height ? 'aspect-[4/3]' : 'aspect-[3/4]';
}

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

/** View Transitions only when supported and the visitor hasn't asked for less motion. */
function viewTransition(): ViewTransitionDoc['startViewTransition'] | null {
  const doc = document as ViewTransitionDoc;
  if (typeof doc.startViewTransition !== 'function') return null;
  if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return null;
  return doc.startViewTransition.bind(doc);
}

/**
 * Keep the filter and the open job in the address (?type=sink, ?job=<id>) so
 * either can be linked to or texted. history.replaceState, not the router:
 * a router "replace" would count as a navigation, and the layout scrolls to
 * the top on those. The router's own history state is kept as it is.
 */
function setUrl(change: { type?: string | null; job?: string | null; show?: string | null }) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) continue;
    if (value === null || value === 'all') url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
}

/**
 * The filter and how many jobs are shown, from the address (?type=sink&show=48).
 * An unknown type is ignored, and a job named by ?job= is always among those shown.
 */
function fromUrl(items: GalleryItem[]): { filter: Filter; limit: number; jobId: string | null; wantsJob: boolean } {
  const params = new URLSearchParams(window.location.search);
  const type = params.get('type');
  let filter: Filter = type && items.some((j) => j.category === type) ? (type as Filter) : 'all';
  const wanted = params.get('job');
  const job = wanted ? items.find((j) => j.id === wanted) : undefined;
  if (job && filter !== 'all' && job.category !== filter) filter = 'all';
  const list = filter === 'all' ? items : items.filter((j) => j.category === filter);
  const show = Number(params.get('show'));
  let limit = Number.isInteger(show) && show > PAGE ? pagesFor(show) : PAGE;
  if (job) limit = Math.max(limit, pagesFor(list.indexOf(job) + 1));
  return { filter, limit, jobId: job?.id ?? null, wantsJob: !!wanted };
}

/** The job's own page (made for sharing: its link preview shows the job), else the gallery with it open. */
function jobLink(job: GalleryItem) {
  const page = jobPath(job);
  return `${window.location.origin}${page ?? `/gallery?job=${encodeURIComponent(job.id)}`}`;
}

function onScreen(el: Element | null | undefined) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight;
}

/**
 * Before and after gallery, fed by the dashboard (Supabase gallery_items, with
 * the build-time snapshot and the original photos as fallbacks).
 *
 * - Filter chips: aria-pressed plus a visible check mark, and a status line
 *   that announces the count. When View Transitions are available, the cards
 *   glide to their new places so it's clear what the filter did.
 * - Each card opens a <dialog> with the comparison slider; the photo block
 *   morphs out of its thumbnail (View Transitions), or the dialog fades in
 *   where those aren't supported. Reduced motion: it just opens.
 * - The first 24 jobs, then "Show more jobs" adds 24 at a time; the filters
 *   count every job. The address keeps the filter and how many are shown
 *   (?type=, ?show=), so Back from a job page returns to the same jobs at the
 *   same place.
 * The first 24 are in the prerendered HTML. Every job also has its own page in
 * the sitemap, so search engines find the ones behind the button too.
 */
export function Gallery() {
  const { items } = useGalleryItems();
  // The first render matches the prerendered HTML; a gallery opened later (an in-site
  // link, Back) starts from the address at once, so its first frame is the right one.
  const hydrating = useHydrating();
  const [start] = useState(() => (hydrating ? null : fromUrl(items)));
  const [filter, setFilter] = useState<Filter>(start?.filter ?? 'all');
  const [limit, setLimit] = useState(start?.limit ?? PAGE);
  const { key } = useLocation();
  const navType = useNavigationType();
  const gridRef = useRef<HTMLUListElement>(null);

  // Back from a job page returns to the same place. The browser's own restoring can
  // run while the job page is still drawn (too short to scroll that far), so the
  // gallery keeps its position for each history entry and puts it back itself.
  useEffect(() => {
    const store = `gallery-y:${key}`;
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!gridRef.current?.isConnected) return; // on the way to another page
        try {
          sessionStorage.setItem(store, String(Math.round(window.scrollY)));
        } catch {
          // storage blocked: the browser's own restoring still applies
        }
      });
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', save);
    };
  }, [key]);
  useIsoLayoutEffect(() => {
    if (!start || navType !== 'POP') return; // only a gallery drawn again by Back or Forward
    let y = 0;
    try {
      y = Number(sessionStorage.getItem(`gallery-y:${key}`)) || 0;
    } catch {
      return;
    }
    // A jump, not the site's smooth scrolling: gliding down 40 jobs would load every photo on the way.
    if (y > 0) window.scrollTo({ top: y, behavior: 'instant' });
    // Once, in the first frame: the jobs from the address are already drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [filtered, setFiltered] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const urlApplied = useRef(false);
  const openFromUrl = useRef(false);
  const mediaRefs = useRef(new Map<string, HTMLDivElement>());
  const openerRefs = useRef(new Map<string, HTMLButtonElement>());

  const categories = useMemo(
    () => CATEGORY_ORDER.filter((c) => items.some((j) => j.category === c)),
    [items],
  );
  const shown = filter === 'all' ? items : items.filter((j) => j.category === filter);
  const visible = shown.slice(0, limit);
  const openIndex = openId ? shown.findIndex((j) => j.id === openId) : -1;
  const current: GalleryItem | null = openIndex >= 0 ? shown[openIndex] : null;

  // On arrival, apply ?type=, ?show= and ?job= (after hydration, so the
  // prerendered HTML still matches). A job newer than the build may only exist in
  // the live rows, so this tries again when they arrive.
  useEffect(() => {
    if (urlApplied.current) return;
    const wanted = fromUrl(items);
    setFilter(wanted.filter);
    setLimit(wanted.limit);
    if (wanted.wantsJob) {
      if (!wanted.jobId) return;
      openFromUrl.current = true;
      setOpenId(wanted.jobId);
    }
    urlApplied.current = true;
  }, [items]);

  // A job opened from a link: show it once its card and the dialog's contents exist.
  useEffect(() => {
    if (!openFromUrl.current || !openId) return;
    openFromUrl.current = false;
    mediaRefs.current.get(openId)?.scrollIntoView({ block: 'center' });
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.removeAttribute('data-vt');
      dialog.showModal();
    }
  }, [openId]);

  async function share(job: GalleryItem) {
    const url = jobLink(job);
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: job.title, url });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return; // closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied. Paste it into a text or an email.');
    } catch {
      setShareNote(`Copy this link: ${url}`);
    }
  }

  function applyFilter(next: Filter) {
    if (next === filter) return;
    setUrl({ type: next, show: null });
    const vt = viewTransition();
    if (!vt) {
      setFiltered(true);
      setFilter(next);
      setLimit(PAGE);
      return;
    }
    // Name each visible card so the transition can move it to its new place.
    const named: HTMLElement[] = [];
    document.querySelectorAll<HTMLElement>('.job[data-job]').forEach((li, i) => {
      if (i > 40 || !onScreen(li)) return;
      li.style.setProperty('view-transition-name', `job-${li.dataset.job}`);
      named.push(li);
    });
    vt(() => {
      flushSync(() => {
        setFiltered(true);
        setFilter(next);
        setLimit(PAGE);
      });
      document.querySelectorAll<HTMLElement>('.job[data-job]').forEach((li) => {
        if (!li.style.getPropertyValue('view-transition-name') && onScreen(li)) {
          li.style.setProperty('view-transition-name', `job-${li.dataset.job}`);
          named.push(li);
        }
      });
    }).finished.finally(() => named.forEach((li) => li.style.removeProperty('view-transition-name')));
  }

  function frameIn(dialog: HTMLDialogElement) {
    return dialog.querySelector<HTMLElement>('.ba-frame, .photo');
  }

  function open(job: GalleryItem) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    setUrl({ job: job.id });
    setShareNote('');
    const show = () => {
      flushSync(() => setOpenId(job.id));
      if (!dialog.open) dialog.showModal();
    };
    const vt = viewTransition();
    const thumb = mediaRefs.current.get(job.id);
    if (!vt || !thumb) {
      dialog.removeAttribute('data-vt');
      show();
      return;
    }
    dialog.setAttribute('data-vt', '');
    thumb.style.setProperty('view-transition-name', 'lb-photo');
    let frame: HTMLElement | null = null;
    vt(() => {
      thumb.style.removeProperty('view-transition-name');
      show();
      frame = frameIn(dialog);
      frame?.style.setProperty('view-transition-name', 'lb-photo');
    }).finished.finally(() => frame?.style.removeProperty('view-transition-name'));
  }

  function close() {
    const dialog = dialogRef.current;
    if (!dialog || !dialog.open) return;
    const id = openId;
    setUrl({ job: null });
    const opener = id ? openerRefs.current.get(id) : undefined;
    const finish = () => {
      dialog.close();
      flushSync(() => setOpenId(null));
      opener?.focus();
    };
    const vt = viewTransition();
    const thumb = id ? mediaRefs.current.get(id) : undefined;
    const frame = frameIn(dialog);
    if (!vt || !thumb || !frame || !onScreen(thumb)) {
      finish();
      return;
    }
    frame.style.setProperty('view-transition-name', 'lb-photo');
    vt(() => {
      frame.style.removeProperty('view-transition-name');
      finish();
      thumb.style.setProperty('view-transition-name', 'lb-photo');
    }).finished.finally(() => thumb.style.removeProperty('view-transition-name'));
  }

  /** The next 24, with focus on the first of them, so the keyboard carries on from there. */
  function showMore() {
    const first = shown[limit];
    const next = limit + PAGE;
    flushSync(() => setLimit(next));
    setUrl({ show: String(next) });
    if (!first) return;
    const card = document.querySelector(`.job[data-job="${CSS.escape(first.id)}"]`);
    card?.querySelector<HTMLElement>('a.job-title-link, .job-open')?.focus();
  }

  function step(dir: 1 | -1) {
    if (openIndex < 0 || shown.length < 2) return;
    const at = (openIndex + dir + shown.length) % shown.length;
    const next = shown[at];
    // Past the jobs shown: show its card too, for focus to return to when the big view closes.
    if (at >= limit) {
      setLimit(pagesFor(at + 1));
      setUrl({ show: String(pagesFor(at + 1)) });
    }
    setUrl({ job: next.id });
    setShareNote('');
    setOpenId(next.id);
  }

  return (
    <>
      <PageIntro
        title={
          <>
            Before and after, <span className="hl">our own jobs</span>
          </>
        }
        lead="Every photo here is a job we did. No stock images, no renderings. Open any job to compare the before and after up close."
      />

      <section aria-labelledby="projects-h" className="mx-auto max-w-6xl px-5 pb-16">
        <h2 id="projects-h" className="sr-only">
          Projects
        </h2>
        <div role="group" aria-label="Show projects by type" className="flex flex-wrap gap-2">
          {(['all', ...categories] as Filter[]).map((f) => {
            const on = f === filter;
            const count = f === 'all' ? items.length : items.filter((j) => j.category === f).length;
            return (
              <button key={f} type="button" aria-pressed={on} onClick={() => applyFilter(f)} className="chip">
                {on ? <span aria-hidden="true">✓</span> : null}
                {f === 'all' ? 'All' : CATEGORY_LABELS[f]}
                <span className="chip-count">{count}</span>
              </button>
            );
          })}
        </div>
        <p role="status" className="mt-4 text-sm text-[var(--muted)]">
          Showing {visible.length} of {items.length} projects
          {filter === 'all' ? '' : `: ${CATEGORY_LABELS[filter]}`}
        </p>

        <ul ref={gridRef} className="job-grid mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2" data-filtered={filtered ? '' : undefined}>
          {visible.map((j, i) => (
            <li key={j.id} className="job" data-job={j.id}>
              <JobCard
                job={j}
                href={jobPath(j)}
                first={i === 0 ? 'lead' : i === 1}
                mediaRef={(el) => {
                  if (el) mediaRefs.current.set(j.id, el);
                  else mediaRefs.current.delete(j.id);
                }}
                action={
                  <button
                    type="button"
                    className="job-open"
                    ref={(el) => {
                      if (el) openerRefs.current.set(j.id, el);
                      else openerRefs.current.delete(j.id);
                    }}
                    aria-haspopup="dialog"
                    aria-label={`${j.beforeImage ? 'Compare before and after' : 'View larger'}: ${j.title}`}
                    onClick={() => open(j)}
                  >
                    <span className="job-hint" aria-hidden="true">
                      {j.beforeImage ? 'Compare' : 'View larger'}
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        {j.beforeImage ? <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /> : <path d="M4 10V4h6M20 14v6h-6M4 4l6 6M20 20l-6-6" />}
                      </svg>
                    </span>
                  </button>
                }
              />
            </li>
          ))}
        </ul>
        {shown.length > limit ? (
          <div className="mt-12 flex flex-col items-center gap-3">
            <button type="button" className="btn btn-ghost text-[var(--brand)]" aria-describedby="more-count" onClick={showMore}>
              Show more jobs
            </button>
            <p id="more-count" className="text-sm text-[var(--muted)]">
              {limit} of {shown.length} shown
            </p>
          </div>
        ) : null}
      </section>

      <dialog
        ref={dialogRef}
        className="lightbox"
        aria-labelledby={current ? 'lb-title' : undefined}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close(); // a click on the backdrop
        }}
      >
        {current ? (
          <div className="lightbox-inner">
            <div className="flex items-center justify-between gap-3 md:col-span-2">
              <p className="tag">
                {openIndex + 1} of {shown.length}
                {current.category ? ` · ${CATEGORY_LABELS[current.category] ?? ''}` : ''}
              </p>
              <button type="button" className="btn btn-ghost text-[var(--brand)]" onClick={close}>
                Close
              </button>
            </div>
            <div className="lightbox-media">
              {current.beforeImage ? (
                <BeforeAfter
                  key={current.id}
                  before={{ src: current.beforeImage, alt: altFor(current.beforeImage, 'before', current.title) }}
                  after={{ src: current.afterImage, alt: altFor(current.afterImage, 'after', current.title) }}
                  label={`Before and after: ${current.title}`}
                  sizes={LIGHTBOX_SIZES}
                  aspect={aspectFor(current.afterImage)}
                  fitToAfter={!imgAttrs(current.afterImage, '').width}
                  priority
                />
              ) : (
                <div key={current.id} className={`photo ${aspectFor(current.afterImage)}`}>
                  <img
                    {...imgAttrs(current.afterImage, LIGHTBOX_SIZES)}
                    alt={altFor(current.afterImage, 'finished', current.title)}
                    decoding="async"
                    onLoad={imgAttrs(current.afterImage, '').width ? undefined : (e) => fitFrame(e, e.currentTarget.parentElement)}
                  />
                  <span className="photo-label" aria-hidden="true">
                    Finished
                  </span>
                </div>
              )}
            </div>
            <div className="grid content-start gap-3">
              <h2 id="lb-title" className="text-2xl">
                {current.title}
              </h2>
              {current.description ? <p className="text-[var(--muted)]">{current.description}</p> : null}
              {current.beforeImage ? (
                <p className="ba-help">Drag or tap the photo, or use the arrow keys, to compare.</p>
              ) : null}
              {shown.length > 1 ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className="btn btn-ghost text-[var(--brand)]" onClick={() => step(-1)}>
                    <span aria-hidden="true">←</span> Previous
                  </button>
                  <button type="button" className="btn btn-ghost text-[var(--brand)]" onClick={() => step(1)}>
                    Next <span aria-hidden="true">→</span>
                  </button>
                </div>
              ) : null}
              <div className="mt-1">
                <div className="flex flex-wrap gap-x-5">
                  {jobPath(current) ? (
                    <Link to={jobPath(current)!} className="tap font-semibold text-[var(--brand)] underline">
                      Open this job&apos;s page
                    </Link>
                  ) : null}
                  <button type="button" className="tap font-semibold text-[var(--brand)] underline" onClick={() => share(current)}>
                    Send someone this job
                  </button>
                </div>
                <p className="text-sm text-[var(--muted)]" aria-live="polite">
                  {shareNote}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </dialog>

      <QuoteCta title="Have a surface like one of these?" dark />
    </>
  );
}
