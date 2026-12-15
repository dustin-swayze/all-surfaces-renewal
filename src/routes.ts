import { siteConfig } from './data/site';

/**
 * Every page the site serves, with its head tags. Used three ways:
 *  - scripts/prerender.mjs writes one HTML file per entry (title, description,
 *    canonical, Open Graph, JSON-LD in the raw HTML);
 *  - the Layout keeps document.title, description and canonical in sync on
 *    client-side navigation;
 *  - public/sitemap.xml lists the indexable ones (kept by hand; same order).
 */
export interface RouteMeta {
  path: string;
  /** Output file in dist/, served without the extension (vercel.json cleanUrls). */
  file: string;
  title: string;
  description: string;
  /** false: noindex, and no canonical (the 404 page). */
  index?: boolean;
}

const brand = siteConfig.name;

export const ROUTES: RouteMeta[] = [
  {
    path: '/',
    file: 'index.html',
    title: `Bathtub, Countertop & Sink Refinishing in the Tri-Cities | ${brand}`,
    description: `Bathtub, tile, sink and countertop refinishing in Johnson City, Kingsport and Bristol. Repaired and refinished in your home, not torn out. ${siteConfig.years} years of experience.`,
  },
  {
    path: '/services',
    file: 'services.html',
    title: `Services: Tub, Tile, Sink & Countertop Refinishing | ${brand}`,
    description:
      'Six kinds of refinishing and repair: bathtubs, countertops, sinks, tile surrounds, chip and crack repair, fiberglass and porcelain. No demolition.',
  },
  {
    path: '/gallery',
    file: 'gallery.html',
    title: `Before & After Gallery: Our Own Jobs | ${brand}`,
    description:
      'Real before-and-after photos of our own jobs: bathtubs, tile surrounds, countertops and sinks across the Tri-Cities. No stock images.',
  },
  {
    path: '/about',
    file: 'about.html',
    title: `About Us: ${siteConfig.years} Years Refinishing in the Tri-Cities | ${brand}`,
    description: `${brand}: ${siteConfig.years} years repairing and refinishing tubs, tile, sinks and counters in Tri-Cities homes. How we work, and how to reach us.`,
  },
  {
    path: '/service-area',
    file: 'service-area.html',
    title: `Service Area: Johnson City, Kingsport & Bristol | ${brand}`,
    description: `We come to your home in Johnson City, Kingsport, Bristol and the surrounding areas. ${siteConfig.hours}.`,
  },
  {
    path: '/reviews',
    file: 'reviews.html',
    title: `Customer Reviews | ${brand}`,
    description: `Approved reviews from ${brand} customers in the Tri-Cities, and a link to leave your own.`,
  },
  {
    path: '/quote',
    file: 'quote.html',
    title: `Request a Free Quote | ${brand}`,
    description:
      'Request a free quote for bathtub, tile, sink or countertop refinishing. Tell us about the surface; we reply by phone, text or email.',
  },
  {
    path: '/leave-review',
    file: 'leave-review.html',
    title: `Leave a Review | ${brand}`,
    description: `Had work done by ${brand}? Tell us how we did. Reviews are read before they appear on the site.`,
  },
];

export const NOT_FOUND: RouteMeta = {
  path: '/404',
  file: '404.html',
  title: `Page Not Found | ${brand}`,
  description: "That page doesn't exist. Go to the home page or request a quote.",
  index: false,
};

export function metaFor(pathname: string): RouteMeta {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.find((r) => r.path === clean) ?? NOT_FOUND;
}

export function canonicalFor(meta: RouteMeta): string {
  return meta.path === '/' ? `${siteConfig.url}/` : `${siteConfig.url}${meta.path}`;
}
