# Security pass, Dec 2026 (branch `security/2026-12-pass`)

Not merged. `npm run build` passes. Test both forms on this branch's Vercel preview before merging.

## What changed
- `vercel.json`: Content Security Policy (self plus the Supabase project host only), HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP, X-Frame-Options, no-store on `/api`; the SPA rewrite no longer catches `/api`.
- `api/_lib/guard.ts`, shared by both form handlers: POST and JSON only, 16 KB body cap, Origin check, best-effort per-IP rate limit, honeypot and fill-time checks, field validation (including email header injection), 8-second fetch timeouts, generic error messages.
- Ingest key also sent as an `X-Ingest-Key` header (query string kept for now).
- LocalBusiness JSON-LD fixed (opening hours, address); `/leave-review` added to the sitemap; `npm audit fix` (lockfile only).

## Note for visual work
Any new font, analytics, map, video or widget host must be added to the CSP in `vercel.json`, or the browser will block it. Self-hosting fonts avoids that. See `docs/design-brief-2026-12.md` on branch `design/brief-2026-12`.

## Owner checklist
- [ ] Review Supabase table grants and RLS for `reviews`, `gallery_items`, `leads` and the gallery storage bucket (details are in Dustin's private notes)
- [ ] Move the form endpoint to a server-only `FORMSPREE_ENDPOINT` and remove any `VITE_` copy
- [ ] Once the receiving endpoint accepts the header, drop the ingest key from the query string and rotate it
- [ ] Optional: Vercel Firewall rate-limit rule on `/api/*`
- [ ] Later (breaking): react-router 7, React 19, Vite 7, Tailwind 4
