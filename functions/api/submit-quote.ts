import {
  ValidationError,
  email as emailField,
  fetchWithTimeout,
  looksLikeBot,
  oneOf,
  phone as phoneField,
  text,
} from "../../api/_lib/guard.ts";
import {
  describeError,
  guardPagesRequest,
  jsonResponse,
  type PagesContext,
} from "../../server/pages-guard.ts";

/**
 * POST /api/submit-quote (Cloudflare Pages Function).
 * Mirrors api/submit-quote.ts (Vercel). Secrets come from context.env.
 */

const CONTACT_METHODS = ["phone", "text", "email"] as const;

export async function onRequest(context: PagesContext): Promise<Response> {
  const guarded = await guardPagesRequest(context.request, {
    name: "quote",
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (guarded instanceof Response) return guarded;
  const { body } = guarded;

  if (looksLikeBot(body)) {
    // Silently succeed so bots don't learn
    return jsonResponse(200, { success: true });
  }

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
      return jsonResponse(400, { error: err.message });
    }
    console.error("[submit-quote] validation failed:", describeError(err));
    return jsonResponse(500, { error: "Something went wrong. Please call us instead." });
  }

  const errors: string[] = [];
  const tasks: Promise<void>[] = [];

  const ingestKey = context.env.INGEST_API_KEY;
  if (!ingestKey) {
    console.error("[submit-quote] INGEST_API_KEY is not set");
  } else {
    tasks.push(
      (async () => {
        try {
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

  const formspreeEndpoint = context.env.FORMSPREE_ENDPOINT;
  if (!formspreeEndpoint) {
    console.warn("[submit-quote] FORMSPREE_ENDPOINT is not set — skipping email");
  } else {
    tasks.push(
      (async () => {
        try {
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

  // Always report success: partial backend failures must not show an error.
  return jsonResponse(200, { success: true });
}
