import { lazy, StrictMode, type ComponentType } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './index.css';
import { App, pageFor, type PageName, type Pages } from './App';

type Loader = () => Promise<{ default: ComponentType }>;

// One chunk per page. Shared parts (the slider, job cards, data hooks) become
// shared chunks, so a page downloads only what it uses.
const loaders: Record<PageName, Loader> = {
  Home: () => import('./pages/Home').then((m) => ({ default: m.Home })),
  Services: () => import('./pages/Services').then((m) => ({ default: m.Services })),
  BeforeYouBook: () => import('./pages/BeforeYouBook').then((m) => ({ default: m.BeforeYouBook })),
  Gallery: () => import('./pages/Gallery').then((m) => ({ default: m.Gallery })),
  About: () => import('./pages/About').then((m) => ({ default: m.About })),
  ServiceArea: () => import('./pages/ServiceArea').then((m) => ({ default: m.ServiceArea })),
  Reviews: () => import('./pages/Reviews').then((m) => ({ default: m.Reviews })),
  Quote: () => import('./pages/Quote').then((m) => ({ default: m.Quote })),
  LeaveReview: () => import('./pages/LeaveReview').then((m) => ({ default: m.LeaveReview })),
  Job: () => import('./pages/Job').then((m) => ({ default: m.Job })),
  NotFound: () => import('./pages/NotFound').then((m) => ({ default: m.NotFound })),
};

const pages = {} as Pages;
for (const name of Object.keys(loaders) as PageName[]) pages[name] = lazy(loaders[name]);

async function start() {
  const container = document.getElementById('root')!;
  // Pages are prerendered at build time (scripts/prerender.mjs), so in
  // production the markup is already there and React only attaches to it.
  // `npm run dev` serves an empty #root, so it renders from scratch.
  const prerendered = container.firstElementChild !== null;
  if (prerendered) {
    // Load this URL's page first (its chunk is already <link rel=modulepreload>ed),
    // so hydration renders exactly the prerendered markup without suspending.
    const name = pageFor(window.location.pathname);
    pages[name] = (await loaders[name]()).default;
  }
  const app = (
    <StrictMode>
      {/* v7_startTransition keeps the current page on screen while the next page's chunk loads. */}
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App pages={pages} />
      </BrowserRouter>
    </StrictMode>
  );
  if (prerendered) hydrateRoot(container, app);
  else createRoot(container).render(app);
}

// A page's code that won't load (the site was updated since this tab opened, or the
// signal dropped) gets one fresh reload; if it fails again, the page says so instead
// (see PageLoadBoundary in the layout).
window.addEventListener('vite:preloadError', (event) => {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem('reloaded-at')) || 0;
  } catch {
    return;
  }
  if (Date.now() - last < 10_000) return;
  event.preventDefault();
  sessionStorage.setItem('reloaded-at', String(Date.now()));
  window.location.reload();
});

void start();
