import type { ReactNode } from 'react';

export interface ProcessStep {
  title: string;
  body: ReactNode;
}

/**
 * Numbered steps joined by a line. As the list scrolls through the viewport
 * the line draws (down on phones, across on wider screens) and each number
 * fills when the line reaches it: CSS scroll-driven animation only, inside
 * @supports and prefers-reduced-motion (see .process in index.css). Without
 * support, or with reduced motion, the line is simply drawn and numbers filled.
 *
 * Works on light sections and inside an `.on-dark` band. The <ol> carries the
 * order for screen readers; the drawn numbers are decorative.
 */
export function ProcessSteps({
  steps,
  headingLevel = 3,
  className = '',
}: {
  steps: ProcessStep[];
  headingLevel?: 2 | 3;
  className?: string;
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <ol className={`process ${className}`}>
      {steps.map((s, i) => (
        <li key={s.title} className="process-step">
          <span className="process-dot" data-n={i + 1} aria-hidden="true">
            {i + 1}
          </span>
          <H className="text-xl">{s.title}</H>
          <p className="process-body mt-1">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}
