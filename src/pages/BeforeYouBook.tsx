import type { ReactNode } from 'react';
import { PageIntro } from '../components/site/PageIntro';
import { QuoteCta } from '../components/site/QuoteCta';
import { siteConfig } from '../data/site';

/**
 * The questions to ask any refinisher, with our answers. Each section answers
 * one of the things people complain about most in public reviews of
 * refinishers: peeling, calls not returned, warranties that don't hold, fumes,
 * no idea of cost or how long the tub is out of use.
 *
 * Facts only the owner can give (prices, cure time, warranty terms, prep steps)
 * are dashed placeholders until confirmed; see docs/redesign-build-2026-12.md.
 * The cost table quotes one national source, with its date and a link.
 */

const COST_SOURCE = 'https://www.thisoldhouse.com/bathrooms/bathtub-refinishing-cost';

const SECTIONS = [
  { id: 'hearing-back', label: 'Hearing back' },
  { id: 'cost', label: 'Cost' },
  { id: 'peeling', label: 'Peeling' },
  { id: 'using-it', label: 'Using it again' },
  { id: 'fumes', label: 'Fumes' },
  { id: 'warranty', label: 'Warranty' },
  { id: 'compared', label: 'Other options' },
  { id: 'care', label: 'Looking after it' },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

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

/** A fact only the owner can give. Shown as a dashed box until it's confirmed. */
function ToConfirm({ children }: { children: ReactNode }) {
  return <p className="placeholder placeholder-sm">[{children}, to confirm with the owner.]</p>;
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
          <ToConfirm>How we confirm the appointment before the day</ToConfirm>
        </Question>

        <Question id="cost" title="What will it cost?">
          <p>
            It depends on the surface, its size, how much repair it needs and the color you want, so every job gets
            its own free quote. Photos with your request help us see the job sooner.
          </p>
          <ToConfirm>Where prices start for a standard tub, a tile surround and a countertop</ToConfirm>
          <p>
            <a href="#compared" className="underline">
              How refinishing compares with a liner, a new tub or a kit
            </a>
            .
          </p>
        </Question>

        <Question id="peeling" title="Will it peel?">
          <p>
            Peeling is one of the most common complaints about tub refinishing, and it nearly always comes down to
            preparation. A new finish only holds on a surface that is completely clean, dry and properly prepared.
            Soap scum, old caulk or moisture left underneath will make it lift.
          </p>
          <p>That&apos;s why the work starts with repairs and prep, before any coating goes on.</p>
          <ToConfirm>Our prep steps, in order, and the coating we use</ToConfirm>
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
          <ToConfirm>Hours until the first shower or bath, and until a countertop can be used</ToConfirm>
        </Question>

        <Question id="fumes" title="What about the smell?">
          <p>Refinishing coatings give off fumes while they go on and while they cure.</p>
          <ToConfirm>
            How we ventilate the room, whether you need to be out of the house, and how long the smell lasts
          </ToConfirm>
          <p>
            If anyone at home has asthma or breathing problems, or you keep birds, mention it when you book so you can
            plan around the work.
          </p>
        </Question>

        <Question id="warranty" title="What does the warranty cover?">
          <ToConfirm>How long the warranty runs, what it covers, what it doesn&apos;t, and where it&apos;s written down</ToConfirm>
          <p>
            Whoever you hire, ask for the warranty in writing before the work starts, including what would void it.
          </p>
        </Question>

        <Question id="compared" title="Refinish, line, replace or do it yourself?">
          <p>Refinishing keeps your tub and gives it a new surface. Here is how it compares with the other options.</p>
          <div className="compare-wrap">
            <table className="compare">
              <caption className="sr-only">Ways to deal with a worn tub, with typical national costs</caption>
              <thead>
                <tr>
                  <th scope="col">Option</th>
                  <th scope="col">Typical cost</th>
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
                    <td className="whitespace-nowrap">{o.cost}</td>
                    <td>{o.tub}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[0.95rem] text-[var(--muted)]">
            Typical costs are national figures from{' '}
            <a href={COST_SOURCE} className="underline" rel="noreferrer">
              This Old House&apos;s bathtub refinishing cost guide
            </a>{' '}
            (updated March 2026), not our prices. Your quote depends on the surface.
          </p>
        </Question>

        <Question id="care" title="Looking after it">
          <p>A refinished surface lasts longest when it&apos;s cleaned gently. Keep this list by the tub:</p>
          <ul className="ticks">
            {CARE.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <ToConfirm>Anything our coating needs on top of this, and how soon after the job it can be cleaned</ToConfirm>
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
