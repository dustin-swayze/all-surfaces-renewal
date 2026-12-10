import type { VercelRequest, VercelResponse } from "@vercel/node";
import {
  ValidationError,
  describeError,
  email as emailField,
  fetchWithTimeout,
  guardRequest,
  looksLikeBot,
  oneOf,
  phone as phoneField,
  text,
} from "./_lib/guard.js";

/**
 * POST /api/submit-quote
 *
 * Server-side handler for the All Surfaces quote form.
 * Runs as a Vercel serverless function — the INGEST_API_KEY never
 * reaches the browser.
 *
 * 1. Method / content-type / size / Origin / best-effort rate-limit checks
 * 2. Honeypot + fill-time check (drops bot submissions silently)
 * 3. Validates every field (type, length, allowed values, no control chars)
 * 4. POSTs to the portfolio ingest endpoint → saves lead to Supabase
 * 5. Forwards to Formspree → sends email notification to owner
 *    (the recipient is fixed in the Formspree form settings, never taken
 *    from user input)
 */

const CONTACT_METHODS = ["phone", "text", "email"] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const guarded = guardRequest(req, res, {
    name: "quote",
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!guarded) return;
  const { body } = guarded;

  // ── Honeypot + timing ─────────────────────────────────────────────────────
  if (looksLikeBot(body)) {
    // Silently succeed so bots don't learn
    return res.status(200).json({ success: true });
  }

  // ── Validate fields ───────────────────────────────────────────────────────
  let name: string,
    phone: string,
    email: string,
    serviceType: string,
    location: string,
    description: string,
    preferredContactMethod: (typeof CONTACT_METHODS)[number];
  try {
    name = text(body.name, { label: "Name", required: true, max: 100 });
    phone = phoneField(body.phone);
    email = emailField(body.email);
    // Free text (not an allow-list) so renaming a service in
    // src/data/services.ts can never start rejecting real leads.
    serviceType = text(body.serviceType, { label: "Service", required: true, max: 100 });
    location = text(body.location, { label: "Location", max: 120 });
    description = text(body.description, {
      label: "Project description",
      required: true,
      max: 5000,
      multiline: true,
    });
    preferredContactMethod = oneOf(
      body.preferredContactMethod,
      CONTACT_METHODS,
      "Preferred contact method",
      "phone"
    );
  } catch (err) {
    if (err instanceof ValidationError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("[submit-quote] validation failed:", describeError(err));
    return res.status(500).json({ error: "Something went wrong. Please call us instead." });
  }

  const errors: string[] = [];
  const tasks: Promise<void>[] = [];

  // ── 1. Send to portfolio lead ingest endpoint ─────────────────────────────
  const ingestKey = process.env.INGEST_API_KEY;
  if (!ingestKey) {
    console.error("[submit-quote] INGEST_API_KEY is not set");
  } else {
    tasks.push(
      (async () => {
        try {
          // The key is sent as a header. It is still also sent in the query
          // string because the dswayze.dev endpoint currently reads it there;
          // drop `&key=` once that endpoint accepts the header (query strings
          // end up in request logs).
          const ingestRes = await fetchWithTimeout(
            `https://dswayze.dev/api/leads/ingest?source=allsurfacefix.com&key=${encodeURIComponent(ingestKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Ingest-Key": ingestKey },
              body: JSON.stringify({
                name,
                phone,
                email: email || null,
                message: [
                  `Service: ${serviceType}`,
                  location ? `Location: ${location}` : null,
                  `Preferred contact: ${preferredContactMethod}`,
                  `\n${description}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
              }),
            }
          );
          if (!ingestRes.ok) errors.push(`ingest status ${ingestRes.status}`);
        } catch (err) {
          errors.push(`ingest ${describeError(err)}`);
        }
      })()
    );
  }

  // ── 2. Forward to Formspree for email notification ────────────────────────
  const formspreeEndpoint = process.env.FORMSPREE_ENDPOINT;
  if (!formspreeEndpoint) {
    console.warn("[submit-quote] FORMSPREE_ENDPOINT is not set — skipping email");
  } else {
    tasks.push(
      (async () => {
        try {
          // name/phone are validated single-line (no CR/LF), so the subject
          // cannot carry injected headers.
          const payload: Record<string, string> = {
            name,
            phone,
            email,
            serviceType,
            location,
            description,
            preferredContactMethod,
            _subject: `New quote request from ${name} (${phone})`,
          };
          if (email) payload._replyto = email;

          const formspreeRes = await fetchWithTimeout(formspreeEndpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(payload),
          });
          if (!formspreeRes.ok) errors.push(`formspree status ${formspreeRes.status}`);
        } catch (err) {
          errors.push(`formspree ${describeError(err)}`);
        }
      })()
    );
  }

  await Promise.all(tasks);

  if (errors.length > 0) {
    console.error("[submit-quote] Errors:", errors.join("; "));
  }

  // Always return success to the user — partial backend failures shouldn't
  // show an error to the customer who filled out the form.
  return res.status(200).json({ success: true });
}
