import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { App } from './App';
import { NOT_FOUND, ROUTES, canonicalFor, type RouteMeta } from './routes';
import { localBusinessJsonLd } from './seo';

/**
 * Build-time entry: scripts/prerender.mjs imports this (after `vite build --ssr`)
 * and writes one static HTML file per route. Not shipped to the browser.
 */
export function render(path: string): string {
  return renderToString(
    <StrictMode>
      <StaticRouter location={path}>
        <App />
      </StaticRouter>
    </StrictMode>,
  );
}

export { NOT_FOUND, ROUTES, canonicalFor, localBusinessJsonLd };
export type { RouteMeta };
