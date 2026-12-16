import { useEffect, useId, useRef, useState, type PointerEvent, type SyntheticEvent } from 'react';
import { imgAttrs } from '../../lib/images';

interface Photo {
  src: string;
  alt: string;
}

interface BeforeAfterProps {
  before: Photo;
  after: Photo;
  /** Accessible name for the slider, e.g. "Before and after: green tub refinished white". */
  label: string;
  /** CSS width the photos are shown at, for srcset. */
  sizes: string;
  /** Tailwind aspect class for the frame. */
  aspect?: string;
  /** The page's largest image: load eagerly at high priority. */
  priority?: boolean;
  /** Play the one-time glide that shows the divider can move (home hero only). */
  hint?: boolean;
  className?: string;
  /**
   * Size the frame to the after photo once it loads (photos from the dashboard
   * have unknown proportions). Only for frames that aren't in the first paint,
   * like the gallery lightbox, because it changes the frame's height.
   */
  fitToAfter?: boolean;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/** Give a frame the loaded photo's proportions (CSSOM, so the CSP allows it). */
export function fitFrame(e: SyntheticEvent<HTMLImageElement>, frame: HTMLElement | null) {
  const img = e.currentTarget;
  if (frame && img.naturalWidth && img.naturalHeight) {
    frame.style.setProperty('aspect-ratio', `${img.naturalWidth} / ${img.naturalHeight}`);
  }
}
const STEP = 5;

function valueText(v: number) {
  if (v <= 0) return 'After photo only';
  if (v >= 100) return 'Before photo only';
  return `${v}% before, ${100 - v}% after`;
}

/**
 * Before/after comparison. The real control is a native <input type="range">
 * (visually hidden, focusable), so arrow keys, Home/End and screen readers work
 * without any custom ARIA. Pointer users can drag the divider, or tap anywhere
 * on the photo to move it there (a single-pointer alternative to dragging,
 * WCAG 2.5.7). On touch, a vertical swipe still scrolls the page.
 *
 * The divider position lives in the --pos custom property, set through CSSOM
 * (the CSP blocks inline style attributes). Without JavaScript the photo
 * shows half before, half after.
 */
export function BeforeAfter({
  before,
  after,
  label,
  sizes,
  aspect = 'aspect-[4/5]',
  priority = false,
  hint = false,
  className = '',
  fitToAfter = false,
}: BeforeAfterProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [value, setValue] = useState(50);
  const helpId = useId();

  const stopHint = () => rootRef.current?.classList.remove('is-hinting');

  const moveTo = (pct: number) => {
    const p = clamp(pct);
    frameRef.current?.style.setProperty('--pos', `${p.toFixed(2)}%`);
    setValue(Math.round(p / STEP) * STEP);
  };

  const pctAt = (clientX: number) => {
    const r = frameRef.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * 100;
  };

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stopHint();
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    if (e.pointerType === 'mouse') {
      e.preventDefault(); // no text selection while dragging
      inputRef.current?.focus({ preventScroll: true });
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current.moved = true;
      moveTo(pctAt(e.clientX));
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.moved) {
      // Touch and pen: decide between "compare" and "scroll the page".
      const dx = Math.abs(e.clientX - g.x);
      const dy = Math.abs(e.clientY - g.y);
      if (dx < 6 && dy < 6) return;
      if (dy > dx) {
        gesture.current = null;
        return;
      }
      g.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    moveTo(pctAt(e.clientX));
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (g && g.id === e.pointerId && !g.moved) moveTo(pctAt(e.clientX)); // a tap moves the divider there
    gesture.current = null;
  }

  // One-time hint, only when it's on screen and the visitor hasn't asked for less motion.
  useEffect(() => {
    const el = rootRef.current;
    if (!hint || !el) return;
    if (!window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    if (typeof CSS === 'undefined' || !('registerProperty' in CSS) || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((en) => en.isIntersecting)) {
          el.classList.add('is-hinting');
          io.disconnect();
        }
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    const onEnd = (ev: AnimationEvent) => {
      if (ev.animationName === 'ba-hint') el.classList.remove('is-hinting');
    };
    el.addEventListener('animationend', onEnd);
    return () => {
      io.disconnect();
      el.removeEventListener('animationend', onEnd);
    };
  }, [hint]);

  const b = imgAttrs(before.src, sizes);
  const a = imgAttrs(after.src, sizes);
  // Only the base (after) photo is the page's largest image; it alone gets high
  // fetch priority and the <link rel=preload> prerender.mjs adds.
  const loadAfter = priority
    ? ({ loading: 'eager', fetchpriority: 'high' } as Record<string, string>)
    : ({ loading: 'lazy' } as Record<string, string>);
  const loadBefore = { loading: priority ? 'eager' : 'lazy' } as Record<string, string>;

  return (
    <div ref={rootRef} className={`ba ${className}`}>
      <div
        ref={frameRef}
        className={`ba-frame ${aspect}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (gesture.current = null)}
      >
        <div className="ba-layer ba-after">
          <img
            {...a}
            {...loadAfter}
            alt={after.alt}
            decoding="async"
            draggable={false}
            onLoad={fitToAfter ? (e) => fitFrame(e, frameRef.current) : undefined}
          />
          <span className="ba-label" aria-hidden="true">
            After
          </span>
        </div>
        <div className="ba-layer ba-before">
          <img {...b} {...loadBefore} alt={before.alt} decoding="async" draggable={false} />
          <span className="ba-label" aria-hidden="true">
            Before
          </span>
        </div>
        <div className="ba-divider" aria-hidden="true">
          <span className="ba-knob">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
            </svg>
          </span>
        </div>
        <input
          ref={inputRef}
          className="ba-range"
          type="range"
          min={0}
          max={100}
          step={STEP}
          value={value}
          aria-label={label}
          aria-valuetext={valueText(value)}
          aria-describedby={helpId}
          onChange={(e) => {
            stopHint();
            moveTo(Number(e.target.value));
          }}
          onFocus={stopHint}
        />
      </div>
      <p id={helpId} className="sr-only">
        Use the left and right arrow keys to move the divider between the before and after photos.
      </p>
    </div>
  );
}
