import type { VercelRequest, VercelResponse } from "@vercel/node";
import { renderJobPage } from "./_lib/job-page.js";

/**
 * GET /gallery/<slug> (vercel.json rewrites it here as ?slug=<slug>): one
 * finished job's page, with its own title, text and share picture in the HTML,
 * for a job approved a minute ago as much as one known at build time.
 * Unknown or deleted jobs get the site's 404 page with a real 404 status.
 * See api/_lib/job-page.ts.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end();
    return;
  }
  const slug = Array.isArray(req.query.slug) ? req.query.slug[0] : req.query.slug;
  const page = await renderJobPage({ slug: slug ?? "", env: process.env, headers: req.headers });
  res.statusCode = page.status;
  for (const [key, value] of Object.entries(page.headers)) res.setHeader(key, value);
  res.end(req.method === "HEAD" ? undefined : page.body);
}
