import { Link } from 'react-router-dom';
import { answersTopics } from '../../data/owner-facts';
import { siteConfig } from '../../data/site';

/** Closing call to action used at the bottom of most pages. */
export function QuoteCta({
  title = 'Get a price for your tub, counter or sink',
  dark = false,
  answersLink = true,
}: {
  title?: string;
  dark?: boolean;
  /** The link to Before you book; off on that page itself. */
  answersLink?: boolean;
}) {
  return (
    <section
      aria-labelledby="cta-h"
      className={dark ? 'on-dark bg-[var(--brand)] text-white' : 'border-t border-[var(--line)] bg-white'}
    >
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-14 md:grid-cols-[1.3fr_1fr] md:items-center">
        <div>
          <h2 id="cta-h" className="text-3xl sm:text-4xl">
            {title}
          </h2>
          <p className={`mt-3 max-w-[36rem] ${dark ? 'text-[#dfe6ef]' : 'text-[var(--muted)]'}`}>
            Tell us what the surface is and what&apos;s wrong with it. We&apos;ll get back to you by phone, text or
            email, whichever you pick, usually within one business day.
          </p>
          {answersLink ? (
            <Link
              to="/before-you-book"
              className={`arrow-link tap mt-3 font-semibold underline ${dark ? 'text-white' : 'text-[var(--brand)]'}`}
            >
              Questions first? {answersTopics()}{'\u00a0'}
              <span className="arr" aria-hidden="true">
                →
              </span>
            </Link>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-3 md:justify-end">
          <Link to="/quote" className="btn btn-main">
            Request a quote
          </Link>
          <a href={siteConfig.tel} className={`btn btn-ghost ${dark ? 'text-white' : 'text-[var(--brand)]'}`}>
            Call {siteConfig.phone}
          </a>
        </div>
      </div>
    </section>
  );
}
