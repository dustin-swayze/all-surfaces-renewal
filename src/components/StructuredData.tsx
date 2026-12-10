import { useEffect } from 'react';
import { siteConfig } from '../data/site';

const SITE_URL = 'https://allsurfacefix.com';
const SCRIPT_ID = 'ld-localbusiness';
const DAY = '(Mo|Tu|We|Th|Fr|Sa|Su)';
const OPENING_HOURS_RE = new RegExp(
  `^${DAY}(-${DAY})?(,${DAY}(-${DAY})?)* \\d{2}:\\d{2}-\\d{2}:\\d{2}$`,
);

/**
 * Injects a schema.org LocalBusiness JSON-LD block into the <head>.
 *
 * This is the kind of structured data Google uses to populate its
 * Knowledge Graph and "local pack" results (the map + three listings at
 * the top of local search). Values come from siteConfig so they stay in
 * sync with what's shown on the page.
 *
 * Rendered as a client-side effect rather than in index.html so the
 * content can use the live siteConfig values (which are populated from
 * .env at build time).
 *
 * Mount this once, on the homepage only. Google only needs one copy.
 */
export function StructuredData() {
  useEffect(() => {
    // Only the phone is strictly required for a LocalBusiness entry.
    // If we don't even have a phone number, skip injection entirely —
    // an incomplete entry can hurt more than help.
    if (!siteConfig.phone) return;

    const data: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'HomeAndConstructionBusiness',
      name: siteConfig.name,
      description: siteConfig.tagline,
      url: SITE_URL,
      telephone: siteConfig.phone,
      image: `${SITE_URL}/images/logo.png`,
      priceRange: '$$',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Johnson City',
        addressRegion: 'TN',
        addressCountry: 'US',
      },
    };

    if (siteConfig.email) data.email = siteConfig.email;
    if (siteConfig.serviceArea) data.areaServed = siteConfig.serviceArea;
    if (siteConfig.facebookUrl) data.sameAs = [siteConfig.facebookUrl];
    // schema.org `openingHours` must look like "Mo-Fr 08:00-17:00". The site's
    // hours string is free display text ("Mon-Fri, 8 AM - 5 PM ..."), which
    // Google flags as invalid, so only pass it through when it already
    // matches the schema.org format.
    if (siteConfig.hours && OPENING_HOURS_RE.test(siteConfig.hours)) {
      data.openingHours = siteConfig.hours;
    }

    // Remove any existing entry so this effect is idempotent (e.g. during
    // React StrictMode double-mount in dev).
    document.getElementById(SCRIPT_ID)?.remove();

    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.type = 'application/ld+json';
    // Escape '<' so a value containing "</script>" can never end the block.
    script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    document.head.appendChild(script);

    return () => {
      document.getElementById(SCRIPT_ID)?.remove();
    };
  }, []);

  return null;
}
