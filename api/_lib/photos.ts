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
/**
 * All photos together after decoding. The body sent to the photos endpoint must
 * stay under 4,000,000 bytes: 2,900,000 bytes is at most 3,866,680 characters of
 * base64, and the JSON around four photos plus a 100-character customer name
 * (up to 6 bytes each once escaped) adds under 1,000 bytes.
 */
export const MAX_PHOTOS_TOTAL_BYTES = 2_900_000;
/** The whole incoming quote request, base64 photos included (Vercel's own cap is 4.5 MB). */
export const QUOTE_MAX_BODY_BYTES = 4_000_000;

/** Where photos are saved (the dswayze.dev repo), before the lead is sent. */
export const PHOTOS_ENDPOINT = "https://www.dswayze.dev/api/leads/photos?source=allsurfacefix.com";
/**
 * How long the photos call may take before the lead goes without them. The
 * endpoint cleans up to four photos and stores five files, and a cold start
 * alone can take two seconds, so 5 s lost real photos. The function's own
 * limit is 30 s (vercel.json), which leaves room for the lead and email after.
 */
export const PHOTOS_TIMEOUT_MS = 10_000;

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

export interface SavePhotosResult {
  saved: number;
  /** Private page with the saved photos; null when none were saved. */
  url: string | null;
  /** Short reason for the log when nothing was saved. */
  error?: string;
}

const notSaved = (error: string): SavePhotosResult => ({ saved: 0, url: null, error });

/** The photo page URL, or null unless it is an https /lead-photos/ page on our own endpoint's origin. */
function photoPageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const ok =
      url.protocol === "https:" &&
      url.origin === new URL(PHOTOS_ENDPOINT).origin &&
      url.pathname.startsWith("/lead-photos/");
    // href, not the raw string: parsing has removed any stray newlines.
    return ok ? url.href : null;
  } catch {
    return null;
  }
}

/** Sends the photos to the photos endpoint. Never throws: a failure only costs the photos. */
export async function savePhotos({
  customer,
  photos,
  key,
  fetchImpl = fetch,
  timeoutMs = PHOTOS_TIMEOUT_MS,
}: {
  customer: string;
  photos: QuotePhoto[];
  key: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<SavePhotosResult> {
  try {
    const res = await fetchImpl(PHOTOS_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        customer,
        photos: photos.map((p) => ({ name: p.filename, type: p.contentType, data: p.base64 })),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (res.status !== 200) return notSaved(`status ${res.status}`);
    const reply = (await res.json()) as { success?: unknown; saved?: unknown; url?: unknown } | null;
    const saved = reply?.saved;
    if (reply?.success !== true || typeof saved !== "number" || !Number.isInteger(saved) || saved < 1) {
      return notSaved("unexpected reply");
    }
    const url = photoPageUrl(reply.url);
    if (!url) return notSaved("unexpected photo page url");
    return { saved: Math.min(saved, photos.length), url };
  } catch (err) {
    // Only the kind of failure: an error message could repeat the request headers.
    const name = err instanceof Error ? err.name : "";
    if (name === "TimeoutError" || name === "AbortError") return notSaved("timeout");
    return notSaved(name === "SyntaxError" ? "bad JSON" : "network error");
  }
}

/**
 * The photo line for the owner's email and the lead record. `attached` is how
 * many photos the customer sent, readable or not.
 */
export function photoLine(attached: number, result: { saved: number; url: string | null }): string | null {
  if (attached === 0) return null;
  const { saved, url } = result;
  if (saved > 0 && url) {
    const missing = attached - saved;
    return `Photos (${saved}): ${url}${missing > 0 ? ` (${missing} more couldn't be saved)` : ""}`;
  }
  return attached === 1
    ? "The customer attached 1 photo but it couldn't be saved. Ask them to text it."
    : `The customer attached ${attached} photos but they couldn't be saved. Ask them to text them.`;
}

/** The photo line for the Formspree fallback, where the files travel with the email. */
export function emailPhotoLine(attached: number, inEmail: number): string {
  const missing = attached - inEmail;
  return `Photos (${inEmail}): attached to this email${missing > 0 ? ` (${missing} more couldn't be read)` : ""}`;
}

/** What the form is told about the customer's photos. */
export function photoStatus(attached: number, saved: number): "none" | "sent" | "partial" | "not-sent" {
  if (attached === 0) return "none";
  if (saved <= 0) return "not-sent";
  return saved < attached ? "partial" : "sent";
}
