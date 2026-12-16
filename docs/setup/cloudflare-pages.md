# Cloudflare Pages runbook

This repository deploys to Cloudflare Pages (Git integration) as well as Vercel. Both work from the same code; Vercel stays live until you switch the domain.

## What is in the repo for Cloudflare

| Path | Purpose |
| --- | --- |
| `functions/api/submit-quote.ts`, `functions/api/submit-review.ts` | Pages Functions for `POST /api/submit-quote` and `/api/submit-review`. Same checks, validation, outbound calls and responses as the Vercel handlers in `api/`. |
| `server/pages-guard.ts` | Pages request handling (method, content type, size, origin, rate limit, JSON parsing). Outside `functions/` on purpose so Pages never routes it. It reuses the validation, bot check, timeout and rate-limit helpers from `api/_lib/guard.ts`. |
| `public/_headers` | Security headers for static files (same set as `vercel.json`). |
| `public/_routes.json` | Only `/api/*` runs Functions; all static requests skip them. |
| `tests/` | Node test suite for both functions. |

### Behavior differences from Vercel

- **Origin allow-list:** `https://allsurfacefix.com`, `https://www.allsurfacefix.com`, and the request's own origin (so every `*.pages.dev` preview can post to its own functions). Vercel instead uses its `VERCEL_URL` variables.
- **No localhost origins.** The Vercel guard adds `localhost:5173/4173/3000` whenever `VERCEL_ENV` is not `production`. Pages has no equivalent production flag, so the strict production rule is used everywhere. Local `wrangler pages dev` still works because it is same-origin.
- **Client IP** comes from `CF-Connecting-IP` (Vercel: `x-real-ip` / `x-forwarded-for`).
- The body size limit is enforced on the real body text, not only on `Content-Length`.
- Pages ignores `_headers` for Function responses, so the functions set the API headers themselves (no-store, `default-src 'none'`, HSTS, nosniff and so on). That avoids two conflicting CSP headers on `/api/*`.
- The rate limit is best-effort and per instance, like on Vercel.
- An unknown `/api/...` path returns the SPA `index.html` on Pages (Vercel excludes `/api` from its rewrite). Harmless; only the two real endpoints exist.

### SPA fallback

`vercel.json` rewrites every non-API path to `/index.html`. Pages does this by default: when the build output has no top-level `404.html`, unknown paths serve `index.html`. `dist/` has no `404.html`, so no `_redirects` file is needed. Do not add a `404.html`, or deep links (for example `/services`) would break.

## Running the tests

```bash
node --test "tests/*.test.ts"
```

Needs Node 22.18 or newer (Node 24 is installed locally); no packages and no network. Node strips the TypeScript types itself. The functions import the shared guard with a `.ts` extension, which both Node and the Pages bundler resolve. The Vercel handlers keep their `.js` specifiers and are not touched by these tests.

To try the functions locally with the Pages runtime (needs `npx wrangler`, not a project dependency): `npm run build`, then `npx wrangler pages dev dist`.

## 1. Create the Pages project

1. Cloudflare dashboard -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**; authorize GitHub and pick this repository.
2. Production branch: `main`.
3. Build settings: framework preset **None** (or Vite), **Build command** `npm run build`, **Build output directory** `dist`.
4. **Environment variables** (Settings -> Variables and Secrets), for both Production and Preview:
   - Plain text: `NODE_VERSION` = `22`, plus every `VITE_*` variable listed in `docs/setup/deployment.md`. These are baked into the public bundle at build time, so they are not secret.
   - **Encrypted (secret):** `FORMSPREE_ENDPOINT`, `INGEST_API_KEY`. Copy the values from the Vercel project settings; never commit them or paste them into issues or chat.
5. Save and deploy. The first build gives you `https://<project>.pages.dev`.

If a secret is missing the form still reports success to the visitor, same as on Vercel: no `INGEST_API_KEY` means no lead/review is stored; no `FORMSPREE_ENDPOINT` means no notification email. Check the function logs (Deployment -> Functions -> Real-time logs).

Changing a variable only affects the next deployment: redeploy after editing.

## Previews and rollback

- Every branch and pull request gets its own URL (`<branch>.<project>.pages.dev`, and a per-commit URL). The forms on a preview post to that preview's own functions, so you can test them end to end. Use secrets for Preview too, or the forms will skip the backends.
- **Rollback:** project -> **Deployments** -> pick an earlier successful production deployment -> **Rollback to this deployment** (or "Manage deployment" -> rollback). Instant, no git operation.

## 2. Move the domain

A bare (apex) domain like `allsurfacefix.com` can only be attached to Pages if the domain's **nameservers** are on Cloudflare. DNS is at GoDaddy today. The `www` hostname can be a CNAME, but moving the nameservers fixes both and gives the `www` host a valid certificate (today's www certificate error).

Do this in order and do not rush it:

1. **Test first.** On the `*.pages.dev` address and on a preview URL: click through the pages, open a deep link directly, send a test quote and a test review, confirm the email and the lead/review arrive.
2. **Copy every DNS record from GoDaddy** (screenshot or export the full list): the A/CNAME records for the site, and above all any **MX and TXT** records (email, SPF, DKIM, DMARC, verification codes). Missing an MX record breaks email.
3. In Cloudflare: **Add a site** -> `allsurfacefix.com` (Free plan). It scans existing records; compare against your copy and add anything missing. For records that are not the website itself (mail, verification), set proxy status to **DNS only** (grey cloud). Leave the website records until step 5.
4. In GoDaddy, change the domain's **nameservers** to the two Cloudflare gives you. Wait until Cloudflare shows the site as Active (minutes to hours). Mail and the current Vercel site keep working because the copied records are the same.
5. In the Pages project -> **Custom domains** -> add `allsurfacefix.com` and `www.allsurfacefix.com`. Cloudflare creates the DNS records and replaces the old Vercel A/CNAME records for those hosts. Wait for both to show **Active** and certificates to issue.
6. Check **both** `https://allsurfacefix.com` and `https://www.allsurfacefix.com` in a browser: valid padlock, site loads, forms work (the apex and www origins are already allowed). Check email still arrives.
7. **Keep the Vercel project for a week** as a fallback. After that, remove the Vercel project (and the old domain entries inside it).

### Undo each step

- Step 7 (Vercel removed): re-import the repo in Vercel; set its env vars again.
- Step 5 (custom domains): remove the domains from the Pages project and put the old records back in Cloudflare DNS (A `@` -> the Vercel address, CNAME `www` -> `cname.vercel-dns.com`, as in `deployment.md`; Vercel still has the project during the first week).
- Step 4 (nameservers): set GoDaddy's nameservers back to GoDaddy's defaults. DNS reverts to the records you copied in step 2.
- Steps 1-3 change nothing live; just stop.
- A bad deploy at any time: use the dashboard rollback above.
