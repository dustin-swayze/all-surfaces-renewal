/**
 * Business facts, read from the build environment (Vercel env vars / .env) with
 * the live site's current values as fallbacks, so the prerendered HTML, the
 * footer and the JSON-LD always carry the same NAP.
 *
 * Nothing here is invented. Facts still to confirm with the owner (wider town
 * list, warranty, cure time, owner name and portrait, a texting number, the
 * Google review link) are NOT in this file: they are in owner-facts.ts.
 */
import { OWNER_FACTS } from './owner-facts';

const env = import.meta.env;

const phone = env.VITE_CONTACT_PHONE || '(423) 863-7041';

export const siteConfig = {
  name: env.VITE_SITE_NAME || 'All Surfaces Renewal and Repair',
  url: 'https://allsurfacefix.com',
  tagline:
    'An affordable alternative to replacing your bathtub, tiles, or countertops, backed by 11 years of experience.',
  phone,
  /** tel: link with the country code, e.g. tel:+14238637041 */
  tel: `tel:+1${phone.replace(/\D/g, '').slice(-10)}`,
  email: env.VITE_CONTACT_EMAIL || 'allsurfacesrenewal@gmail.com',
  facebookUrl: env.VITE_FACEBOOK_URL || 'https://www.facebook.com/allsurfacefix',
  serviceArea: env.VITE_SERVICE_AREA || 'Serving the Tri-Cities and the surrounding areas',
  hours: env.VITE_BUSINESS_HOURS || 'Mon–Fri, 8 AM – 5 PM (or by appointment)',
  logoUrl: env.VITE_LOGO_URL || '/images/logo.png',
  years: 11,
} as const;

/**
 * An sms: link to the texting number (owner-facts.ts) with a starter message,
 * or null until one is set. "?&body=" is the form both iOS and Android read.
 */
export function smsHref(): string | null {
  const digits = (OWNER_FACTS.textNumber ?? '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return null;
  return `sms:+1${digits}?&body=${encodeURIComponent("Hi, I'd like a quote. Here's a photo of the surface:")}`;
}

/** The Tri-Cities themselves. The wider town list is still to confirm with the owner. */
export const TOWNS = ['Johnson City', 'Kingsport', 'Bristol'] as const;

/** Every page link, in order: the phone menu and the footer list these. */
export const MENU = [
  { to: '/gallery', label: 'Our work' },
  { to: '/services', label: 'Services' },
  { to: '/before-you-book', label: 'Before you book' },
  { to: '/service-area', label: 'Service area' },
  { to: '/reviews', label: 'Reviews' },
  { to: '/about', label: 'About' },
] as const;

/**
 * The desktop header's links. A sixth doesn't fit beside the phone number and
 * the quote button at 1024 px, so Before you book is linked from the quote
 * prompt at the foot of each page, the quote form and Services instead.
 */
export const NAV = MENU.filter((n) => n.to !== '/before-you-book');
