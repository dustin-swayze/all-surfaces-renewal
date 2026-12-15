import type { ReactNode } from 'react';

/**
 * Page header for every inner page: a small tag, the one <h1>, an optional
 * lead, on the faint tile-grid motif. Put the page's single highlighted
 * phrase inside the title as <span className="hl">…</span>.
 */
export function PageIntro({
  tag,
  title,
  lead,
  children,
}: {
  tag: string;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="tile-motif">
      <div className="mx-auto max-w-6xl px-5 py-12 md:py-16">
        <p className="tag">{tag}</p>
        <h1 className="mt-3 max-w-[20ch] text-[2.3rem] font-semibold sm:text-5xl">{title}</h1>
        {lead ? <p className="lead mt-4">{lead}</p> : null}
        {children}
      </div>
    </section>
  );
}
