import { Link } from 'react-router-dom';
import { BeforeAfter } from '../components/motion/BeforeAfter';
import { JobCard } from '../components/gallery/JobCard';
import { ReviewRail } from '../components/reviews/ReviewRail';
import { QuoteCta } from '../components/site/QuoteCta';
import { altFor, galleryItems, job } from '../data/galleryItems';
import { services } from '../data/services';
import { OWNER_FACTS } from '../data/owner-facts';
import { siteConfig, smsHref, TOWNS } from '../data/site';
import { useGalleryItems } from '../hooks/useGalleryItems';
import { useReviews } from '../hooks/useReviews';
import { jobPath } from '../lib/jobs';
import type { GalleryItem } from '../types';

const hero = job('bathtub-01');

/** The row of jobs under the hero, chosen for variety: a counter, a sink, a surround. */
const CURATED = ['countertop-02', 'sink-01', 'bathroom-01'].map(job);
const ORIGINAL_PHOTOS = new Set(galleryItems.map((j) => j.afterImage));

/**
 * When the owner adds a job (approved jobs come first in the gallery order), it
 * leads the row. The original twelve jobs never do, so today the row is the
 * curated three. Works from the build-time snapshot, then the live table.
 */
function homeJobs(items: GalleryItem[]): GalleryItem[] {
  const first = items[0];
  if (!first || ORIGINAL_PHOTOS.has(first.afterImage)) return CURATED;
  return [first, ...CURATED.slice(0, 2)];
}

/** A curated card keeps its wording here but links to the job's own page: the live row with the same photo. */
function pageFor(items: GalleryItem[], j: GalleryItem): string | null {
  return jobPath(items.find((x) => x.afterImage === j.afterImage) ?? j);
}

export function Home() {
  const { reviews } = useReviews();
  const { items } = useGalleryItems();

  return (
    <>
      <section className="tile-motif">
        <div className="hero mx-auto max-w-6xl px-5 py-12 md:py-16">
          <div className="hero-head">
            <p className="tag">Johnson City · Kingsport · Bristol</p>
            <h1 className="mt-4 text-[2.4rem] font-semibold sm:text-5xl md:text-[3.4rem]">
              Your tub, tile and counters, <span className="hl">refinished in place</span>. Not torn out.
            </h1>
          </div>

          <figure className="hero-media w-full max-w-xl justify-self-center lg:max-w-none">
            <div className="photo-stack">
              <BeforeAfter
                before={{ src: hero.beforeImage!, alt: altFor(hero.beforeImage!, 'before', hero.title) }}
                after={{ src: hero.afterImage, alt: altFor(hero.afterImage, 'after', hero.title) }}
                label="Before and after: green bathtub and surround, refinished white"
                sizes="(min-width: 1152px) 540px, (min-width: 1024px) 46vw, (min-width: 640px) 576px, 100vw"
                aspect="aspect-[4/5] lg:aspect-[5/6]"
                priority
                hint
              />
            </div>
            <figcaption className="mt-9 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="font-semibold">{hero.title}</span>
              <span className="ba-help">Drag or tap the photo to compare.</span>
            </figcaption>
          </figure>

          <div className="hero-body">
            <p className="lead lg:mt-5">
              An affordable alternative to replacing your bathtub, tile or countertops, backed by {siteConfig.years}{' '}
              years of experience. We repair and refinish the surface you already have, in your home.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={siteConfig.tel} className="btn btn-main">
                Call {siteConfig.phone}
              </a>
              <Link to="/quote" className="btn btn-ghost arrow-link text-[var(--brand)]">
                Request a quote{'\u00a0'}
                <span className="arr" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
            <p className="mt-4 text-sm text-[var(--muted)]">
              {siteConfig.hours}. Rather text?{' '}
              {smsHref() ? (
                <a href={smsHref()!} className="underline">
                  Text a photo to {OWNER_FACTS.textNumber}
                </a>
              ) : (
                <>Choose “Text message” on the quote form</>
              )}
              .
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="work-h" className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="work-h" className="text-3xl sm:text-4xl">
              Our own jobs, photographed on site
            </h2>
          </div>
          <Link to="/gallery" className="arrow-link tap font-semibold underline">
            See all {items.length} projects{'\u00a0'}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
        <div className="mt-10 grid gap-10 md:grid-cols-3">
          {homeJobs(items).map((j) => (
            <JobCard key={j.id} job={j} href={pageFor(items, j)} />
          ))}
        </div>
      </section>

      <section aria-labelledby="svc-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto max-w-6xl px-5 pb-24 pt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="svc-h" className="text-3xl sm:text-4xl">
                What we repair and refinish
              </h2>
            </div>
            <Link to="/services" className="arrow-link tap font-semibold underline">
              All services{'\u00a0'}
              <span className="arr" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
          <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => (
              <li key={s.id}>
                <div className="svc-card">
                  <div>
                    <h3 className="text-xl">
                      <Link to={`/services#${s.id}`}>
                        {s.title}{'\u00a0'}
                        <span className="arr" aria-hidden="true">
                          →
                        </span>
                      </Link>
                    </h3>
                    <p className="mt-1 text-[var(--on-dark)]">{s.short}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="area-h" className="mx-auto max-w-6xl px-5">
        <div className="card-overlap grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 id="area-h" className="text-3xl">
              {siteConfig.serviceArea}
            </h2>
            <ul className="mt-5 flex flex-wrap gap-3">
              {TOWNS.map((t) => (
                <li key={t} className="town">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <Link to="/service-area" className="arrow-link tap font-semibold underline">
            Where we work{'\u00a0'}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </section>


      <section aria-labelledby="rev-h" className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="rev-h" className="text-3xl sm:text-4xl">
              What customers say
            </h2>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <Link to="/reviews" className="arrow-link tap font-semibold underline">
              All reviews{'\u00a0'}
              <span className="arr" aria-hidden="true">
                →
              </span>
            </Link>
            {OWNER_FACTS.googleReviewsUrl ? (
              <a href={OWNER_FACTS.googleReviewsUrl} className="arrow-link tap font-semibold underline" rel="noreferrer">
                Our reviews on Google{'\u00a0'}
                <span className="arr" aria-hidden="true">
                  →
                </span>
              </a>
            ) : null}
          </div>
        </div>
        <div className="mt-8">
          {reviews.length > 0 ? (
            <ReviewRail reviews={reviews} label={`Customer reviews, ${reviews.length} in all`} />
          ) : (
            <p className="placeholder">
              Reviews from recent customers appear here once they&apos;ve been checked.{' '}
              <Link to="/leave-review" className="underline">
                Leave a review
              </Link>
              .
            </p>
          )}
        </div>
      </section>

      <QuoteCta />
    </>
  );
}
