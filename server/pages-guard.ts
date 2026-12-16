import {
  MAX_BODY_BYTES,
  describeError,
  rateLimited,
} from "../api/_lib/guard.ts";

/**
 * Cloudflare Pages Functions counterpart of guardRequest() in api/_lib/guard.ts.
 *
 * This folder is deliberately NOT under functions/, so Pages never routes it.
 * Validation, bot checks, fetchWithTimeout, rateLimited and the constants are
 * reused from the Vercel guard; only the Request/Response plumbing lives here.
 *
 * Import specifiers end in .ts so the same files run unbundled under
 * `node --test` (Node strips the types) and bundled by Pages (esbuild).
 */

export { describeError };

/** Secrets and variables the handlers read (Pages `context.env`). */
export interface Env {
  INGEST_API_KEY?: string;
  FORMSPREE_ENDPOINT?: string;
}

/** Minimal shape of the Pages Functions context (avoids a types dependency). */
export interface PagesContext {
  request: Request;
  env: Env;
}

export interface GuardOptions {
  name: string;
  limit: number;
  windowMs: number;
}

export interface GuardResult {
  body: Record<string, unknown>;
  ip: string;
}

// _headers rules do not apply to Functions responses, so the API sets its own.
const API_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Frame-Options": "DENY",
};

export function jsonResponse(
  status: number,
  body: unknown,
  extra: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...API_HEADERS, ...extra },
  });
}

/**
 * Allowed origins: the two production hosts plus the request's own origin, so
 * every *.pages.dev deployment can post to its own functions. Unlike the
 * Vercel guard there is no localhost allow-list: Vercel only adds it when
 * VERCEL_ENV !== "production", but Pages has no equivalent switch that is
 * safe to rely on (a production deployment would need it off). Local
 * `wrangler pages dev` is still covered by the same-origin rule.
 */
function originAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (origin === "https://allsurfacefix.com" || origin === "https://www.allsurfacefix.com") {
    return true;
  }
  return origin === new URL(request.url).origin;
}

function clientIp(request: Request): string {
  return request.headers.get("cf-connecting-ip")?.trim() || "unknown";
}

/** Runs the same checks, in the same order, as guardRequest(). */
export async function guardPagesRequest(
  request: Request,
  opts: GuardOptions
): Promise<GuardResult | Response> {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed" }, { Allow: "POST" });
  }

  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.startsWith("application/json")) {
    return jsonResponse(415, { error: "Expected application/json" });
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: "Request too large" });
  }

  if (!originAllowed(request)) {
    return jsonResponse(403, { error: "Forbidden" });
  }

  const ip = clientIp(request);
  const retryAfter = rateLimited(`${opts.name}:${ip}`, opts.limit, opts.windowMs);
  if (retryAfter > 0) {
    return jsonResponse(
      429,
      { error: "Too many requests. Please try again later or give us a call." },
      { "Retry-After": String(retryAfter) }
    );
  }

  // content-length may be absent or wrong, so measure the real body.
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonResponse(400, { error: "Invalid JSON" });
  }
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: "Request too large" });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return jsonResponse(400, { error: "Invalid JSON" });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(400, { error: "Invalid request body" });
  }
  if (JSON.stringify(body).length > MAX_BODY_BYTES) {
    return jsonResponse(413, { error: "Request too large" });
  }

  return { body: body as Record<string, unknown>, ip };
}
