/**
 * One finished job's page, /gallery/<slug> (api/job.ts), and its share picture,
 * /og/jobs/<id8>-<version>.jpg (api/job-image.ts).
 *
 * Link previews (Facebook, Messages) don't run scripts, so the title, text and
 * picture have to be in the HTML the server sends, and a job approved a minute
 * ago must work without a rebuild. So the page function reads that one row with
 * the public key, fills the job's head tags into the page shell the build wrote
 * (dist/shell/job.html), and adds the row as a JSON data block for the browser.
 * Everything taken from the row is escaped. The share picture is only ever made
 * from photos on this site or in the site's own gallery bucket.
 *
 * No imports, so the unit tests can load it directly. The slug rules are a copy
 * of src/lib/jobs.ts and the photo rules of src/lib/images.ts (the function
 * can't import from src/); the tests check each pair agrees.
 */

export const SITE_URL = "https://allsurfacefix.com";
export const BRAND = "All Surfaces Renewal and Repair";
const BUCKET = "asr-gallery";
const SELECT = "id,title,category,description,before_image_url,after_image_url";
const CATEGORIES = ["bathtub", "countertop", "sink", "bathroom", "repair", "other"];
const TYPE_FOR_CATEGORY: Record<string, string> = {
  bathtub: "Bathtub",
  bathroom: "Tile and surround",
  countertop: "Countertop",
  sink: "Sink",
  repair: "Repair",
  other: "Other surface",
};

// ---------------------------------------------------------------- slugs (same rules as src/lib/jobs.ts)
const SLUG = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?([0-9a-f]{8})$/;

export function slugWords(title: string): string {
  const words = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let out = "";
  for (const w of words) {
    const next = out ? `${out}-${w}` : w;
    if (next.length > 48) break;
    out = next;
  }
  return out;
}

export function jobSlug(job: { id: string; title: string }): string {
  const id8 = job.id.slice(0, 8).toLowerCase();
  const words = slugWords(job.title);
  return words ? `${words}-${id8}` : id8;
}

export function idPrefixFromSlug(slug: string): string | null {
  if (typeof slug !== "string" || slug.length > 120) return null;
  return SLUG.exec(slug)?.[1] ?? null;
}

// ---------------------------------------------------------------- the row
export interface JobRow {
  id: string;
  title: string | null;
  category: string | null;
  description: string | null;
  before_image_url: string | null;
  after_image_url: string | null;
}

export interface Job {
  id: string;
  title: string;
  category: string;
  description: string | null;
  before: string | null;
  after: string;
  slug: string;
}

export interface SupabaseEnv {
  url: string;
  key: string;
}

/** The public (anon) key and project URL, as the build and the browser use them. */
export function supabaseEnv(env: Record<string, string | undefined>): SupabaseEnv | null {
  const url = (env.SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const key = (env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY ?? "").trim();
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key) return null;
  return { url, key };
}

/**
 * The row whose id starts with these 8 hex digits (UUIDs compare byte by byte,
 * so the range below is exactly that prefix), for this site only. null when
 * there is none (never added, deleted, or hidden). Throws when Supabase can't
 * be reached, so a passing outage is never cached as a 404.
 */
