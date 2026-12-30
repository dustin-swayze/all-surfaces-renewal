import type { Review } from '../../types';

const SOURCE_LABELS: Record<string, string> = {
  google: 'Google',
  facebook: 'Facebook',
  website: 'allsurfacefix.com',
};

export function Stars({ rating }: { rating: number }) {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  if (!r) return null;
  return (
    <p className="stars">
      <span aria-hidden="true">
        {'★'.repeat(r)}
        {'☆'.repeat(5 - r)}
      </span>
      <span className="sr-only">Rated {r} out of 5</span>
    </p>
  );
}

/** "May 2026", the same on the server and in the browser (UTC). */
export function reviewDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  // "May 2026" stays on one line (a no-break space between month and year).
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(' ', '\u00a0');
}

/** One approved review, exactly as the customer wrote it. */
export function ReviewCard({ review }: { review: Review }) {
  const source = review.source ? SOURCE_LABELS[review.source.toLowerCase()] ?? review.source : null;
  const date = reviewDate(review.createdAt);
  return (
    <figure className="review-card">
      <Stars rating={review.rating} />
      <blockquote className="mt-2 font-serif text-[1.15rem] leading-snug">
        <p>{review.text}</p>
      </blockquote>
      <figcaption className="mt-4 text-sm text-[var(--muted)]">
        <span className="font-semibold text-[var(--ink)]">{review.customerName}</span>
        {source ? `, via ${source}` : ''}
        {date ? (
          <>
            {' · '}
            <time dateTime={review.createdAt}>{date}</time>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}
