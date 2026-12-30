import { OwnerNote } from '../components/site/OwnerNote';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { OWNER_FACTS } from '../data/owner-facts';
import { TriCitiesMap } from '../components/TriCitiesMap';
import { siteConfig, TOWNS } from '../data/site';

export function ServiceArea() {
  return (
    <>
      <PageIntro
        title={
          <>
            Serving <span className="hl">the <span className="whitespace-nowrap">Tri-Cities</span></span> and the surrounding areas
          </>
        }
        lead="We come to your home in Johnson City, Kingsport, Bristol and nearby towns. Not sure if we come out your way? Call and ask."
      />

      <section aria-labelledby="where-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-16 md:grid-cols-2 md:items-center">
          <TriCitiesMap className="mx-auto w-full max-w-md text-white" />
          <div>
            <h2 id="where-h" className="text-3xl sm:text-4xl">
              Where we work
            </h2>
            <ul className="mt-6 grid gap-3">
              {TOWNS.map((t) => (
                <li key={t} className="town-dark">
                  {t}
                </li>
              ))}
              {OWNER_FACTS.moreTowns ? (
                OWNER_FACTS.moreTowns.map((t) => (
                  <li key={t} className="town-dark">
                    {t}
                  </li>
                ))
              ) : (
                <OwnerNote fact="moreTowns" as="li" className="town-dark town-dashed" />
              )}
            </ul>
            <p className="mt-6 text-[var(--on-dark)]">The dashed ring on the map stands for the surrounding areas.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="book-h" className="mx-auto max-w-6xl px-5 pb-16">
        <div className="card-overlap grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h2 id="book-h" className="text-2xl sm:text-3xl">
              Booking a visit
            </h2>
            <p className="mt-2 text-[var(--muted)]">{siteConfig.hours}.</p>
          </div>
          <a href={siteConfig.tel} className="btn btn-ghost text-[var(--brand)]">
            Call {siteConfig.phone}
          </a>
        </div>
      </section>

      <QuoteCta />
    </>
  );
}
