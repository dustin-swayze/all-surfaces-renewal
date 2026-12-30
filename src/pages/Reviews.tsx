import { Link } from 'react-router-dom';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { ReviewCard } from '../components/reviews/ReviewCard';
import { siteConfig } from '../data/site';
import { useReviews } from '../hooks/useReviews';

export function Reviews() {
  const { reviews } = useReviews();
  const rated = reviews.filter((r) => r.rating > 0);
  const average = rated.length ? rated.reduce((sum, r) => sum + r.rating, 0) / rated.length : null;
  const lead = reviews.length
    ? `${reviews.length} approved ${reviews.length === 1 ? 'review' : 'reviews'}${
        average ? `, averaging ${average.toFixed(1)} out of 5` : ''
      }. Every review is checked before it appears.`
    : 'Approved reviews appear here. Every review is checked before it appears.';

  return (
    <>
      <PageIntro
        title={
          <>
            What customers <span className="hl">say</span>
          </>
        }
        lead={lead}
      />

      <section aria-label="Customer reviews" className="mx-auto max-w-6xl px-5 pb-16">
        {reviews.length > 0 ? (
          <ul className="grid gap-x-10 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {reviews.map((r) => (
              <li key={r.id}>
                <ReviewCard review={r} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="placeholder">
            Reviews from recent customers appear here once they&apos;ve been checked.{' '}
            <Link to="/leave-review" className="underline">
              Leave a review
            </Link>
            .
          </p>
        )}
      </section>

      <section aria-labelledby="leave-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-14 md:grid-cols-[1.4fr_1fr] md:items-center">
          <div>
            <h2 id="leave-h" className="text-3xl sm:text-4xl">
              Had work done by us?
            </h2>
            <p className="mt-3 max-w-[36rem] text-[var(--on-dark)]">A short review helps your neighbors decide.</p>
          </div>
          <div className="grid gap-3 md:justify-items-end">
            <Link to="/leave-review" className="btn btn-light">
              Leave a review
            </Link>
            {siteConfig.googleReviewsUrl ? (
              <a href={siteConfig.googleReviewsUrl} className="tap font-semibold text-white underline" rel="noreferrer">
                Or read and leave reviews on Google
              </a>
            ) : (
              <p className="text-sm text-[var(--on-dark-muted)]">
                Google review link: [to add once the Business Profile is confirmed]
              </p>
            )}
          </div>
        </div>
      </section>

      <QuoteCta />
    </>
  );
}
