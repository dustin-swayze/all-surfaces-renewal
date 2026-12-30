/**
 * Responsive image helper.
 *
 * The original job photos in /public/images/gallery have WebP copies in
 * /public/images/gallery/opt at 480, 800 and 1200 px wide (made once with
 * sharp; see docs/redesign-build-2026-12.md).
 *
 * Photos added through the dashboard live in Supabase Storage. Newer ones are
 * named so their size and smaller copies can be worked out from the URL:
 *
 *   …/asr-gallery/v2/<category>/<id>-<after|before>-<W>x<H>.jpg   (the JPEG, long edge ≤ 1600)
 *   …same name without .jpg…-480.webp, -800.webp, -1200.webp       (only widths smaller than W)
 *
 * Older uploads don't follow that pattern and are used as they are.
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
  if (!url.startsWith(LOCAL)) return uploadedAttrs(url, sizes) ?? { src: url };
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

const V2 = /\/asr-gallery\/v2\/[^/?#]+\/[^/?#]+-(?:after|before)-(\d{1,5})x(\d{1,5})\.jpe?g$/i;
const COPY_WIDTHS = [480, 800, 1200];

/** srcset, width and height for a v2 upload; null for anything else. */
function uploadedAttrs(url: string, sizes: string): ImgAttrs | null {
  const m = V2.exec(url);
  if (!m) return null;
  const w = Number(m[1]);
  const h = Number(m[2]);
  if (!w || !h) return null;
  const stem = url.replace(/\.jpe?g$/i, '');
  const copies = COPY_WIDTHS.filter((x) => x < w);
  const candidates = [...copies.map((x) => `${stem}-${x}.webp ${x}w`), `${url} ${w}w`];
  return {
    src: copies.includes(800) ? `${stem}-800.webp` : url,
    srcSet: candidates.join(', '),
    sizes,
    width: w,
    height: h,
  };
}
