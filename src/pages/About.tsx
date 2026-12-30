import { Link } from 'react-router-dom';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { OwnerNote } from '../components/site/OwnerNote';
import { OWNER_FACTS } from '../data/owner-facts';
import { smsHref, siteConfig } from '../data/site';
import { imgAttrs } from '../lib/images';
import { keepNames } from '../lib/keep-names';

export function About() {
  return (
    <>
      <PageIntro
        title={
          <>
            A local refinishing trade, <span className="hl">{siteConfig.years} years</span> in
          </>
        }
        lead={keepNames(`${siteConfig.name} repairs and refinishes bathtubs, tile surrounds, sinks and countertops in homes across the Tri-Cities.`)}
      />

      <section className="mx-auto grid max-w-6xl gap-14 px-5 pb-16 md:grid-cols-[1fr_1.15fr]">
        <figure className="self-start">
          <div className="photo-stack">
            <div className="photo aspect-[4/3]">
              <img
                {...imgAttrs('/images/gallery/showcase-03-clawfoot-red.jpg', '(min-width: 768px) 45vw, 100vw')}
                alt="Clawfoot tub refinished red outside, with custom feet"
                loading="lazy"
                decoding="async"
              />
            </div>
          </div>
          <figcaption className="mt-9 text-[0.95rem] text-[var(--muted)]">
            A plain white clawfoot tub, refinished red with custom feet.
          </figcaption>
        </figure>

        <div>
          <h2 className="text-2xl sm:text-3xl">Why refinish instead of replace</h2>
          <p className="mt-3 max-w-[36rem]">
            Refinishing keeps the fixture you already have and gives it a new, durable surface, for a fraction of what
            a replacement costs. There&apos;s no demolition, and no new tub or counter to buy.
          </p>

          <h2 className="mt-10 text-2xl sm:text-3xl">How we work</h2>
          <ul className="ticks mt-3 max-w-[36rem]">
            <li>We fix the damage first: chips filled, cracks repaired.</li>
            <li>
              The new finish is bonded over your existing surface, and color-matched where a repair needs to blend in.
            </li>
            <li>
              We use professional-grade products made for each material: porcelain, fiberglass, acrylic, cultured
              marble, laminate and tile.
            </li>
            <li>
              Not just white. Clawfoot tubs in red or a stone finish, sinks in gray:{' '}
              <Link to="/gallery" className="underline">
                see the gallery
              </Link>
              .
            </li>
          </ul>

          {OWNER_FACTS.owner ? (
            <figure className="owner-card mt-10">
              {OWNER_FACTS.owner.photo ? (
                <img
                  src={OWNER_FACTS.owner.photo}
                  alt={OWNER_FACTS.owner.photoAlt ?? OWNER_FACTS.owner.name}
                  width={160}
                  height={160}
                  loading="lazy"
                  decoding="async"
                />
              ) : null}
              <blockquote>
                <p>{OWNER_FACTS.owner.words}</p>
              </blockquote>
              <figcaption>{OWNER_FACTS.owner.name}</figcaption>
            </figure>
          ) : (
            <OwnerNote fact="owner" className="placeholder mt-10" />
          )}
        </div>
      </section>

      <section id="contact" aria-labelledby="reach-h" className="on-dark scroll-mt-6 bg-[var(--brand)] text-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 id="reach-h" className="text-3xl sm:text-4xl">
            Hours and how to reach us
          </h2>
          <dl className="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="tag">Call</dt>
              <dd className="mt-2">
                <a href={siteConfig.tel} className="tap text-xl font-semibold">
                  {siteConfig.phone}
                </a>
              </dd>
            </div>
            <div>
              <dt className="tag">Text</dt>
              <dd className="mt-2 text-[var(--on-dark)]">
                {smsHref() ? (
                  <>
                    <a href={smsHref()!} className="tap text-xl font-semibold text-white">
                      {OWNER_FACTS.textNumber}
                    </a>
                    <span className="block">A photo of the surface helps.</span>
                  </>
                ) : (
                  <>
                    Choose “Text message” on the{' '}
                    <Link to="/quote" className="underline">
                      quote form
                    </Link>{' '}
                    and we&apos;ll text you back.
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt className="tag">Email</dt>
              <dd className="mt-2">
                <a href={`mailto:${siteConfig.email}`} className="tap break-all underline">
                  {siteConfig.email}
                </a>
              </dd>
            </div>
            <div>
              <dt className="tag">Hours</dt>
              <dd className="mt-2 text-[var(--on-dark)]">{siteConfig.hours}</dd>
            </div>
          </dl>
        </div>
      </section>

      <QuoteCta />
    </>
  );
}
