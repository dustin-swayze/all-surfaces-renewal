import { SHOWS } from './data/owner-facts';
import { isJobPath } from './lib/jobs';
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
  /** Share image in /images/og/ (1200×630, made by scripts/og-images.mjs), and its alt text. */
  image?: string;
  imageAlt?: string;
  /** false: noindex, and no canonical (the 404 page). */
  index?: boolean;
}

const brand = siteConfig.name;

export const ROUTES: RouteMeta[] = [
  {
    path: '/',
    file: 'index.html',
    image: 'home.jpg',
    imageAlt: 'Your tub, tile and counters, refinished in place. Not torn out. Beside it, a green tub and surround before and after refinishing white.',
    title: `Bathtub, Countertop & Sink Refinishing in the Tri-Cities | ${brand}`,
    description: `Bathtub, tile, sink and countertop refinishing in Johnson City, Kingsport and Bristol. Refinished in your home, not torn out. ${siteConfig.years} years of experience.`,
  },
  {
    path: '/services',
    file: 'services.html',
    image: 'services.jpg',
    imageAlt: 'Repair and refinishing, in your home. Beside it, white kitchen counters before and after resurfacing in a dark speckled finish.',
    title: `Services: Tub, Tile, Sink & Countertop Refinishing | ${brand}`,
    description:
      'Six kinds of refinishing and repair: bathtubs, countertops, sinks, tile surrounds, chip and crack repair, fiberglass and porcelain. No demolition.',
  },
  {
    path: '/before-you-book',
    file: 'before-you-book.html',
    image: 'before-you-book.jpg',
    imageAlt: 'Straight answers before you book. Beside it, a sink refinished in gray.',
    title: SHOWS.costQuestion || SHOWS.costColumn
      ? `Before You Book: Cost, Peeling, Cure Time & Care | ${brand}`
      : `Before You Book: Peeling, Cure Time, Fumes & Care | ${brand}`,
    description: `What to ask any refinisher before you book: ${
      SHOWS.costQuestion || SHOWS.costColumn ? 'cost compared with a liner or a new tub' : 'refinishing compared with a liner or a new tub'
    }, peeling, when you can use it again, fumes${SHOWS.warrantyQuestion ? ', warranty' : ''} and care.`,
  },
  {
    path: '/gallery',
    file: 'gallery.html',
    image: 'gallery.jpg',
    imageAlt: 'Before and after, our own jobs. Beside it, a green tub and surround before and after refinishing white.',
    title: `Before & After Gallery: Our Own Jobs | ${brand}`,
    description:
      'Real before-and-after photos of our own jobs: bathtubs, tile surrounds, countertops and sinks across the Tri-Cities. No stock images.',
  },
  {
    path: '/about',
    file: 'about.html',
    image: 'about.jpg',
    imageAlt: 'A local refinishing trade, 11 years in. Beside it, a clawfoot tub refinished red outside, with custom feet.',
    title: `About Us: ${siteConfig.years} Years Refinishing in the Tri-Cities | ${brand}`,
    description: `${brand}: ${siteConfig.years} years repairing and refinishing tubs, tile, sinks and counters in Tri-Cities homes. How we work, and how to reach us.`,
  },
  {
    path: '/service-area',
    file: 'service-area.html',
    image: 'service-area.jpg',
    imageAlt: 'Serving the Tri-Cities and the surrounding areas. Beside it, a worn shower surround before and after restoring.',
    title: `Service Area: Johnson City, Kingsport & Bristol | ${brand}`,
    description: `We come to your home in Johnson City, Kingsport, Bristol and the surrounding areas. ${siteConfig.hours}.`,
  },
  {
    path: '/reviews',
    file: 'reviews.html',
    image: 'reviews.jpg',
    imageAlt: 'What customers say. Beside it, a worn shower surround before and after restoring.',
    title: `Customer Reviews | ${brand}`,
    description: `Approved reviews from ${brand} customers in the Tri-Cities, and a link to leave your own.`,
  },
  {
    path: '/quote',
    file: 'quote.html',
    image: 'quote.jpg',
    imageAlt: 'Request a quote. Beside it, a stained porcelain sink before and after refinishing white.',
    title: `Request a Free Quote | ${brand}`,
    description:
      'Request a free quote for bathtub, tile, sink or countertop refinishing. Tell us about the surface; we reply by phone, text or email.',
  },
  {
    path: '/leave-review',
    file: 'leave-review.html',
    image: 'leave-review.jpg',
    imageAlt: 'Tell us how we did. Beside it, a dated kitchen countertop before and after resurfacing.',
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

/** null for a job's own page (/gallery/<slug>): that page sets its head itself, from the job. */
export function metaFor(pathname: string): RouteMeta | null {
  if (isJobPath(pathname)) return null;
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return ROUTES.find((r) => r.path === clean) ?? NOT_FOUND;
}

export function canonicalFor(meta: RouteMeta): string {
  return meta.path === '/' ? `${siteConfig.url}/` : `${siteConfig.url}${meta.path}`;
}
