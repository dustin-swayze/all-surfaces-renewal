import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { TriCitiesMap } from '../components/TriCitiesMap';
import { siteConfig, TOWNS } from '../data/site';

export function ServiceArea() {
  return (
    <>
      <PageIntro
        tag="Service area"
        title={
          <>
            Serving <span className="hl">the Tri-Cities</span> and the surrounding areas
          </>
        }
        lead="We come to your home in Johnson City, Kingsport, Bristol and nearby towns. Not sure whether you're in range? Call and ask."
      />

      <section aria-labelledby="where-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-20 pt-16 md:grid-cols-2 md:items-center">
          <TriCitiesMap className="reveal mx-auto w-full max-w-md text-white" />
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
              <li className="town-dark town-dashed">Surrounding towns [list to confirm with the owner]</li>
            </ul>
            <p className="mt-6 text-[var(--on-dark)]">The dashed ring on the map stands for the surrounding areas.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="book-h" className="mx-auto max-w-6xl px-5 pb-16">
        <div className="card-overlap reveal grid gap-6 md:grid-cols-[1fr_auto] md:items-center">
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
