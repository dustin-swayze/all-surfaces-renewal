import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { App, pageFor, type Pages } from './App';
import { About } from './pages/About';
import { BeforeYouBook } from './pages/BeforeYouBook';
import { Gallery } from './pages/Gallery';
import { Home } from './pages/Home';
import { LeaveReview } from './pages/LeaveReview';
import { NotFound } from './pages/NotFound';
import { Quote } from './pages/Quote';
import { Reviews } from './pages/Reviews';
import { ServiceArea } from './pages/ServiceArea';
import { Services } from './pages/Services';
import { NOT_FOUND, ROUTES, canonicalFor, type RouteMeta } from './routes';
import { structuredData } from './seo';

// Eager imports: renderToString can't wait for lazy() chunks, and every route
// must prerender in full. The browser entry (main.tsx) code-splits instead.
const pages: Pages = { Home, Services, BeforeYouBook, Gallery, About, ServiceArea, Reviews, Quote, LeaveReview, NotFound };

/**
 * Build-time entry: scripts/prerender.mjs imports this (after `vite build --ssr`)
 * and writes one static HTML file per route. Not shipped to the browser.
 */
export function render(path: string): string {
  return renderToString(
    <StrictMode>
      <StaticRouter location={path}>
        <App pages={pages} />
      </StaticRouter>
    </StrictMode>,
  );
}

export { NOT_FOUND, ROUTES, canonicalFor, pageFor, structuredData };
export type { RouteMeta };
