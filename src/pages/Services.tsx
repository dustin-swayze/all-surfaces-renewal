import { Link } from 'react-router-dom';
import { ProcessSteps } from '../components/motion/ProcessSteps';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { services } from '../data/services';
import { useGalleryItems } from '../hooks/useGalleryItems';
import { imgAttrs } from '../lib/images';
import type { GalleryCategory } from '../types';

const MATERIALS = ['Porcelain', 'Fiberglass', 'Acrylic', 'Cultured marble', 'Laminate', 'Tile'];

/** Which gallery filter shows each service's own jobs, and what to call them. */
const JOBS_FOR: Record<string, { category: GalleryCategory; noun: string }> = {
  'bathtub-refinishing': { category: 'bathtub', noun: 'bathtub' },
  'countertop-resurfacing': { category: 'countertop', noun: 'countertop' },
  'sink-repair': { category: 'sink', noun: 'sink' },
  'bathroom-surface-restoration': { category: 'bathroom', noun: 'tile and surround' },
  'chip-crack-repair': { category: 'repair', noun: 'repair' },
};

export function Services() {
  const { items } = useGalleryItems();
  const jobsFor = (serviceId: string) => {
    const j = JOBS_FOR[serviceId];
    if (!j) return null;
    const count = items.filter((i) => i.category === j.category).length;
    return count > 0 ? { ...j, count } : null;
  };

  return (
    <>
      <PageIntro
        title={
          <>
            Repair and refinishing, <span className="hl">in your home</span>
          </>
        }
        lead="Six kinds of work, all done on the surface you already have. No demolition and nothing to haul away."
      />

      <nav aria-label="Services on this page" className="mx-auto max-w-6xl px-5">
        <ul className="flex flex-wrap gap-2">
          {services.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="chip">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8">
        {services.map((s, i) => (
          <article
            key={s.id}
            id={s.id}
            aria-labelledby={`${s.id}-h`}
            className="grid scroll-mt-6 gap-10 border-t border-[var(--line)] py-12 md:grid-cols-2 md:items-center"
          >
            <div className={i % 2 ? 'md:order-2' : undefined}>
              <h2 id={`${s.id}-h`} className="text-3xl">
                {s.title}
              </h2>
              <p className="lead mt-3">{s.short}</p>
              <p className="mt-3 max-w-[36rem]">{s.long}</p>
              <ul className="ticks mt-5">
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <div className="mt-5 grid justify-items-start">
                <Link to={`/quote?service=${s.id}`} className="arrow-link tap font-semibold underline">
                  Ask about {s.title.toLowerCase()}{'\u00a0'}
                  <span className="arr" aria-hidden="true">
                    →
                  </span>
                </Link>
                {(() => {
                  const jobs = jobsFor(s.id);
                  return jobs ? (
                    <Link to={`/gallery?type=${jobs.category}`} className="arrow-link tap text-[var(--muted)] underline">
                      See our {jobs.count} {jobs.noun} {jobs.count === 1 ? 'job' : 'jobs'}{'\u00a0'}
                      <span className="arr" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  ) : null;
                })()}
              </div>
            </div>
            {s.photo ? (
              <div className="photo-stack">
                <div className="photo aspect-[4/3]">
                  <img
                    {...imgAttrs(`/images/gallery/${s.photo.file}`, '(min-width: 768px) 50vw, 100vw')}
                    alt={s.photo.alt}
                    className={s.photo.cropLow ? 'crop-low' : undefined}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              </div>
            ) : (
              <div className="card-plain">
                <p className="tag">Surfaces we work on</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {MATERIALS.map((m) => (
                    <li key={m} className="town">
                      {m}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        ))}
      </div>

      <section aria-labelledby="how-h" className="on-dark bg-[var(--brand)] text-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="how-h" className="text-3xl sm:text-4xl">
            Repair first, then a new finish
          </h2>
          <ProcessSteps
            className="mt-8"
            steps={[
              { title: 'Fix the damage', body: 'Chips are filled and cracks repaired before any finish goes on.' },
              { title: 'Bond a new finish', body: 'A durable coating goes over your existing surface. No demolition.' },
              {
                title: 'Match your room',
                body: 'White, or a custom color: red, stone-look and gray are all in the gallery.',
              },
            ]}
          />
          <Link to="/before-you-book#peeling" className="arrow-link tap mt-8 font-semibold text-white underline">
            Peeling, cure time and fumes, answered{'\u00a0'}
            <span className="arr" aria-hidden="true">
              →
            </span>
          </Link>
        </div>
      </section>

      <QuoteCta />
    </>
  );
}
