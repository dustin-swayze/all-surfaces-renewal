import type { ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';
import { altFor } from '../../data/galleryItems';
import { imgAttrs } from '../../lib/images';
import type { GalleryItem } from '../../types';

function Photo({
  src,
  alt,
  label,
  sizes,
  wide = false,
  load = 'lazy',
  hold = false,
}: {
  src: string;
  alt: string;
  label: string;
  sizes: string;
  wide?: boolean;
  load?: Load;
  hold?: boolean;
}) {
  // fetchpriority is passed as a plain attribute (React 18 does not know the prop).
  const hints = load === 'high' ? { loading: 'eager', fetchpriority: 'high' } : { loading: load };
  return (
    <div className={`photo ${wide ? 'aspect-[8/5]' : 'aspect-[4/5]'}`}>
      {hold ? null : <img {...imgAttrs(src, sizes)} alt={alt} {...(hints as Record<string, string>)} decoding="async" />}
      <span className="photo-label" aria-hidden="true">
        {label}
      </span>
    </div>
  );
}

/** lazy: most cards. eager: a card on the first screen. high: the first card's finished photo, usually the page's largest. */
type Load = 'lazy' | 'eager' | 'high';

const PAIR_SIZES = '(min-width: 1024px) 280px, (min-width: 640px) 25vw, 50vw';

/**
 * Before and after side by side, each labeled: a job card's photos, also used
 * on Services. `hold` keeps the frames (so nothing moves) but not the photos yet.
 */
export function PhotoPair({
  before,
  after,
  title,
  sizes = PAIR_SIZES,
  load = 'lazy',
  afterLoad = load,
  hold = false,
}: {
  before: string;
  after: string;
  title: string;
  sizes?: string;
  load?: Load;
  afterLoad?: Load;
  hold?: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Photo src={before} alt={altFor(before, 'before', title)} label="Before" sizes={sizes} load={load} hold={hold} />
      <Photo src={after} alt={altFor(after, 'after', title)} label="After" sizes={sizes} load={afterLoad} hold={hold} />
    </div>
  );
}

/**
 * One job: before and after side by side, each labeled (works without
 * JavaScript and at 200% zoom), or one wide photo for a finished-only job.
 * `action` is laid over the photos (the gallery's "compare" button); `href`
 * makes the title a link to the job's own page.
 */
export function JobCard({
  job,
  stack = false,
  action,
  href,
  mediaRef,
  className = '',
  first,
  hold = false,
}: {
  job: GalleryItem;
  stack?: boolean;
  action?: ReactNode;
  href?: string | null;
  /** The photo block, for the gallery lightbox's view transition. */
  mediaRef?: Ref<HTMLDivElement>;
  className?: string;
  /** On the first screen: load the photos at once, not when scrolled to; "lead" also puts the finished photo first in line. */
  first?: 'lead' | boolean;
  /** Frames only for now, the photos later (the job page's "More" cards wait for its own photo). */
  hold?: boolean;
}) {
  const load: Load = first === 'lead' ? 'eager' : first ? 'eager' : 'lazy';
  const afterLoad: Load = first === 'lead' ? 'high' : load;
  return (
    <figure className={className}>
      <div ref={mediaRef} className={`job-media ${stack ? 'photo-stack' : ''}`}>
        {job.beforeImage ? (
          <PhotoPair before={job.beforeImage} after={job.afterImage} title={job.title} load={load} afterLoad={afterLoad} hold={hold} />
        ) : (
          <Photo
            src={job.afterImage}
            alt={altFor(job.afterImage, 'finished', job.title)}
            label="Finished"
            sizes="(min-width: 1024px) 560px, (min-width: 640px) 50vw, 100vw"
            wide
            load={afterLoad}
            hold={hold}
          />
        )}
        {action}
      </div>
      <figcaption className={stack ? 'mt-9' : 'mt-3'}>
        {href ? (
          <Link to={href} className="job-title-link block font-semibold text-[var(--brand)] underline">
            {job.title}
          </Link>
        ) : (
          <span className="block font-semibold">{job.title}</span>
        )}
        {job.description ? <span className="block text-[0.95rem] text-[var(--muted)]">{job.description}</span> : null}
      </figcaption>
    </figure>
  );
}
