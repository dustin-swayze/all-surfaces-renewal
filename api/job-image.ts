import type { VercelRequest, VercelResponse } from "@vercel/node";
import sharp from "sharp";
import {
  allowedImage,
  fetchJobRow,
  originOf,
  previewCookie,
  shareVersion,
  supabaseEnv,
  toJob,
  type Job,
  type SupabaseEnv,
} from "./_lib/job-page.js";
import { LABEL_PNG } from "./_lib/share-labels.js";

/**
 * GET /og/jobs/<id8>-<version>.jpg (vercel.json rewrites it here as
 * ?file=<id8>-<version>.jpg): the 1200x630 picture a link preview shows for one
 * job. Before and after side by side with small labels, or the single photo
 * when there is no before. Photos are only ever fetched from this site or its
 * gallery bucket (allowedImage), with a size and time limit. The address
 * changes when the photos do. Cached for a day at the edge and an hour in the
 * browser, like the photo files themselves, so a job taken down (the approval
 * page's Undo) stops showing its picture within a day, with no new deployment.
 */
const W = 1200;
const H = 630;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;

async function fetchPhoto(url: string, origin: string | null, cookie: string | null): Promise<Buffer> {
  const absolute = url.startsWith("/") ? (origin ? `${origin}${url}` : null) : url;
  if (!absolute) throw new Error("no origin for a site photo");
  const res = await fetch(absolute, {
    headers: url.startsWith("/") && cookie ? { cookie } : {},
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`photo answered ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!/^image\/(jpe?g|png|webp|avif|heic|heif)\b/.test(type) && type !== "application/octet-stream" && type !== "") {
    throw new Error(`not a photo: ${type}`);
  }
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_PHOTO_BYTES) throw new Error("photo too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_PHOTO_BYTES) throw new Error("photo too large");
  return buf;
}

const label = (word: keyof typeof LABEL_PNG) => Buffer.from(LABEL_PNG[word], "base64");

export async function sharePicture(job: Job, env: SupabaseEnv, origin: string | null, cookie: string | null): Promise<Buffer> {
  const after = allowedImage(job.after, env);
  if (!after) throw new Error("no finished photo");
  const before = job.before ? allowedImage(job.before, env) : null;
  const layers: sharp.OverlayOptions[] = [];
  if (before) {
    const half = (input: Buffer) =>
      sharp(input, { failOn: "none" }).rotate().resize(W / 2, H, { fit: "cover", position: "centre" }).toBuffer();
    const [b, a] = await Promise.all([fetchPhoto(before, origin, cookie), fetchPhoto(after, origin, cookie)]);
    const [left, right] = await Promise.all([half(b), half(a)]);
    const beforeLabel = label("Before");
    const afterLabel = label("After");
    const afterWidth = (await sharp(afterLabel).metadata()).width ?? 104;
    layers.push(
      { input: left, left: 0, top: 0 },
      { input: right, left: W / 2, top: 0 },
      { input: { create: { width: 4, height: H, channels: 4, background: "#ffffff" } }, left: W / 2 - 2, top: 0 },
      { input: beforeLabel, left: 14, top: 14 },
      { input: afterLabel, left: W - afterWidth - 14, top: 14 },
    );
  } else {
    const a = await fetchPhoto(after, origin, cookie);
    layers.push(
      { input: await sharp(a, { failOn: "none" }).rotate().resize(W, H, { fit: "cover", position: "centre" }).toBuffer(), left: 0, top: 0 },
      { input: label("Finished"), left: 14, top: 14 },
    );
  }
  return sharp({ create: { width: W, height: H, channels: 3, background: "#18222e" } })
    .composite(layers)
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const fail = (status: number, cache: string) => {
    res.statusCode = status;
    res.setHeader("Cache-Control", cache);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end(status === 404 ? "Not found" : "Unavailable");
  };
  if (req.method !== "GET" && req.method !== "HEAD") return fail(405, "no-store");
  const file = String(Array.isArray(req.query.file) ? req.query.file[0] : req.query.file ?? "");
  const m = /^([0-9a-f]{8})-([0-9a-f]{8})\.jpg$/.exec(file);
  if (!m) return fail(404, "public, max-age=0, s-maxage=60");
  const env = supabaseEnv(process.env);
  if (!env) return fail(503, "no-store");

  let job: Job | null;
  try {
    const row = await fetchJobRow(env, m[1]);
    job = row ? toJob(row, env) : null;
  } catch {
    return fail(503, "no-store");
  }
  if (!job) return fail(404, "public, max-age=0, s-maxage=60");
  const version = shareVersion(job);
  if (version !== m[2]) {
    // Old address after the photos changed: send the crawler to the current picture.
    res.statusCode = 302;
    res.setHeader("Location", `/og/jobs/${m[1]}-${version}.jpg`);
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=300");
    res.end();
    return;
  }
  try {
    const jpg = await sharePicture(job, env, originOf(req.headers), previewCookie(req.headers.cookie));
    res.statusCode = 200;
    res.setHeader("Content-Type", "image/jpeg");
    res.setHeader("Content-Length", String(jpg.length));
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    res.end(req.method === "HEAD" ? undefined : jpg);
  } catch {
    fail(502, "public, max-age=0, s-maxage=30");
  }
}
