/**
 * Shrinks a photo in the browser before it is sent with a quote request.
 *
 * Phone photos are 3 to 12 MB; Vercel functions accept at most 4.5 MB per
 * request. Each photo is redrawn at no more than 1600 px on its long edge and
 * saved as a JPEG of at most PHOTO_MAX_BYTES, so four photos and the text fields
 * stay well under that limit. Redrawing also drops the photo's EXIF data
 * (including any GPS position).
 *
 * No blob: URLs are used, so the site's Content-Security-Policy (img-src 'self'
 * data: …) needs no change: thumbnails are small data: URLs.
 */

export const PHOTO_LIMIT = 4;
export const PHOTO_MAX_EDGE = 1600;
export const PHOTO_MAX_BYTES = 650_000;
const THUMB_EDGE = 240;

export interface ShrunkPhoto {
  id: string;
  /** JPEG, at most PHOTO_MAX_EDGE px on its long edge. */
  blob: Blob;
  width: number;
  height: number;
  /** Small JPEG data: URL for the preview. */
  thumb: string;
  thumbWidth: number;
  thumbHeight: number;
}

/** Thrown when the browser cannot read the file as an image (HEIC on desktop Chrome, a PDF, …). */
export class UnreadablePhotoError extends Error {}

type Drawable = ImageBitmap | HTMLImageElement;

async function decode(file: File): Promise<{ img: Drawable; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { img: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() };
    } catch {
      // Fall through: some browsers reject the options or the format here but
      // can still decode it as an <img>.
    }
  }
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new UnreadablePhotoError('read failed'));
    r.readAsDataURL(file);
  });
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  try {
    await img.decode();
  } catch {
    throw new UnreadablePhotoError('decode failed');
  }
  return { img, width: img.naturalWidth, height: img.naturalHeight, done: () => undefined };
}

function draw(img: Drawable, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new UnreadablePhotoError('no canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

const toJpeg = (c: HTMLCanvasElement, q: number) =>
  new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new UnreadablePhotoError('encode failed'))), 'image/jpeg', q),
  );

function fit(w: number, h: number, edge: number): [number, number] {
  const s = Math.min(1, edge / Math.max(w, h));
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

let seq = 0;

export async function shrinkPhoto(file: File): Promise<ShrunkPhoto> {
  if (file.type && !file.type.startsWith('image/')) throw new UnreadablePhotoError('not an image');
  const { img, width, height, done } = await decode(file);
  try {
    if (!width || !height) throw new UnreadablePhotoError('empty image');
    let blob: Blob | null = null;
    let size: [number, number] = [width, height];
    // Largest first; step the quality down, then the size, until it fits.
    for (const edge of [PHOTO_MAX_EDGE, 1280, 1024]) {
      size = fit(width, height, edge);
      const canvas = draw(img, size[0], size[1]);
      for (const q of [0.82, 0.72, 0.62]) {
        blob = await toJpeg(canvas, q);
        if (blob.size <= PHOTO_MAX_BYTES) break;
      }
      if (blob && blob.size <= PHOTO_MAX_BYTES) break;
    }
    if (!blob || blob.size > PHOTO_MAX_BYTES) throw new UnreadablePhotoError('too large');
    const [tw, th] = fit(width, height, THUMB_EDGE);
    const thumb = draw(img, tw, th).toDataURL('image/jpeg', 0.7);
    seq += 1;
    return { id: `p${seq}`, blob, width: size[0], height: size[1], thumb, thumbWidth: tw, thumbHeight: th };
  } finally {
    done();
  }
}

/** Base64 (no data: prefix) for the JSON request body. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
