import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { SiteHeader } from '../components/site/SiteHeader';
import { SiteFooter } from '../components/site/SiteFooter';
import { MobileBar } from '../components/site/MobileBar';
import { usePageMeta } from '../hooks/usePageMeta';
import { metaFor } from '../routes';

/**
 * Shared page chrome: skip link, header, <main>, footer and the phone-only
 * call/quote bar. Not on the quote page: its "Get a quote" would lead back to
 * the same page while covering Continue and the box being typed in, and the
 * page has its own call card.
 *
 * On client-side navigation it scrolls to the top (or to #hash), moves focus
 * to <main> so screen readers start on the new page, and updates the head.
 * Back/forward (POP) leaves scrolling to the browser.
 */
export function Layout() {
  const { pathname, hash } = useLocation();
  const navType = useNavigationType();
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  usePageMeta(metaFor(pathname));
  const bar = pathname !== '/quote';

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
      window.scrollTo(0, 0);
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
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
      {bar ? <MobileBar /> : null}
    </div>
  );
}