export async function fetchJobRow(
  env: SupabaseEnv,
  id8: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000,
): Promise<JobRow | null> {
  if (!/^[0-9a-f]{8}$/.test(id8)) return null;
  const query =
    `gallery_items?select=${SELECT}&site=eq.allsurfacefix.com` +
    `&id=gte.${id8}-0000-0000-0000-000000000000&id=lte.${id8}-ffff-ffff-ffff-ffffffffffff&limit=2`;
  const res = await fetchImpl(`${env.url}/rest/v1/${query}`, {
    headers: { apikey: env.key, Authorization: `Bearer ${env.key}`, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`gallery_items answered ${res.status}`);
  const rows: unknown = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const row = rows[0] as JobRow;
  return typeof row?.id === "string" && row.id.toLowerCase().startsWith(id8) ? row : null;
}

/**
 * A photo address the server may use: one of the site's own photos
 * (/images/gallery/…) or a file in the site's gallery bucket. Anything else is
 * dropped, so the share picture never fetches from anywhere else.
 */
export function allowedImage(url: unknown, env: SupabaseEnv): string | null {
  if (typeof url !== "string" || url.length > 600 || url.includes("..")) return null;
  if (/^\/images\/gallery\/[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)?$/.test(url)) return url;
  const prefix = `${env.url}/storage/v1/object/public/${BUCKET}/`;
  if (url.startsWith(prefix) && /^[A-Za-z0-9._~%/-]+$/.test(url.slice(prefix.length))) return url;
  return null;
}

/** The row as the page shows it; null when it has no usable finished photo (the gallery skips those too). */
export function toJob(row: JobRow, env: SupabaseEnv): Job | null {
  const after = allowedImage(row.after_image_url, env);
  if (!after) return null;
  const id = String(row.id).toLowerCase();
  const title = (row.title ?? "").trim() || "Refinishing project";
  return {
    id,
    title,
    category: CATEGORIES.includes(String(row.category)) ? String(row.category) : "other",
    description: (row.description ?? "").trim() || null,
    before: allowedImage(row.before_image_url, env),
    after,
    slug: jobSlug({ id, title }),
  };
}

/** Changes when the photos change, so the share picture's address does too (it is cached for a long time). */
export function shareVersion(job: Pick<Job, "before" | "after">): string {
  let h = 0x811c9dc5;
  for (const ch of `${job.before ?? ""}|${job.after}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

// ---------------------------------------------------------------- HTML
export const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** JSON that is safe inside a <script type="application/json"> element. */
export const jsonForScript = (value: unknown): string =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

export function jobDescription(job: Job): string {
  if (job.description) return job.description.length > 200 ? `${job.description.slice(0, 197).trimEnd()}…` : job.description;
  const kind = job.category === "other" ? "refinishing job" : `${TYPE_FOR_CATEGORY[job.category].toLowerCase()} job`;
  return `${job.before ? "Before and after photos of" : "Photos of"} a ${kind} by ${BRAND}.`;
}

/** Where the share picture lives: production pages point at the canonical site, previews at themselves. */
export function shareImageUrl(job: Job, origin: string | null): string {
  const base = !origin || /^https:\/\/(www\.)?allsurfacefix\.com$/.test(origin) ? SITE_URL : origin;
  return `${base}/og/jobs/${job.id.slice(0, 8)}-${shareVersion(job)}.jpg`;
}

// ---------------------------------------------------------------- photos (same rules as src/lib/images.ts)
// The page's photo is drawn by its script, so on its own the browser would only ask for it
// once the scripts had run. The head gets a preload for each photo instead, with the same
// srcset and sizes as the page's <img> (so each is fetched once), and they come down
// alongside the scripts.
const LOCAL = "/images/gallery/";
/** Widths of the original photos that have WebP copies in /images/gallery/opt. */
const LOCAL_WIDTHS: Record<string, number> = {
  "bathroom-01-after": 1200,
  "bathroom-01-before": 1200,
  "bathroom-02-after": 1600,
  "bathroom-02-before": 1600,
  "bathroom-03-after": 1200,
  "bathroom-03-before": 1200,
  "bathtub-01-after": 1200,
  "bathtub-01-before": 1200,
  "countertop-01-after": 1600,
  "countertop-01-before": 1600,
  "countertop-02-after": 1600,
  "countertop-02-before": 1600,
  "showcase-01-clawfoot-feet": 1600,
  "showcase-02-clawfoot-stone": 1600,
  "showcase-03-clawfoot-red": 1600,
  "showcase-04-gray-sink": 1600,
  "sink-01-after": 1600,
  "sink-01-before": 1600,
  "sink-02-after": 1199,
  "sink-02-before": 1200,
};
const V2 = /\/asr-gallery\/v2\/[^/?#]+\/[^/?#]+-(?:after|before)-(\d{1,5})x(\d{1,5})\.jpe?g$/i;
/** The page's photo sizes (SIZES in src/pages/Job.tsx). */
export const JOB_PHOTO_SIZES = "(min-width: 1024px) 680px, 94vw";

/** The srcset the page's <img> has for this photo; null when it has none (it is used as it is). */
export function photoSrcset(url: string): string | null {
  if (url.startsWith(LOCAL)) {
    const base = url.slice(LOCAL.length).replace(/\.(jpe?g|png)$/i, "");
    const w = LOCAL_WIDTHS[base];
    if (!w) return null;
    return [480, 800, Math.min(1200, w)].map((x) => `${LOCAL}opt/${base}-${x}.webp ${x}w`).join(", ");
  }
  const m = V2.exec(url);
  if (!m || !Number(m[1]) || !Number(m[2])) return null;
  const w = Number(m[1]);
  const stem = url.replace(/\.jpe?g$/i, "");
  return [...[480, 800, 1200].filter((x) => x < w).map((x) => `${stem}-${x}.webp ${x}w`), `${url} ${w}w`].join(", ");
}

/** A preload for one of the job's photos; the finished one first in line. */
export function photoPreload(url: string, first: boolean): string {
  const srcset = photoSrcset(url);
  const priority = first ? ' fetchpriority="high"' : "";
  return srcset
    ? `<link rel="preload" as="image" imagesrcset="${esc(srcset)}" imagesizes="${JOB_PHOTO_SIZES}"${priority} />`
    : `<link rel="preload" as="image" href="${esc(url)}"${priority} />`;
}

export function jobHead(job: Job, origin: string | null): string {
  const canonical = `${SITE_URL}/gallery/${job.slug}`;
  const title = esc(`${job.title} | ${BRAND}`);
  const ogTitle = esc(job.title);
  const description = esc(jobDescription(job));
  const image = esc(shareImageUrl(job, origin));
  const alt = esc(job.before ? `Before and after: ${job.title}` : `Finished: ${job.title}`);
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index, follow" />`,
    `<link rel="canonical" href="${canonical}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${ogTitle}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:type" content="image/jpeg" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${alt}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${ogTitle}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${alt}" />`,
    photoPreload(job.after, true),
    ...(job.before ? [photoPreload(job.before, false)] : []),
  ].join("\n    ");
}

/** The row the browser gets (already checked), in the same shape as gallery_items. */
export function jobDataBlock(job: Job): string {
  const row: JobRow = {
    id: job.id,
    title: job.title,
    category: job.category,
    description: job.description,
    before_image_url: job.before,
    after_image_url: job.after,
  };
  return `<script type="application/json" id="job-data">${jsonForScript(row)}</script>`;
}

const HEAD_START = "<!--job-head-->";
const HEAD_END = "<!--/job-head-->";

/** The shell with this job's head tags and data block, or null if the shell isn't the one the build writes. */
export function fillShell(shell: string, job: Job, origin: string | null): string | null {
  const start = shell.indexOf(HEAD_START);
  const end = shell.indexOf(HEAD_END);
  const bodyEnd = shell.lastIndexOf("</body>");
  if (start < 0 || end < start || bodyEnd < end) return null;
  // Slices, not String.replace: a "$&" in a title must stay text.
  return (
    shell.slice(0, start) +
    jobHead(job, origin) +
    shell.slice(end + HEAD_END.length, bodyEnd) +
    `  ${jobDataBlock(job)}\n  ` +
    shell.slice(bodyEnd)
  );
}

/** Used only when the shell can't be fetched: still a correct link preview, and a way on to the gallery. */
export function fallbackPage(job: Job, origin: string | null): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    ${jobHead(job, origin)}
  </head>
  <body>
    <h1>${esc(job.title)}</h1>
    <p>${esc(jobDescription(job))}</p>
    <p><a href="/gallery?job=${esc(job.id)}">See this job in our gallery</a></p>
  </body>
</html>
`;
}

const FALLBACK_404 = `<!doctype html>
<html lang="en" data-page="not-found">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Page Not Found | ${BRAND}</title>
    <meta name="robots" content="noindex" />
  </head>
  <body>
    <h1>That job isn't here</h1>
    <p><a href="/gallery">See all our work</a></p>
  </body>
</html>
`;

// ---------------------------------------------------------------- the request
/** This deployment's own address, from the Host header, for the few hosts it can be. */
export function originOf(headers: Record<string, string | string[] | undefined>): string | null {
  const raw = headers["x-forwarded-host"] ?? headers.host;
  const host = String(Array.isArray(raw) ? raw[0] : raw ?? "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (/^(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(host)) return `http://${host}`;
  if (/^(www\.)?allsurfacefix\.com$/.test(host) || /^[a-z0-9-]+\.vercel\.app$/.test(host)) return `https://${host}`;
  return null;
}

/** Only Vercel's preview sign-in cookie is passed on, so a protected preview can fetch its own shell. */
export function previewCookie(cookie: string | string[] | undefined): string | null {
  const all = Array.isArray(cookie) ? cookie.join("; ") : cookie ?? "";
  const m = /(?:^|;\s*)(_vercel_jwt=[^;]+)/.exec(all);
  return m ? m[1] : null;
}

const pageCache = new Map<string, { html: string; at: number }>();
const PAGE_CACHE_MS = 60_000;

/**
 * The build's page (shell or 404), fetched from the site itself. Kept for a
 * minute per warm instance: long enough to save a fetch per visitor, short
 * enough that after a deploy or a rollback it never points at script files
 * the site no longer has.
 */
export async function ownPage(
  origin: string | null,
  path: string,
  cookie: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  if (!origin) return null;
  const key = `${origin}${path}`;
  const hit = pageCache.get(key);
  if (hit && Date.now() - hit.at < PAGE_CACHE_MS) return hit.html;
  try {
    const res = await fetchImpl(key, {
      headers: cookie ? { cookie } : {},
      signal: AbortSignal.timeout(3000),
    });
    const html = await res.text();
    if (!html.includes("</body>")) return null;
    if (res.ok || path === "/404") pageCache.set(key, { html, at: Date.now() });
    return html;
  } catch {
    return null;
  }
}

export function clearPageCache(): void {
  pageCache.clear();
}

export interface PageResult {
  status: number;
  headers: Record<string, string>;
  body: string;
}

const HTML = "text/html; charset=utf-8";

export async function renderJobPage(opts: {
  slug: string;
  env: Record<string, string | undefined>;
  headers: Record<string, string | string[] | undefined>;
  fetchImpl?: typeof fetch;
}): Promise<PageResult> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const origin = originOf(opts.headers);
  const cookie = previewCookie(opts.headers.cookie);
  const notFound = async (): Promise<PageResult> => ({
    status: 404,
    headers: { "Content-Type": HTML, "Cache-Control": "public, max-age=0, s-maxage=60" },
    body: (await ownPage(origin, "/404", cookie, fetchImpl)) ?? FALLBACK_404,
  });

  const slug = String(opts.slug ?? "").trim().toLowerCase();
  const id8 = idPrefixFromSlug(slug);
  if (!id8) return notFound();

  const env = supabaseEnv(opts.env);
  if (!env) {
    return { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }, body: "The gallery isn't configured on this deployment." };
  }

  let row: JobRow | null;
  try {
    row = await fetchJobRow(env, id8, fetchImpl);
  } catch {
    return {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "30" },
      body: "The gallery can't be reached right now. Please try again in a minute.",
    };
  }
  const job = row ? toJob(row, env) : null;
  if (!job) return notFound();

  if (slug !== job.slug || opts.slug !== slug) {
    return {
      status: 301,
      headers: { Location: `/gallery/${job.slug}`, "Cache-Control": "public, max-age=0, s-maxage=300" },
      body: "",
    };
  }

  const shell = await ownPage(origin, "/shell/job", cookie, fetchImpl);
  const filled = shell && fillShell(shell, job, origin);
  return {
    status: 200,
    headers: {
      "Content-Type": HTML,
      // Edge-cached for 5 minutes, and never served stale after that: a job approved by email
      // shows within 5 minutes with no rebuild, and a job taken down (the approval page's Undo
      // deletes the row and its photos) is gone within the same 5.
      // The plain fallback page isn't kept at all, so the full page returns as soon as it can.
      "Cache-Control": filled ? "public, max-age=0, s-maxage=300" : "no-store",
    },
    body: filled || fallbackPage(job, origin),
  };
}
