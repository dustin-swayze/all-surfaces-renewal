import type { GalleryItem } from '../types';

/**
 * The twelve original jobs, with the photos in /public/images/gallery.
 *
 * Used three ways:
 *  - the home page hero and "our own jobs" row (always these, so the largest
 *    image on the page never waits on a database call);
 *  - the gallery's offline fallback, when neither the build-time snapshot nor
 *    the live Supabase table is available;
 *  - alt text for the same photos when they come back from the dashboard,
 *    because the gallery_items table has no alt column (see altFor()).
 *
 * Titles and captions are the approved Dec 2026 prototype copy. Rows that come
 * from the dashboard keep the owner's own titles and descriptions.
 */
export const galleryItems: GalleryItem[] = [
  {
    id: 'bathtub-01',
    category: 'bathtub',
    title: 'Green tub and surround, refinished white',
    description: 'A dated green tub and tile surround, brought up to date with a bright white finish.',
    beforeImage: '/images/gallery/bathtub-01-before.jpg',
    afterImage: '/images/gallery/bathtub-01-after.jpg',
    beforeAlt: 'Before: green bathtub and green tile surround',
    afterAlt: 'After: the same tub and surround refinished white',
  },
  {
    id: 'bathroom-01',
    category: 'bathroom',
    title: 'Ceramic tile surround, refreshed',
    description: 'An aging ceramic tile surround refinished to a clean, modern look.',
    beforeImage: '/images/gallery/bathroom-01-before.jpg',
    afterImage: '/images/gallery/bathroom-01-after.jpg',
    beforeAlt: 'Before: aging ceramic tile tub surround',
    afterAlt: 'After: the same tile surround refinished',
  },
  {
    id: 'bathroom-02',
    category: 'bathroom',
    title: 'Shower surround, restored',
    description: 'Years of wear taken off a shower surround, leaving an easy-to-clean finish.',
    beforeImage: '/images/gallery/bathroom-02-before.jpg',
    afterImage: '/images/gallery/bathroom-02-after.jpg',
    beforeAlt: 'Before: worn shower surround',
    afterAlt: 'After: the same shower surround restored',
  },
  {
    id: 'bathroom-03',
    category: 'bathroom',
    title: 'Tub and tile surround, refinished together',
    description: 'Tub and surround done in one visit, so everything matches.',
    beforeImage: '/images/gallery/bathroom-03-before.jpg',
    afterImage: '/images/gallery/bathroom-03-after.jpg',
    beforeAlt: 'Before: worn tub and tile surround',
    afterAlt: 'After: tub and surround refinished in one color',
  },
  {
    id: 'countertop-01',
    category: 'countertop',
    title: 'Kitchen countertop, resurfaced',
    description: 'Dated kitchen counters resurfaced with a clean, modern finish.',
    beforeImage: '/images/gallery/countertop-01-before.jpg',
    afterImage: '/images/gallery/countertop-01-after.jpg',
    beforeAlt: 'Before: dated kitchen countertop',
    afterAlt: 'After: the same countertop resurfaced',
  },
  {
    id: 'countertop-02',
    category: 'countertop',
    title: 'Worn laminate counters, resurfaced',
    description: 'Worn laminate counters brought back for a fraction of the cost of replacing them.',
    beforeImage: '/images/gallery/countertop-02-before.jpg',
    afterImage: '/images/gallery/countertop-02-after.jpg',
    beforeAlt: 'Before: worn laminate kitchen counters',
    afterAlt: 'After: the same counters resurfaced',
  },
  {
    id: 'sink-01',
    category: 'sink',
    title: 'Stained porcelain sink, refinished',
    description: 'A stained, worn porcelain sink refinished to an even, bright white.',
    beforeImage: '/images/gallery/sink-01-before.jpg',
    afterImage: '/images/gallery/sink-01-after.jpg',
    beforeAlt: 'Before: stained, worn porcelain sink',
    afterAlt: 'After: the same sink refinished white',
  },
  {
    id: 'sink-02',
    category: 'sink',
    title: 'Chipped sink, repaired',
    description: 'Chips filled and the surface refinished. No replacement needed.',
    beforeImage: '/images/gallery/sink-02-before.jpg',
    afterImage: '/images/gallery/sink-02-after.jpg',
    beforeAlt: 'Before: chipped sink',
    afterAlt: 'After: chips filled and the sink refinished',
  },
  {
    id: 'showcase-clawfoot-feet',
    category: 'bathtub',
    title: 'Clawfoot tub, custom feet',
    description: 'Custom colors on clawfoot tub feet, chosen by the customer.',
    afterImage: '/images/gallery/showcase-01-clawfoot-feet.jpg',
    afterAlt: 'Clawfoot tub with custom-colored feet',
  },
  {
    id: 'showcase-clawfoot-stone',
    category: 'bathtub',
    title: 'Clawfoot tub, stone finish',
    description: 'A full custom refinish: stone-look body with color-matched feet.',
    afterImage: '/images/gallery/showcase-02-clawfoot-stone.jpg',
    afterAlt: 'Clawfoot tub with a stone-look finish and color-matched feet',
  },
  {
    id: 'showcase-clawfoot-red',
    category: 'bathtub',
    title: 'Clawfoot tub, white to red',
    description: 'A plain white clawfoot tub, refinished red outside with custom feet.',
    afterImage: '/images/gallery/showcase-03-clawfoot-red.jpg',
    afterAlt: 'Clawfoot tub refinished red outside, with custom feet',
  },
  {
    id: 'showcase-gray-sink',
    category: 'sink',
    title: 'Sink in gray',
    description: 'A sink refinished in a modern gray. Not just white.',
    afterImage: '/images/gallery/showcase-04-gray-sink.jpg',
    afterAlt: 'Sink refinished in gray',
  },
];

/** Look up one of the twelve original jobs by id (home page). */
export function job(id: string): GalleryItem {
  const found = galleryItems.find((j) => j.id === id);
  if (!found) throw new Error(`Unknown gallery job ${id}`);
  return found;
}

const ALT_BY_IMAGE = new Map<string, string>();
for (const j of galleryItems) {
  if (j.beforeImage && j.beforeAlt) ALT_BY_IMAGE.set(j.beforeImage, j.beforeAlt);
  if (j.afterAlt) ALT_BY_IMAGE.set(j.afterImage, j.afterAlt);
}

/** Alt text for a photo: the known description for an original photo, else built from the title. */
export function altFor(url: string, kind: 'before' | 'after' | 'finished', title: string): string {
  const known = ALT_BY_IMAGE.get(url);
  if (known) return known;
  if (kind === 'before') return `Before: ${title}`;
  if (kind === 'after') return `After: ${title}`;
  // Not the bare title: the caption right below already says it.
  return `Finished result: ${title}`;
}

export const CATEGORY_LABELS: Record<string, string> = {
  bathtub: 'Bathtubs',
  bathroom: 'Tile and surrounds',
  countertop: 'Countertops',
  sink: 'Sinks',
  repair: 'Repairs',
  other: 'Other surfaces',
};
