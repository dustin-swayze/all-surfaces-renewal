import type { ReactNode } from 'react';
import { OwnerFact, OwnerNote } from '../components/site/OwnerNote';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { OWNER_FACTS, SHOWS } from '../data/owner-facts';
import { siteConfig } from '../data/site';

/**
 * The questions to ask any refinisher, with our answers. Each section answers
 * one of the things people complain about most in public reviews of
 * refinishers: peeling, calls not returned, warranties that don't hold, fumes,
 * no idea of cost or how long the tub is out of use.
 *
 * Facts only the owner can give (prices, cure time, warranty terms, prep steps)
 * live in src/data/owner-facts.ts. Until one is confirmed, previews show a
 * dashed note where it goes and production leaves it out, along with any
 * question that has no answer without it (cost, warranty: see SHOWS).
 * The national costs column names its source in its heading, and needs the
 * owner's yes before production shows it.
 */

const COST_SOURCE = 'https://www.thisoldhouse.com/bathrooms/bathtub-refinishing-cost';

const ALL_SECTIONS = [
  { id: 'hearing-back', label: 'Hearing back', shown: true },
  { id: 'cost', label: 'Cost', shown: SHOWS.costQuestion },
  { id: 'peeling', label: 'Peeling', shown: true },
  { id: 'using-it', label: 'Using it again', shown: true },
  { id: 'fumes', label: 'Fumes', shown: true },
  { id: 'warranty', label: 'Warranty', shown: SHOWS.warrantyQuestion },
  { id: 'compared', label: 'Other options', shown: true },
  { id: 'care', label: 'Looking after it', shown: true },
] as const;

type SectionId = (typeof ALL_SECTIONS)[number]['id'];
const SECTIONS = ALL_SECTIONS.filter((s) => s.shown);

const OPTIONS = [
  {
    name: 'Refinishing',
    note: 'what we do',
    cost: '$335–$630',
    tub: 'Stays where it is. Repaired, then given a new finish.',
  },
  { name: 'Acrylic liner', cost: '$1,700–$2,500', tub: 'Stays, covered by an acrylic shell made to fit it.' },
  { name: 'Replacement', cost: '$1,400–$10,500', tub: 'Torn out with its plumbing, and a new tub fitted.' },
  { name: 'DIY kit', cost: 'Under $100', tub: 'Stays. You do the cleaning, prep and coating yourself.' },
];

const CARE = [
  'Clean it with a soft cloth or sponge and a non-abrasive, bleach-free cleaner.',
  'No scouring powder, steel wool or scrubbing pads.',
  'No suction-cup bath mats. They hold water against the finish and pull at it when lifted.',
  "Don't leave wet sponges, bottles or mats sitting on the surface.",
  'Get a dripping faucet fixed. Water running over one spot wears the finish.',
];

