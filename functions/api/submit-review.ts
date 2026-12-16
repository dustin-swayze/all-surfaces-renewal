import {
  ValidationError,
  email as emailField,
  fetchWithTimeout,
  looksLikeBot,
  oneOf,
  text,
} from "../../api/_lib/guard.ts";
import {
  describeError,
  guardPagesRequest,
  jsonResponse,
  type PagesContext,
} from "../../server/pages-guard.ts";

/**
 * POST /api/submit-review (Cloudflare Pages Function).
 * Mirrors api/submit-review.ts (Vercel). Secrets come from context.env.
 */

const PROJECT_TYPES = ["", "Bathtub", "Countertop", "Sink", "Bathroom", "Repair", "Other"] as const;

export async function onRequest(context: PagesContext): Promise<Response> {
  const guarded = await guardPagesRequest(context.request, {
    name: "review",
    limit: 3,
    windowMs: 15 * 60 * 1000,
  });
  if (guarded instanceof Response) return guarded;
  const { body, ip } = guarded;

  if (looksLikeBot(body)) {
    // Silently succeed so bots don't learn
    return jsonResponse(200, { success: true });
  }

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
      return jsonResponse(400, { error: err.message });
    }
    console.error("[submit-review] validation failed:", describeError(err));
    return jsonResponse(500, { error: "Something went wrong. Please try again later." });
  }

  const ingestKey = context.env.INGEST_API_KEY;
  if (!ingestKey) {
    console.error("[submit-review] INGEST_API_KEY is not set");
    return jsonResponse(200, { success: true });
  }

  try {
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
    }
  } catch (err) {
    console.error(`[submit-review] Ingest fetch failed: ${describeError(err)}`);
  }

  return jsonResponse(200, { success: true });
}
