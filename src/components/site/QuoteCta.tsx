import { Link } from 'react-router-dom';
import { siteConfig } from '../../data/site';

/** Closing call to action used at the bottom of most pages. */
export function QuoteCta({
  title = 'Get a price for your tub, counter or sink',
  dark = false,
}: {
  title?: string;
  dark?: boolean;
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
            email, whichever you pick.
          </p>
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