function Question({ id, title, children }: { id: SectionId; title: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-h`}
      className="grid scroll-mt-6 gap-x-12 gap-y-4 border-t border-[var(--line)] py-10 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]"
    >
      <h2 id={`${id}-h`} className="text-[1.75rem] leading-tight sm:text-3xl">
        {title}
      </h2>
      <div className="answer">{children}</div>
    </section>
  );
}

function PrintCare() {
  return (
    <button
      type="button"
      className="btn btn-ghost no-print mt-6 text-[var(--brand)]"
      onClick={() => {
        const root = document.documentElement;
        root.dataset.print = 'care';
        window.addEventListener('afterprint', () => delete root.dataset.print, { once: true });
        window.print();
      }}
    >
      Print this list
    </button>
  );
}

export function BeforeYouBook() {
  return (
    <>
      <PageIntro
        title={
          <>
            Straight answers <span className="hl">before you book</span>
          </>
        }
        lead="The questions to ask any refinisher before you let them near your tub, with our answers. Most bad reviews of refinishing come down to the same few things, so those come first."
      />

      <nav aria-label="On this page" className="mx-auto max-w-6xl px-5">
        <ul className="flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="chip">
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mx-auto max-w-6xl px-5 pb-16 pt-8">
        <Question id="hearing-back" title="Will you get back to me?">
          <p>
            Yes. We reply to most requests within one business day, by phone, text or email, whichever you pick on
            the quote form.
          </p>
          <p>
            If it&apos;s urgent, or you haven&apos;t heard from us, call{' '}
            <a href={siteConfig.tel} className="font-semibold underline">
              {siteConfig.phone}
            </a>
            . A call is the quickest way to reach us.
          </p>
          <OwnerFact fact="appointmentConfirm" />
        </Question>

        {SHOWS.costQuestion ? (
          <Question id="cost" title="What will it cost?">
            <p>
              It depends on the surface, its size, how much repair it needs and the color you want, so every job gets
              its own free quote.{__QUOTE_PHOTOS__ ? ' Photos with your request help us see the job sooner.' : ''}
            </p>
            <OwnerFact fact="startingPrices" />
            <p>
              <a href="#compared" className="underline">
                How refinishing compares with a liner, a new tub or a kit
              </a>
              .
            </p>
          </Question>
        ) : null}

        <Question id="peeling" title="Will it peel?">
          <p>
            Peeling is one of the most common complaints about tub refinishing, and it nearly always comes down to
            preparation. A new finish only holds on a surface that is completely clean, dry and properly prepared.
            Soap scum, old caulk or moisture left underneath will make it lift.
          </p>
          <p>That&apos;s why the work starts with repairs and prep, before any coating goes on.</p>
          <OwnerFact fact="prepSteps" />
          <p>
            After that it comes down to care:{' '}
            <a href="#care" className="underline">
              looking after it
            </a>
            .
          </p>
        </Question>

        <Question id="using-it" title="When can I use it again?">
          <p>
            Not straight away. The new finish needs time to harden before it gets wet or takes weight, so plan for
            that bathroom or counter to be out of use until then.
          </p>
          <OwnerFact fact="cureTime" />
        </Question>

        <Question id="fumes" title="What about the smell?">
          <p>Refinishing coatings give off fumes while they go on and while they cure.</p>
          <OwnerFact fact="fumes" />
          <p>
            If anyone at home has asthma or breathing problems, or you keep birds, mention it when you book so you can
            plan around the work.
          </p>
        </Question>

        {SHOWS.warrantyQuestion ? (
          <Question id="warranty" title="What does the warranty cover?">
            <OwnerFact fact="warranty" />
            <p>
              Whoever you hire, ask for the warranty in writing before the work starts, including what would void it.
            </p>
          </Question>
        ) : null}

        <Question id="compared" title="Refinish, line, replace or do it yourself?">
          <p>Refinishing keeps your tub and gives it a new surface. Here is how it compares with the other options.</p>
          <div className="compare-wrap">
            <table className="compare">
              <caption className="sr-only">
                {SHOWS.costColumn
                  ? 'Ways to deal with a worn tub, with national average costs (not our prices)'
                  : 'Ways to deal with a worn tub'}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Option</th>
                  {SHOWS.costColumn ? (
                    <th scope="col">
                      National average
                      <span className="compare-src">
                        <a href={COST_SOURCE} className="underline" rel="noreferrer">
                          This Old House
                        </a>
                        , March{'\u00a0'}2026
                      </span>
                    </th>
                  ) : null}
                  <th scope="col">Your tub</th>
                </tr>
              </thead>
              <tbody>
                {OPTIONS.map((o) => (
                  <tr key={o.name} className={o.note ? 'is-ours' : undefined}>
                    <th scope="row">
                      {o.name}
                      {o.note ? <span className="compare-note">{o.note}</span> : null}
                    </th>
                    {SHOWS.costColumn ? <td className="whitespace-nowrap">{o.cost}</td> : null}
                    <td>{o.tub}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {SHOWS.costColumn ? (
            <p className="text-[0.95rem] text-[var(--muted)]">
              Those are national figures, not our prices. Your quote depends on the surface.
            </p>
          ) : null}
          {OWNER_FACTS.nationalCostsOk === null ? <OwnerNote fact="nationalCostsOk" /> : null}
          <h3 className="mt-4 text-xl">When a new tub is the better buy</h3>
          <p>
            Refinishing renews the surface. It can&apos;t fix what&apos;s underneath, so it&apos;s usually the wrong
            choice when:
          </p>
          <ul className="ticks">
            <li>the tub flexes or moves when you stand in it, so a crack keeps coming back;</li>
            <li>water has gotten under it and the floor is soft;</li>
            <li>you want a different size or shape, or the drain in a different place.</li>
          </ul>
          <p>Then a new tub is worth the money.</p>
        </Question>

        <Question id="care" title="Looking after it">
          <p>A refinished surface lasts longest when it&apos;s cleaned gently. Keep this list by the tub:</p>
          <ul className="ticks">
            {CARE.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <OwnerFact fact="careExtra" />
          <p className="print-only">
            {siteConfig.name} · {siteConfig.phone} · allsurfacefix.com
          </p>
          <PrintCare />
        </Question>
      </div>

      <QuoteCta answersLink={false} />
    </>
  );
}
