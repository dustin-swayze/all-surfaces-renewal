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
import {
  QUOTE_MAX_BODY_BYTES,
  emailPhotoLine,
  parsePhotos,
  photoLine,
  photoStatus,
  savePhotos,
} from "./_lib/photos.js";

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
 * 4. Saves any photos to the dswayze.dev photos endpoint (10 s timeout; the function may run 30 s, vercel.json)
 * 5. In parallel:
 *    - POSTs to the portfolio ingest endpoint → saves lead to Supabase
 *    - Forwards to Formspree → sends email notification to owner
 *      (the recipient is fixed in the Formspree form settings, never taken
 *      from user input)
 *
 * Photos are optional (up to 4 JPEGs the browser has already shrunk) and never
 * go inside the lead. They are only read when VITE_QUOTE_PHOTOS=on, the switch
 * that also shows the photo field. QUOTE_PHOTOS_DELIVERY picks the mode (see
 * docs/quote-photos.md):
 *   unset (default): step 4, then the lead and email carry one line with a link
 *                    to the photo page, or saying the photos couldn't be saved
 *   "formspree":     no step 4; the photos are attached to the Formspree email
 *                    (needs a Formspree plan with file uploads; the request
 *                    becomes multipart/form-data)
 *
 * The answer is a success when at least one of the two in step 5 accepted the
 * request, and a 502 when neither did.
 */

const CONTACT_METHODS = ["phone", "text", "email"] as const;

/** The same switch that shows the photo field (vite.config.ts), read on each request. */
const quotePhotosEnabled = () => process.env.VITE_QUOTE_PHOTOS === "on";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const guarded = guardRequest(req, res, {
    name: "quote",
    limit: 5,
    windowMs: 15 * 60 * 1000,
    maxBytes: QUOTE_MAX_BODY_BYTES,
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

  // ── Photos ────────────────────────────────────────────────────────────────
  const { photos, dropped } = parsePhotos(quotePhotosEnabled() ? body.photos : undefined);
  const attached = photos.length + dropped;
  const viaFormspree = process.env.QUOTE_PHOTOS_DELIVERY === "formspree";
  const ingestKey = process.env.INGEST_API_KEY;
  const formspreeEndpoint = process.env.FORMSPREE_ENDPOINT;
  const emailFiles = viaFormspree && formspreeEndpoint ? photos : [];
  let savedPhotos = 0;
  let note: string | null;

  if (emailFiles.length > 0) {
    note = emailPhotoLine(attached, emailFiles.length);
  } else {
    let result: { saved: number; url: string | null } = { saved: 0, url: null };
    // Saved before the lead is sent, so the lead and email can link to them.
    if (!viaFormspree && photos.length > 0) {
      if (!ingestKey) {
        console.error("[submit-quote] INGEST_API_KEY is not set — photos not saved");
      } else {
        const outcome = await savePhotos({ customer: name, photos, key: ingestKey });
        if (outcome.error) console.error("[submit-quote] photos not saved:", outcome.error);
        result = outcome;
      }
    }
    savedPhotos = result.saved;
    note = photoLine(attached, result);
  }

  // True once the lead endpoint or the email service has accepted the request.
  let delivered = false;
  const errors: string[] = [];
  const tasks: Promise<void>[] = [];

  // ── 1. Send to portfolio lead ingest endpoint ─────────────────────────────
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
                  note,
                  `\n${description}`,
                ]
                  .filter(Boolean)
                  .join("\n"),
              }),
            }
          );
          if (ingestRes.ok) delivered = true;
          else errors.push(`ingest status ${ingestRes.status}`);
        } catch (err) {
          errors.push(`ingest ${describeError(err)}`);
        }
      })()
    );
  }

  // ── 2. Forward to Formspree for email notification ────────────────────────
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
          if (note) payload.photos = note;

          let formspreeRes: Response;
          if (emailFiles.length > 0) {
            // File uploads only work as multipart/form-data. fetch sets the
            // boundary itself, so no Content-Type header here.
            const form = new FormData();
            for (const [k, v] of Object.entries(payload)) form.append(k, v);
            emailFiles.forEach((ph, i) =>
              form.append(`photo${i + 1}`, new Blob([ph.bytes], { type: ph.contentType }), ph.filename)
            );
            formspreeRes = await fetchWithTimeout(formspreeEndpoint, {
              method: "POST",
              headers: { Accept: "application/json" },
              body: form,
            });
          } else {
            formspreeRes = await fetchWithTimeout(formspreeEndpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify(payload),
            });
          }
          if (formspreeRes.ok) {
            delivered = true;
            if (emailFiles.length > 0) savedPhotos = emailFiles.length;
          } else {
            errors.push(`formspree status ${formspreeRes.status}`);
          }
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

  // Nothing took the request, so the customer needs to know to try again or call.
  if (!delivered) {
    return res.status(502).json({ error: "Your request didn't reach us." });
  }

  // One failed route out of two is still a success: the request reached us.
  // "photos" lets the form say honestly whether the photos made it.
  return res.status(200).json({
    success: true,
    photos: photoStatus(attached, savedPhotos),
  });
}
