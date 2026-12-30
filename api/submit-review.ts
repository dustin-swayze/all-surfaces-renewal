import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  ValidationError,
  describeError,
  email as emailField,
  fetchWithTimeout,
  guardRequest,
  looksLikeBot,
  oneOf,
  text,
} from "./_lib/guard.js";

/**
 * POST /api/submit-review
 *
 * Server-side handler for the All Surfaces "Leave a Review" form.
 * Runs as a Vercel serverless function — the INGEST_API_KEY never
 * reaches the browser.
 *
 * 1. Method / content-type / size / Origin / best-effort rate-limit checks.
 * 2. Honeypot + fill-time check (drops bot submissions silently).
 * 3. Validates field shape, lengths and allowed values.
 * 4. POSTs to the portfolio review-ingest endpoint → saves the review
 *    to Supabase with `approved = false` for manual review on the
 *    dswayze.dev dashboard.
 *
 * If the review isn't saved the answer is an error (429 when the endpoint says
 * too many requests, otherwise 502).
 *
 * The customer's view: form submits → quick "thanks, we'll review it"
 * confirmation. Reviews appear publicly only after manual approval.
 */

const PROJECT_TYPES = ["", "Bathtub", "Countertop", "Sink", "Bathroom", "Repair", "Other"] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const guarded = guardRequest(req, res, {
    name: "review",
    limit: 3,
    windowMs: 15 * 60 * 1000,
  });
  if (!guarded) return;
  const { body, ip } = guarded;

  // ── Honeypot + timing ─────────────────────────────────────────────────────
  if (looksLikeBot(body)) {
    // Silently succeed so bots don't learn
    return res.status(200).json({ success: true });
  }

  // ── Read + validate fields ───────────────────────────────────────────────
  let customerName: string, ratingNum: number, reviewText: string, email: string, projectType: string;
  try {
    customerName = text(body.customer_name, { label: "Name", required: true, max: 80 });
    ratingNum = Number(body.rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      throw new ValidationError("Rating must be between 1 and 5.");
    }
    reviewText = text(body.text, {
      label: "Review text",
      required: true,
      min: 10,
      max: 2000,
      multiline: true,
    });
    email = emailField(body.email);
    projectType = oneOf(body.project_type, PROJECT_TYPES, "Project type", "");
  } catch (err) {
    if (err instanceof ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("[submit-review] validation failed:", describeError(err));
    return res.status(500).json({ error: "Something went wrong. Please try again later." });
  }

  // ── Forward to portfolio review ingest ────────────────────────────────────
  const notSent = () =>
    res.status(502).json({ error: "Your review didn't reach us." });
  const ingestKey = process.env.INGEST_API_KEY;
  if (!ingestKey) {
    console.error("[submit-review] INGEST_API_KEY is not set");
    return notSent();
  }

  try {
    // Key sent as a header too; drop `&key=` once dswayze.dev reads the header.
    const ingestRes = await fetchWithTimeout(
      `https://dswayze.dev/api/reviews/ingest?source=allsurfacefix.com&key=${encodeURIComponent(ingestKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Ingest-Key": ingestKey },
        body: JSON.stringify({
          customer_name: customerName,
          rating: ratingNum,
          text: reviewText,
          email: email || null,
          project_type: projectType || null,
          submitter_ip: ip === "unknown" ? null : ip,
          source: "Website",
          site: "allsurfacefix.com",
        }),
      }
    );
    if (!ingestRes.ok) {
      console.error(`[submit-review] Ingest endpoint returned ${ingestRes.status}`);
      if (ingestRes.status === 429) {
        return res.status(429).json({
          error: "Too many reviews were sent from this connection just now. Please wait a few minutes.",
        });
      }
      return notSent();
    }
  } catch (err) {
    console.error(`[submit-review] Ingest fetch failed: ${describeError(err)}`);
    return notSent();
  }

  return res.status(200).json({ success: true });
}
