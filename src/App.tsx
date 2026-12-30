import type { ComponentType } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './layouts/Layout';
import { isJobPath } from './lib/jobs';

export type PageName =
  | 'Home'
  | 'Services'
  | 'BeforeYouBook'
  | 'Gallery'
  | 'About'
  | 'ServiceArea'
  | 'Reviews'
  | 'Quote'
  | 'LeaveReview'
  | 'Job'
  | 'NotFound';

/** The page components, passed in so each entry can load them its own way. */
export type Pages = Record<PageName, ComponentType>;

/** URL path to page. Matching is exact and case-sensitive, like the static files on Vercel. */
const PAGE_BY_PATH: Record<string, PageName> = {
  '/': 'Home',
  '/services': 'Services',
  '/before-you-book': 'BeforeYouBook',
  '/gallery': 'Gallery',
  '/about': 'About',
  '/service-area': 'ServiceArea',
  '/reviews': 'Reviews',
  '/quote': 'Quote',
  '/leave-review': 'LeaveReview',
};

/** Which page a URL renders (the same table the routes below are built from). */
export function pageFor(pathname: string): PageName {
  if (isJobPath(pathname)) return 'Job';
  return PAGE_BY_PATH[pathname.replace(/\/+$/, '') || '/'] ?? 'NotFound';
}

/**
 * Routes. The router is provided by main.tsx (BrowserRouter) or
 * entry-server.tsx (StaticRouter, at build time), and so are the pages: eager
 * imports at build time, so every route prerenders in full; code-split
 * `lazy()` chunks in the browser, so each page ships only its own code.
 * /contact is a 308 redirect to /about#contact in vercel.json. A job's own
 * page, /gallery/<slug>, is sent by api/job.ts (see src/pages/Job.tsx).
 */
export function App({ pages }: { pages: Pages }) {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<pages.Home />} />
        {Object.entries(PAGE_BY_PATH)
          .filter(([path]) => path !== '/')
          .map(([path, name]) => {
            const Page = pages[name];
            return <Route key={path} path={path.slice(1)} caseSensitive element={<Page />} />;
          })}
        <Route path="gallery/:slug" caseSensitive element={<pages.Job />} />
        <Route path="*" element={<pages.NotFound />} />
      </Route>
    </Routes>
  );
}
