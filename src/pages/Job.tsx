import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { JobCard } from '../components/gallery/JobCard';
import { BeforeAfter, fitFrame } from '../components/motion/BeforeAfter';
import { altFor, CATEGORY_LABELS } from '../data/galleryItems';
import { siteConfig } from '../data/site';
import type { DbGalleryItem } from '../data/snapshot';
import { mapGalleryRow, useGalleryItems } from '../hooks/useGalleryItems';
import { usePageMeta } from '../hooks/usePageMeta';
import { imgAttrs } from '../lib/images';
import { hasJobPage, idPrefixFromSlug, jobPath, moreLike, SERVICE_FOR_CATEGORY, TYPE_FOR_CATEGORY } from '../lib/jobs';
import { selectRows, supabaseEnabled } from '../lib/supabase';
import { NOT_FOUND, type RouteMeta } from '../routes';
import type { GalleryItem } from '../types';
import { NotFound } from './NotFound';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const SIZES = '(min-width: 1024px) 680px, 94vw';

type State = { kind: 'loading' } | { kind: 'missing' } | { kind: 'job'; job: GalleryItem };

/** Frame proportions for the original photos (known sizes); dashboard photos size themselves on load. */
function aspectFor(url: string): string {
  const { width, height } = imgAttrs(url, '');
  if (!width || !height) return 'aspect-[4/5]';
  if (width === height) return 'aspect-square';
  return width > height ? 'aspect-[4/3]' : 'aspect-[3/4]';
}

/** Wide screens: a tall photo is kept narrow enough to be seen whole below the header (11rem above it). */
const FIT_HEIGHT: Record<string, string> = {
  'aspect-[3/4]': 'lg:mx-auto lg:w-full lg:max-w-[calc((100svh_-_11rem)*0.75)]',
  'aspect-[4/5]': 'lg:mx-auto lg:w-full lg:max-w-[calc((100svh_-_11rem)*0.8)]',
  'aspect-square': 'lg:mx-auto lg:w-full lg:max-w-[calc(100svh_-_11rem)]',
};

/** The row api/job.ts put in the page, if it is this job. */
function embeddedJob(id8: string): GalleryItem | null {
  const text = document.getElementById('job-data')?.textContent;
  if (!text) return null;
  try {
    const job = mapGalleryRow(JSON.parse(text) as DbGalleryItem);
    return job && job.id.toLowerCase().startsWith(id8) ? job : null;
  } catch {
    return null;
  }
}

/**
 * The server answered this address with the 404 page (scripts/prerender.mjs
 * marks it on <html>). Only for the page the browser loaded (React Router's
 * "default" location key), not for pages reached in the site since.
 */
function servedAs404(locationKey: string): boolean {
  return (
    locationKey === 'default' && typeof document !== 'undefined' && document.documentElement.dataset.page === 'not-found'
  );
}

/** The page's description: the job's caption, or a plain sentence when it has none. */
function describe(job: GalleryItem): string {
  if (job.description) return job.description.length > 200 ? `${job.description.slice(0, 197).trimEnd()}…` : job.description;
  const kind = job.category === 'other' ? 'refinishing job' : `${TYPE_FOR_CATEGORY[job.category].toLowerCase()} job`;
  return `${job.beforeImage ? 'Before and after photos of' : 'Photos of'} a ${kind} by ${siteConfig.name}.`;
}

/** "More bathtubs", "More countertops"…; "More other surfaces" would read oddly. */
function moreHeading(category: GalleryItem['category']): string {
  const label = CATEGORY_LABELS[category];
  return category === 'other' || !label ? 'More jobs like this' : `More ${label.toLowerCase()}`;
}

/**
 * One finished job: /gallery/<slug>. The server (api/job.ts) sends the page
 * shell with this job's title, text and share picture in the head, and the row
 * as a data block; the first render here is the shell's loading view, so it
 * hydrates cleanly, and the job appears before the first paint. In-site
 * navigation finds the job in the gallery list instead, and a job too new for
 * either is asked for by id.
 */
