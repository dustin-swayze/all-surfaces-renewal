/**
 * Photos sent with a quote request.
 *
 * The browser shrinks each photo to a JPEG of at most about 650 KB before
 * sending (src/lib/shrinkPhoto.ts), as base64 in the JSON body. This module
 * checks what arrived. A photo that fails a check is dropped and counted, never
 * a reason to lose the request itself.
 *
 * No imports, so tests can load it directly (node --test tests/).
 */

export const MAX_PHOTOS = 4;
/** One photo after decoding. The browser aims for 650 KB; allow some slack. */
export const MAX_PHOTO_BYTES = 1_000_000;
/** All photos together after decoding. */
export const MAX_PHOTOS_TOTAL_BYTES = 3_000_000;
/** The whole quote request, base64 photos included (Vercel's own cap is 4.5 MB). */
export const QUOTE_MAX_BODY_BYTES = 4_200_000;

export interface QuotePhoto {
  /** Made here, never taken from the request. */
  filename: string;
  contentType: "image/jpeg";
  bytes: Uint8Array;
  /** The same bytes as base64, for JSON destinations. */
  base64: string;
}

export interface ParsedPhotos {
  photos: QuotePhoto[];
  /** How many were sent but could not be used. */
  dropped: number;
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

function decode(data: string): Uint8Array | null {
  if (data.length === 0 || data.length % 4 !== 0 || !BASE64.test(data)) return null;
  // Buffer exists in the Node runtimes this runs on (Vercel, the local stub, node --test).
  return new Uint8Array(Buffer.from(data, "base64"));
}

const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export function parsePhotos(value: unknown): ParsedPhotos {
  if (value === undefined || value === null) return { photos: [], dropped: 0 };
  if (!Array.isArray(value)) return { photos: [], dropped: 1 };

  const photos: QuotePhoto[] = [];
  let dropped = Math.max(0, value.length - MAX_PHOTOS);
  let total = 0;
  for (const item of value.slice(0, MAX_PHOTOS)) {
    const data = item && typeof item === "object" ? (item as Record<string, unknown>).data : undefined;
    const bytes = typeof data === "string" && data.length <= MAX_PHOTO_BYTES * 1.4 ? decode(data) : null;
    if (!bytes || !isJpeg(bytes) || bytes.length > MAX_PHOTO_BYTES || total + bytes.length > MAX_PHOTOS_TOTAL_BYTES) {
      dropped += 1;
      continue;
    }
    total += bytes.length;
    photos.push({
      filename: `photo-${photos.length + 1}.jpg`,
      contentType: "image/jpeg",
      bytes,
      base64: data as string,
    });
  }
  return { photos, dropped };
}

/** One line for the owner's email and the lead record. */
export function photoNote(sent: number, dropped: number, delivered: boolean): string | null {
  if (sent === 0 && dropped === 0) return null;
  const parts: string[] = [];
  if (sent > 0) {
    parts.push(
      delivered
        ? `${sent} attached`
        : `${sent} attached by the customer, but photo delivery is not switched on, so ask them to send the photos another way`,
    );
  }
  if (dropped > 0) parts.push(`${dropped} could not be read`);
  return `Photos: ${parts.join("; ")}`;
}
