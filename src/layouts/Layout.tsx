import { Component, Suspense, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { SiteHeader } from '../components/site/SiteHeader';
import { SiteFooter } from '../components/site/SiteFooter';
import { MobileBar } from '../components/site/MobileBar';
import { usePageMeta } from '../hooks/usePageMeta';
import { metaFor } from '../routes';
import { siteConfig } from '../data/site';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * A page whose code doesn't arrive (the signal dropped, or the site was updated
 * while it was open and the old files are gone) shows this instead of an empty
 * screen: a plain sentence, the phone number and a way to load it again.
 */
class PageLoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="mx-auto max-w-2xl px-5 py-20">
        <h1 className="text-3xl">This page didn't load</h1>
        <p className="mt-4 text-lg">
          The connection may have dropped, or the site was just updated. Please load it again, or call us at{' '}
          <a href={siteConfig.tel} className="font-semibold text-[var(--brand)] underline">
            {siteConfig.phone}
          </a>
          .
        </p>
        <button type="button" className="btn btn-main mt-8" onClick={() => window.location.reload()}>
          Load again
        </button>
      </section>
    );
  }
}

/**
 * Shared page chrome: skip link, header, <main>, footer and the phone-only
 * call/quote bar. Not on the quote page: its "Get a quote" would lead back to
 * the same page while covering Continue and the box being typed in, and the
 * page has its own call card.
 *
 * On client-side navigation it scrolls to the top (or to #hash), moves focus
 * to <main> so screen readers start on the new page, and updates the head.
 * Back/forward (POP) returns to the place the visitor left on that page.
 */
export function Layout() {
  const { pathname, hash, key } = useLocation();
  const navType = useNavigationType();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  usePageMeta(metaFor(pathname));
  const bar = pathname !== '/quote';

  // Back and Forward return to the same place on the page. The position is kept for
  // each history entry, because the browser's own restoring can run while the page
  // being left is still on screen (often too short to scroll that far).
  useEffect(() => {
    const store = `scroll-y:${key}`;
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // Once the address is another page's, this one is on its way out: a scroll now
        // comes from the swap (a shorter page for a moment), not from the visitor.
        if (window.location.pathname !== pathname) return;
        try {
          sessionStorage.setItem(store, String(Math.round(window.scrollY)));
        } catch {
          // storage blocked: the browser's own restoring still applies
        }
      });
    };
    window.addEventListener('scroll', save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', save);
    };
  }, [key, pathname]);
  useIsoLayoutEffect(() => {
    if (first.current || navType !== 'POP') return; // a reload is left to the browser
    let saved: string | null = null;
    try {
      saved = sessionStorage.getItem(`scroll-y:${key}`);
    } catch {
      return;
    }
    // A jump, not the site's smooth scrolling: gliding past every photo would load them all.
    if (saved !== null) window.scrollTo({ top: Number(saved), behavior: 'instant' });
    // Only when the history entry changes; the page is already drawn in this frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (navType === 'POP') return;
    const target = hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
    if (target) {
      target.scrollIntoView();
    } else {
      // A jump: the site's smooth scrolling would glide up the new page, and a Back
      // pressed while it still runs would land a few pixels short.
      window.scrollTo({ top: 0, behavior: 'instant' });
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [pathname, hash, navType]);

  return (
    <div className={bar ? 'site has-bar' : 'site'}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" ref={mainRef} tabIndex={-1}>
        {/* Pages are code-split. The first page is loaded before hydration and later
            navigations are transitions, so this fallback only shows in `npm run dev`. */}
        <Suspense fallback={<div className="min-h-[70vh]" aria-busy="true" />}>
          {/* Inside Suspense, so the page on screen stays while the next one's code
              arrives; keyed by address, so a failed page doesn't follow the visitor. */}
          <PageLoadBoundary key={pathname}>
            <Outlet />
          </PageLoadBoundary>
        </Suspense>
      </main>
      <SiteFooter />
      {bar ? <MobileBar /> : null}
    </div>
  );
}
