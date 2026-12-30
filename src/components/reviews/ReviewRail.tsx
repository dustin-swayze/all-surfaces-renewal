import { useEffect, useRef, useState } from 'react';
import type { Review } from '../../types';
import { ReviewCard } from './ReviewCard';

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

/**
 * Reviews as a row you swipe (touch, trackpad) or page with the buttons.
 * Nothing moves on its own. The row is a focusable region, so arrow keys
 * scroll it too. Buttons use aria-disabled (not disabled) at the ends, so
 * focus never drops to the page when one runs out.
 */
export function ReviewRail({ reviews, label }: { reviews: Review[]; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [scrollable, setScrollable] = useState(true);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = el.scrollWidth - el.clientWidth;
      setScrollable(max > 4);
      setAtStart(el.scrollLeft <= 4);
      setAtEnd(el.scrollLeft >= max - 4);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', schedule);
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reviews.length]);

  function page(dir: 1 | -1) {
    const el = scroller.current;
    if (!el) return;
    if ((dir < 0 && atStart) || (dir > 0 && atEnd)) return;
    // A whole view at a time: as many cards as are fully showing (at least one).
    const card = el.querySelector('li');
    const pitch = card ? card.getBoundingClientRect().width + 20 : 0;
    const step = pitch ? Math.max(1, Math.floor((el.clientWidth + 20 - 8) / pitch + 0.05)) * pitch : el.clientWidth * 0.85;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * step, behavior: reduce ? 'auto' : 'smooth' });
  }

  return (
    <div>
      {scrollable ? (
        <div className="mb-4 flex justify-end gap-2">
          <button type="button" className="rail-btn" aria-label="Previous reviews" aria-disabled={atStart} onClick={() => page(-1)}>
            <Chevron dir="left" />
          </button>
          <button type="button" className="rail-btn" aria-label="Next reviews" aria-disabled={atEnd} onClick={() => page(1)}>
            <Chevron dir="right" />
          </button>
        </div>
      ) : null}
      <div ref={scroller} className="rail" role="region" aria-label={label} tabIndex={0}>
        <ul>
          {reviews.map((r) => (
            <li key={r.id}>
              <ReviewCard review={r} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
