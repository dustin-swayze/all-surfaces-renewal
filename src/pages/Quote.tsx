import { Link } from 'react-router-dom';
import { ArrowText } from '../components/site/ArrowText';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteForm } from '../components/quote/QuoteForm';
import { ReviewCard } from '../components/reviews/ReviewCard';
import { answersTopics, OWNER_FACTS } from '../data/owner-facts';
import { siteConfig, smsHref } from '../data/site';
import { useReviews } from '../hooks/useReviews';
import type { Review } from '../types';
import { keepNames } from '../lib/keep-names';

/** A five-star review short enough for the sidebar, preferring one about price or time. */
function pickReview(reviews: Review[]): Review | undefined {
  const short = reviews.filter((r) => r.rating >= 5 && r.text.length <= 240);
  return short.find((r) => /upfront|pric|afford|on time|timely/i.test(r.text)) ?? short[0];
}

export function Quote() {
  const review = pickReview(useReviews().reviews);
  return (
    <>
      <PageIntro
        title={
          <>
            Request a <span className="hl">quote</span>
          </>
        }
        lead="Tell us about the surface. We'll get back to you by phone, text or email, whichever you pick."
      />

      <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="form-h">
          <h2 id="form-h" className="sr-only">
            Quote request form
          </h2>
          <noscript>
            <p className="card-plain mb-6">
              The form needs JavaScript. Please call {siteConfig.phone} or email {siteConfig.email} instead.
            </p>
          </noscript>
          <QuoteForm />
        </section>

        <aside aria-labelledby="direct-h" className="self-start">
          <div className="card-plain">
            <h2 id="direct-h" className="text-2xl">
              Rather talk to someone?
            </h2>
            <a href={siteConfig.tel} className="btn btn-ghost mt-4 w-full text-[var(--brand)]">
              Call {siteConfig.phone}
            </a>
            {smsHref() ? (
              <a href={smsHref()!} className="btn btn-ghost mt-3 w-full text-[var(--brand)]">
                Text a photo to {OWNER_FACTS.textNumber}
              </a>
            ) : null}
            <dl className="mt-6 grid gap-4 text-[0.95rem]">
              <div>
                <dt className="font-semibold">Hours</dt>
                <dd>{siteConfig.hours}</dd>
              </div>
              <div>
                <dt className="font-semibold">Email</dt>
                <dd>
                  <a href={`mailto:${siteConfig.email}`} className="tap break-all underline">
                    {siteConfig.email}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Area</dt>
                <dd>{keepNames(siteConfig.serviceArea)}</dd>
              </div>
            </dl>
          </div>

          <h2 className="mt-10 text-2xl">What happens next</h2>
          <ol className="steps mt-2">
            <li>We read your request.</li>
            <li>We get back to you by call, text or email, whichever you chose, usually within one business day.</li>
            <li>We agree on a price and a time, then do the work in your home.</li>
          </ol>
          <Link to="/before-you-book" className="arrow-link tap mt-6 font-semibold underline">
            <ArrowText>{`${answersTopics()}: before you book`}</ArrowText>
          </Link>

          {review ? (
            <section aria-labelledby="said-h" className="mt-10">
              <h2 id="said-h" className="text-2xl">
                From a customer
              </h2>
              <div className="mt-4">
                <ReviewCard review={review} />
              </div>
            </section>
          ) : null}
        </aside>
      </div>
    </>
  );
}
