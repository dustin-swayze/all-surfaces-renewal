/**
 * Responsive image helper.
 *
 * The original job photos in /public/images/gallery have WebP copies in
 * /public/images/gallery/opt at 480, 800 and 1200 px wide (made once with
 * sharp; see docs/redesign-build-2026-12.md). Photos uploaded through the
 * dashboard live in Supabase Storage and are used as they are.
 */
const LOCAL = '/images/gallery/';

/** Intrinsic sizes of the original photos (all are 3:4, 4:3 or 1:1). */
const SIZES: Record<string, [number, number]> = {
  'bathroom-01-after': [1200, 1600],
  'bathroom-01-before': [1200, 1600],
  'bathroom-02-after': [1600, 1600],
  'bathroom-02-before': [1600, 1600],
  'bathroom-03-after': [1200, 1600],
  'bathroom-03-before': [1200, 1600],
  'bathtub-01-after': [1200, 1600],
  'bathtub-01-before': [1200, 1600],
  'countertop-01-after': [1600, 1200],
  'countertop-01-before': [1600, 1200],
  'countertop-02-after': [1600, 1200],
  'countertop-02-before': [1600, 1200],
  'showcase-01-clawfoot-feet': [1600, 1200],
  'showcase-02-clawfoot-stone': [1600, 1200],
  'showcase-03-clawfoot-red': [1600, 1200],
  'showcase-04-gray-sink': [1600, 1200],
  'sink-01-after': [1600, 1200],
  'sink-01-before': [1600, 1200],
  'sink-02-after': [1199, 1600],
  'sink-02-before': [1200, 1600],
};

export interface ImgAttrs {
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

/**
 * Attributes for an <img>. `sizes` is the CSS width the image is shown at,
 * e.g. "(min-width: 1024px) 540px, 100vw".
 */
export function imgAttrs(url: string, sizes: string): ImgAttrs {
  if (!url.startsWith(LOCAL)) return { src: url };
  const base = url.slice(LOCAL.length).replace(/\.(jpe?g|png)$/i, '');
  const dims = SIZES[base];
  if (!dims) return { src: url };
  const [w, h] = dims;
  const widths = [480, 800, Math.min(1200, w)];
  return {
    src: `${LOCAL}opt/${base}-800.webp`,
    srcSet: widths.map((x) => `${LOCAL}opt/${base}-${x}.webp ${x}w`).join(', '),
    sizes,
    width: w,
    height: h,
  };
}