export function Job() {
  const { slug = '' } = useParams();
  const { key } = useLocation();
  const id8 = idPrefixFromSlug(slug.toLowerCase());
  const { items } = useGalleryItems();
  // The server's 404 is final for that load, even if the build's list still has a since-deleted job.
  const serverMissing = servedAs404(key);
  const [state, setState] = useState<State>(() => (serverMissing ? { kind: 'missing' } : { kind: 'loading' }));

  useIsoLayoutEffect(() => {
    if (serverMissing) {
      setState({ kind: 'missing' });
      return;
    }
    if (!id8) {
      setState({ kind: 'missing' });
      return;
    }
    const known =
      embeddedJob(id8) ?? items.find((j) => hasJobPage(j.id) && j.id.toLowerCase().startsWith(id8)) ?? null;
    if (known) {
      setState((s) => (s.kind === 'job' && s.job.id === known.id && s.job.title === known.title ? s : { kind: 'job', job: known }));
      return;
    }
    if (!supabaseEnabled) {
      setState({ kind: 'missing' });
      return;
    }
    const ctrl = new AbortController();
    selectRows<DbGalleryItem>(
      'gallery_items?select=id,title,category,description,before_image_url,after_image_url&site=eq.allsurfacefix.com' +
        `&id=gte.${id8}-0000-0000-0000-000000000000&id=lte.${id8}-ffff-ffff-ffff-ffffffffffff&limit=1`,
      ctrl.signal,
    )
      .then((rows) => {
        const job = rows[0] ? mapGalleryRow(rows[0]) : null;
        setState(job ? { kind: 'job', job } : { kind: 'missing' });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ kind: 'missing' });
      });
    return () => ctrl.abort();
  }, [id8, items, serverMissing]);

  const meta = useMemo<RouteMeta | null>(() => {
    if (state.kind === 'missing') return NOT_FOUND;
    if (state.kind !== 'job') return null;
    const j = state.job;
    return { path: jobPath(j) ?? `/gallery/${slug}`, file: '', title: `${j.title} | ${siteConfig.name}`, description: describe(j) };
  }, [state, slug]);
  usePageMeta(meta);

  const list = useMemo(() => items.filter((j) => hasJobPage(j.id)), [items]);
  const more = useMemo(() => (state.kind === 'job' ? moreLike(state.job, list) : []), [state, list]);

  // The "More" cards keep their frames from the start (nothing moves), but their photos wait
  // for this job's own photos, or 4 s, so they can't slow down what the page is for.
  const photoRef = useRef<HTMLDivElement>(null);
  const [photoShown, setPhotoShown] = useState(false);
  const shownId = state.kind === 'job' ? state.job.id : null;
  useEffect(() => {
    setPhotoShown(false);
    if (!shownId) return;
    let live = true;
    const show = () => {
      if (live) setPhotoShown(true);
    };
    const timer = window.setTimeout(show, 4000);
    const imgs = [...(photoRef.current?.querySelectorAll('img') ?? [])];
    void Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((done) => {
              img.addEventListener('load', () => done(), { once: true });
              img.addEventListener('error', () => done(), { once: true });
            }),
      ),
    ).then(show);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [shownId]);

  if (state.kind === 'missing') return <NotFound />;
  const job = state.kind === 'job' ? state.job : null;
  const at = job ? list.findIndex((j) => j.id === job.id) : -1;
  const prev = at > 0 ? list[at - 1] : null;
  const next = at >= 0 && at < list.length - 1 ? list[at + 1] : null;

  return (
    <article className="mx-auto max-w-6xl px-5 pb-16 pt-6" aria-busy={job ? undefined : true}>
      <Link to="/gallery" className="tap font-semibold text-[var(--brand)] underline">
        <span aria-hidden="true">←</span>&nbsp;All our work
      </Link>
      {/* Phones: type and title, then the photo, then the rest, so a shared link says what it is on the
          first screen. Wider screens: the photo on the left, all the words on the right. */}
      <div className="mt-4 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="grid content-start gap-2 lg:col-start-2 lg:row-start-1 lg:pt-1">
          <p className="tag">{job ? (TYPE_FOR_CATEGORY[job.category] ?? 'Other surface') : 'Our work'}</p>
          <h1 className="text-[2rem] font-semibold leading-tight sm:text-5xl">{job ? job.title : 'One of our jobs'}</h1>
        </div>
        <div
          ref={photoRef}
          className={`lg:col-start-1 lg:row-span-2 lg:row-start-1 ${job ? (FIT_HEIGHT[aspectFor(job.afterImage)] ?? '') : ''}`}
        >
          {!job ? (
            <div className="aspect-[4/3] w-full rounded bg-[#e8e3d9]" />
          ) : job.beforeImage ? (
            <BeforeAfter
              key={job.id}
              before={{ src: job.beforeImage, alt: altFor(job.beforeImage, 'before', job.title) }}
              after={{ src: job.afterImage, alt: altFor(job.afterImage, 'after', job.title) }}
              label={`Before and after: ${job.title}`}
              sizes={SIZES}
              aspect={aspectFor(job.afterImage)}
              fitToAfter={!imgAttrs(job.afterImage, '').width}
              priority
            />
          ) : (
            <div key={job.id} className={`photo ${aspectFor(job.afterImage)}`}>
              <img
                {...imgAttrs(job.afterImage, SIZES)}
                {...({ fetchpriority: 'high' } as Record<string, string>)}
                alt={altFor(job.afterImage, 'finished', job.title)}
                decoding="async"
                onLoad={imgAttrs(job.afterImage, '').width ? undefined : (e) => fitFrame(e, e.currentTarget.parentElement)}
              />
              <span className="photo-label" aria-hidden="true">
                Finished
              </span>
            </div>
          )}
        </div>

        <div className="grid content-start gap-3 lg:col-start-2 lg:row-start-2">
          {job?.description ? <p className="lead">{job.description}</p> : null}
          {job?.beforeImage ? <p className="ba-help">Drag or tap the photo, or use the arrow keys, to compare.</p> : null}
          {!job ? (
            <noscript>
              <p>
                The photos need JavaScript. <a href="/gallery">See all our work</a>.
              </p>
            </noscript>
          ) : (
            <div className="mt-3 flex flex-wrap items-start gap-3">
              <Link
                to={SERVICE_FOR_CATEGORY[job.category] ? `/quote?service=${SERVICE_FOR_CATEGORY[job.category]}` : '/quote'}
                className="btn btn-main"
              >
                Get a quote for one like this
              </Link>
              <ShareJob job={job} />
            </div>
          )}
        </div>
      </div>

      {prev || next ? (
        <nav aria-label="More of our work" className="mt-12 grid gap-4 border-t border-[var(--line)] pt-6 sm:grid-cols-2">
          {prev ? (
            <Link to={jobPath(prev)!} className="grid content-start gap-1 py-1">
              <span className="tag">
                <span aria-hidden="true">←</span> Previous job
              </span>
              <span className="font-semibold text-[var(--brand)] underline">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link to={jobPath(next)!} className="grid content-start gap-1 py-1 sm:text-right">
              <span className="tag">
                Next job <span aria-hidden="true">→</span>
              </span>
              <span className="font-semibold text-[var(--brand)] underline">{next.title}</span>
            </Link>
          ) : null}
        </nav>
      ) : null}

      {job && more.length ? (
        <section aria-labelledby="more-h" className="mt-12 border-t border-[var(--line)] pt-8">
          <h2 id="more-h" className="text-2xl sm:text-3xl">
            {moreHeading(job.category)}
          </h2>
          <div className="mt-6 grid gap-10 md:grid-cols-3">
            {more.map((j) => (
              <JobCard key={j.id} job={j} href={jobPath(j)} hold={!photoShown} />
            ))}
          </div>
        </section>
      ) : null}
    </article>
  );
}

/**
 * On a phone, the phone's own share sheet. On a computer (or where there is no
 * share sheet), the button opens two plain choices: copy the link, or share it
 * on Facebook.
 */
function ShareJob({ job }: { job: GalleryItem }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const url = () => `${window.location.origin}${jobPath(job) ?? ''}`;

  async function share() {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (typeof nav.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await nav.share({ title: job.title, url: url() });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return; // closed the share sheet
      }
    }
    setOpen((o) => !o);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      setNote('Link copied. Paste it into a post, a text or an email.');
    } catch {
      setNote(`Copy this link: ${url()}`);
    }
  }

  return (
    <div className="grid gap-1">
      <button type="button" className="btn btn-ghost text-[var(--brand)]" aria-expanded={open} onClick={() => void share()}>
        Share this job
      </button>
      {open ? (
        <div className="flex flex-wrap gap-x-4">
          <button type="button" className="tap font-semibold text-[var(--brand)] underline" onClick={() => void copy()}>
            Copy link
          </button>
          <a
            className="tap font-semibold text-[var(--brand)] underline"
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url())}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Share on Facebook
          </a>
        </div>
      ) : null}
      <p className="text-sm text-[var(--muted)]" aria-live="polite">
        {note}
      </p>
    </div>
  );
}
