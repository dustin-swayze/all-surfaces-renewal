import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * Shared request guards for the /api form handlers.
 *
 * Files under api/_lib are not deployed as their own endpoints (Vercel skips
 * paths that start with an underscore), so this is just a shared module.
 *
 * Nothing in here adds a dependency. Every check is cheap and runs before any
 * outbound call is made.
 */

/** Largest JSON body we accept. The real forms send well under 8 KB. */
export const MAX_BODY_BYTES = 16 * 1024;

/** Timeout for each outbound call (ingest endpoint, Formspree). */
export const OUTBOUND_TIMEOUT_MS = 8000;

/** A human cannot fill and submit either form faster than this. */
const MIN_FILL_MS = 2500;

/** Error whose message is safe to show to the person filling in the form. */
export class ValidationError extends Error {}

// ── Origin check ────────────────────────────────────────────────────────────

function allowedOrigins(): Set<string> {
  const origins = new Set<string>([
    "https://allsurfacefix.com",
    "https://www.allsurfacefix.com",
  ]);
  // Vercel system env vars (host names without a scheme) so that preview
  // deployments of this project can submit to their own /api.
  for (const host of [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]) {
    if (host) origins.add(`https://${host}`);
  }
  if (process.env.VERCEL_ENV !== "production") {
    origins.add("http://localhost:5173");
    origins.add("http://localhost:4173");
    origins.add("http://localhost:3000");
  }
  return origins;
}

// ── Best-effort rate limiting ───────────────────────────────────────────────
//
// IMPORTANT: this is best-effort only. Serverless instances are short-lived
// and requests can land on different instances, so the counters below are
// per-instance and reset on cold starts. It stops a single script hammering a
// warm instance; it is not a real quota. For a hard limit use a shared store
// (Upstash Redis / Vercel KV) or the Vercel Firewall rate-limit rules.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientIp(req: VercelRequest): string {
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp) return realIp.trim();
  const xff = req.headers["x-forwarded-for"];
  const first = (Array.isArray(xff) ? xff[0] : xff)?.split(",")[0]?.trim();
  return first || "unknown";
}

function rateLimited(key: string, limit: number, windowMs: number): number {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return 0;
  }
  bucket.count += 1;
  return bucket.count > limit ? Math.ceil((bucket.resetAt - now) / 1000) : 0;
}

// ── Request guard ───────────────────────────────────────────────────────────

export interface GuardOptions {
  /** Short name used for the rate-limit bucket and log prefix. */
  name: string;
  /** Max requests per IP per window (per warm instance). */
  limit: number;
  windowMs: number;
  /** Largest body this route accepts. Defaults to MAX_BODY_BYTES. */
  maxBytes?: number;
}

export interface GuardResult {
  body: Record<string, unknown>;
  ip: string;
}

/**
 * Runs method, content-type, size, origin and rate-limit checks.
 * Returns the parsed body, or null after sending an error response.
 */
export function guardRequest(
  req: VercelRequest,
  res: VercelResponse,
  opts: GuardOptions
): GuardResult | null {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "Method not allowed" });
    return null;
  }

  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (!contentType.startsWith("application/json")) {
    res.status(415).json({ error: "Expected application/json" });
    return null;
  }

  const maxBytes = opts.maxBytes ?? MAX_BODY_BYTES;
  const declaredLength = Number(req.headers["content-length"] || 0);
  if (declaredLength > maxBytes) {
    res.status(413).json({ error: "Request too large" });
    return null;
  }

  const origin = req.headers.origin;
  if (typeof origin !== "string" || !allowedOrigins().has(origin)) {
    res.status(403).json({ error: "Forbidden" });
    return null;
  }

  const ip = clientIp(req);
  const retryAfter = rateLimited(`${opts.name}:${ip}`, opts.limit, opts.windowMs);
  if (retryAfter > 0) {
    res.setHeader("Retry-After", String(retryAfter));
    res.status(429).json({ error: "Too many requests. Please try again later or give us a call." });
    return null;
  }

  let body: unknown;
  try {
    body = req.body; // @vercel/node parses lazily and throws on bad JSON
  } catch {
    res.status(400).json({ error: "Invalid JSON" });
    return null;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Invalid request body" });
    return null;
  }
  if (JSON.stringify(body).length > maxBytes) {
    res.status(413).json({ error: "Request too large" });
    return null;
  }

  return { body: body as Record<string, unknown>, ip };
}

// ── Spam signals ────────────────────────────────────────────────────────────

/**
 * True when the honeypot is filled or the form was submitted faster than a
 * person could. `_elapsed` is measured in the browser (ms since the form
 * mounted), so clock skew does not matter. A missing value is allowed so a
 * browser tab still running an older bundle can submit.
 */
export function looksLikeBot(body: Record<string, unknown>): boolean {
  const gotcha = body._gotcha;
  if (typeof gotcha === "string" && gotcha.trim() !== "") return true;
  if (gotcha !== undefined && typeof gotcha !== "string") return true;

  const elapsed = body._elapsed;
  if (elapsed !== undefined) {
    if (typeof elapsed !== "number" || !Number.isFinite(elapsed)) return true;
    if (elapsed < MIN_FILL_MS) return true;
  }
  return false;
}

// ── Field validation ────────────────────────────────────────────────────────

// Control characters. Single-line fields allow none (this also blocks CR/LF,
// so nothing user-supplied can inject e-mail headers); multi-line fields
// allow tab and newline only.
const SINGLE_LINE_BAD = /[\u0000-\u001F\u007F\u2028\u2029]/;
const MULTI_LINE_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

interface TextOptions {
  label: string;
  required?: boolean;
  min?: number;
  max: number;
  multiline?: boolean;
}

export function text(value: unknown, opts: TextOptions): string {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") throw new ValidationError(`${opts.label} is invalid.`);
  let v = value.trim();
  if (opts.multiline) v = v.replace(/\r\n?/g, "\n");
  if (!v) {
    if (opts.required) throw new ValidationError(`${opts.label} is required.`);
    return "";
  }
  const min = opts.min ?? 1;
  if (v.length < min || v.length > opts.max) {
    throw new ValidationError(`${opts.label} must be ${min}–${opts.max} characters.`);
  }
  if ((opts.multiline ? MULTI_LINE_BAD : SINGLE_LINE_BAD).test(v)) {
    throw new ValidationError(`${opts.label} contains invalid characters.`);
  }
  return v;
}

const EMAIL_RE = /^[^\s@<>()[\]",;:\\]+@[^\s@<>()[\]",;:\\]+\.[A-Za-z]{2,}$/;

export function email(value: unknown, required = false): string {
  const v = text(value, { label: "Email", required, max: 254 });
  if (v && !EMAIL_RE.test(v)) throw new ValidationError("Email address looks invalid.");
  return v;
}

export function phone(value: unknown): string {
  const v = text(value, { label: "Phone number", required: true, max: 30 });
  const digits = v.replace(/\D/g, "").length;
  if (!/^[0-9+().\-\s#xX]+$/.test(v) || digits < 7 || digits > 15) {
    throw new ValidationError("Phone number looks invalid.");
  }
  return v;
}

export function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string,
  fallback?: T
): T {
  if ((value === undefined || value === "") && fallback !== undefined) return fallback;
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new ValidationError(`${label} is invalid.`);
}

// ── Outbound fetch ──────────────────────────────────────────────────────────

export function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(OUTBOUND_TIMEOUT_MS) });
}

/** Log an error without echoing user data or provider response bodies. */
export function describeError(err: unknown): string {
  if (err instanceof Error) return err.name === "TimeoutError" ? "timeout" : err.name;
  return "unknown error";
}
