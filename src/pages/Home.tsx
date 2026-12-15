import { Link } from 'react-router-dom';
import { BeforeAfter } from '../components/motion/BeforeAfter';
import { ProcessSteps } from '../components/motion/ProcessSteps';
import { JobCard } from '../components/gallery/JobCard';
import { ReviewRail } from '../components/reviews/ReviewRail';
import { QuoteCta } from '../components/site/QuoteCta';
import { altFor, job } from '../data/galleryItems';
import { services } from '../data/services';
import { siteConfig, TOWNS } from '../data/site';
import { useGalleryItems } from '../hooks/useGalleryItems';
import { useReviews } from '../hooks/useReviews';

const hero = job('bathtub-01');

export function Home() {
  const { reviews } = useReviews();
  const { items } = useGalleryItems();

  return (
    <>
      <section className="tile-motif">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-12 md:py-16 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div>
            <p className="tag">Johnson City · Kingsport · Bristol</p>
            <h1 className="mt-4 text-[2.4rem] font-semibold sm:text-5xl md:text-[3.4rem]">
              Your tub, tile and counters, <span className="hl">refinished in place</span>. Not torn out.
            </h1>
            <p className="lead mt-5">
              An affordable alternative to replacing your bathtub, tile or countertops, backed by {siteConfig.years}{' '}
              years of experience. We repair and refinish the surface you already have, in your home.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={siteConfig.tel} className="btn btn-main">
                Call {siteConfig.phone}
              </a>
              <Link to="/quote" className="btn btn-ghost arrow-link text-[var(--brand)]">
                Request a quote{' '}
                <span className="arr" aria-hidden="true">
                  →
                </span>
              </Link>
            </div>
            <p className="mt-4 text-sm text-[var(--muted)]">
              {siteConfig.hours}. Rather text? Choose “Text message” on the quote form.
            </p>
          </div>

          <figure className="w-full max-w-xl justify-self-center lg:max-w-none">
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
        </div>
      </section>

      <section aria-labelledby="work-h" className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="tag">Before and after</p>
            <h2 id="work-h" className="mt-3 text-3xl sm:text-4xl">
              Our own jobs, photographed on site
            </h2>
          </div>
          <Link to="/gallery" className="arrow-link tap font-semibold underline">
            See all {items.length} projects{' '}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
        <div className="mt-10 grid gap-10 md:grid-cols-3">
          {['countertop-02', 'sink-01', 'bathroom-03'].map((id) => (
            <JobCard key={id} job={job(id)} className="reveal" />
          ))}
        </div>
      </section>

      <section aria-labelledby="svc-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto max-w-6xl px-5 pb-24 pt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="tag">Services</p>
              <h2 id="svc-h" className="mt-3 text-3xl sm:text-4xl">
                What we repair and refinish
              </h2>
            </div>
            <Link to="/services" className="arrow-link tap font-semibold underline">
              All services{' '}
              <span className="arr" aria-hidden="true">
                →
              </span>
            </Link>
          </div>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s, i) => (
              <li key={s.id} className="reveal">
                <div className="svc-card">
                  <span aria-hidden="true" className="num">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h3 className="text-xl">
                      <Link to={`/services#${s.id}`}>
                        {s.title}{' '}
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
        <div className="card-overlap reveal grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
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
            Where we work{' '}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </section>

      <section aria-labelledby="how-h" className="mx-auto max-w-6xl px-5 pb-8 pt-20">
        <p className="tag">How it works</p>
        <h2 id="how-h" className="mt-3 text-3xl sm:text-4xl">
          Three steps, no demolition
        </h2>
        <ProcessSteps
          className="mt-10"
          steps={[
            {
              title: 'Tell us about the surface',
              body: (
                <>
                  Call, or use the{' '}
                  <Link to="/quote" className="underline">
                    quote form
                  </Link>
                  : what it is, what&apos;s wrong with it and roughly how big.
                </>
              ),
            },
            {
              title: 'We get back to you',
              body: 'By phone, text or email, whichever you pick, to agree on a price and a time.',
            },
            {
              title: 'Repaired and refinished in your home',
              body: 'Chips and cracks are fixed first, then a durable new finish goes on over the surface you have.',
            },
          ]}
        />
      </section>

      <section aria-labelledby="rev-h" className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="tag">Reviews</p>
            <h2 id="rev-h" className="mt-3 text-3xl sm:text-4xl">
              What customers say
            </h2>
          </div>
          <Link to="/reviews" className="arrow-link tap font-semibold underline">
            All reviews{' '}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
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
