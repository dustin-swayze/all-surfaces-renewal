import { services } from './data/services';
import { siteConfig, TOWNS } from './data/site';

/**
 * schema.org LocalBusiness data, written into every prerendered page's <head>
 * by scripts/prerender.mjs. Same NAP as the footer.
 *
 * Only facts the live site already states: name, phone, email, Johnson City TN
 * locality, the Tri-Cities towns, Mon–Fri 8–5 hours, Facebook page, and the six
 * services. No ratings: self-hosted reviews are not eligible for review rich
 * results, and nothing here is invented. No priceRange either: the old site's
 * script claimed "$", but no page states a price, so it is left out until the
 * owner confirms one.
 */
export function localBusinessJsonLd(): Record<string, unknown> {
  return {
    '@type': 'HomeAndConstructionBusiness',
    '@id': `${siteConfig.url}/#business`,
    name: siteConfig.name,
    description: siteConfig.tagline,
    url: `${siteConfig.url}/`,
    telephone: `+1-${siteConfig.tel.slice(-10, -7)}-${siteConfig.tel.slice(-7, -4)}-${siteConfig.tel.slice(-4)}`,
    email: siteConfig.email,
    image: `${siteConfig.url}/images/og/og-before-after.jpg`,
    logo: `${siteConfig.url}${siteConfig.logoUrl}`,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Johnson City',
      addressRegion: 'TN',
      addressCountry: 'US',
    },
    areaServed: TOWNS.map((name) => ({ '@type': 'City', name })),
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
        opens: '08:00',
        closes: '17:00',
      },
    ],
    sameAs: [siteConfig.facebookUrl],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Refinishing and repair services',
      itemListElement: services.map((s) => ({
        '@type': 'Offer',
        itemOffered: { '@type': 'Service', name: s.title, url: `${siteConfig.url}/services#${s.id}` },
      })),
    },
  };
}

/**
 * The whole JSON-LD block: the business, plus a WebSite node so Google can show
 * the business name as the site name above each result.
 */
export function structuredData(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${siteConfig.url}/#website`,
        name: siteConfig.name,
        url: `${siteConfig.url}/`,
        publisher: { '@id': `${siteConfig.url}/#business` },
      },
      localBusinessJsonLd(),
    ],
  };
}
