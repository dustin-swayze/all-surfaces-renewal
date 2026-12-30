# allsurfacefix.com redesign build (2026-12)

Branch: `redesign/2026-12-build`, cut from `main` at c7ebd24 (the security pass).
**Not merged and not live.** Nothing ships until the owner signs off (see the checklist at the end).

- Preview of the latest site build, 13f9d5f (needs a Vercel login): https://all-surfaces-renewal-47h6c29rn-dustin-swayzes-projects.vercel.app
- Build log: https://vercel.com/dustin-swayzes-projects/all-surfaces-renewal/65XiYn1ATTqFidJsXiZkJMSyd5EP (status: success)
- Supabase data on the preview: open the home page.
  - "See all 17 projects" means the build could read Supabase (the `VITE_SUPABASE_*` variables are set for Preview).
  - "See all 12 projects" means it fell back to the built-in photos.
  - Reviews should show 6 approved reviews.
- Later pushes get a new deployment URL. The branch alias is in the Vercel dashboard under Deployments.

## What changed

- **Routes:** the 7-route prototype is ported: home, services, gallery, about, service area, reviews and quote. `/leave-review` and a real 404 are kept.
- **Old routes:** `/contact` is now a permanent redirect to `/about#contact`.
- **Prerendering:** every route is prerendered at build time with `react-dom/server`, adding no new dependencies.
  - `npm run build` snapshots Supabase, builds the client, builds the SSR bundle, then runs `scripts/prerender.mjs`.
  - Each page ships real HTML with its own title, description, canonical, Open Graph and Twitter tags. The 404 page carries `noindex` and no canonical.
- **Soft 404 fixed:** `vercel.json` drops the catch-all SPA rewrite in favour of `cleanUrls` and `trailingSlash: false`. Unknown paths now get `404.html` with a real 404 status. Headers and CSP are unchanged.
- **Supabase data:** the gallery and reviews still load live from Supabase. The build snapshots them (`src/data/generated/`, gitignored), so first paint and hydration match, and the data refreshes after load. Only approved reviews are shown, and none are invented.
- **Forms:** the `/api` handlers are untouched, and the payloads match their contracts, including the honeypot and fill time.
  - The quote form now has three steps, a progress bar, a GOV.UK-style error summary and an inline success state.
  - Bug fixed: a real click on Continue at step 2 used to submit the request straight away (React reused the button as `type=submit`).
- **Structured data:** LocalBusiness JSON-LD (HomeAndConstructionBusiness) uses only facts from the live site and has no ratings markup.
- **Images:** WebP srcsets (480/800/1200) for the gallery photos, plus an Open Graph image and a WebP logo.
- **Page weight (round 2):**
  - **No supabase-js in the browser.** The site only reads two public tables, so it now makes two plain REST reads (the same queries as the build snapshot). That cut about 200 KB of auth, realtime and storage code.
  - **One code chunk per page.** Each page's code loads only on that page: the gallery and its lightbox on `/gallery`, the slider on the pages that show it. Prerendering still uses every page in full. The current page's chunk is preloaded, and later navigations keep the old page on screen until the next one is ready.
  - **Result:** the main bundle went from 457 KB to 179 KB (132 → 59 KB gzipped), and a page now loads 51–63 KB of compressed JS in total.
  - **One image preload:** only the home hero photo is preloaded and fetched at high priority.
  - **Still loaded in full:** dashboard-uploaded gallery photos come straight from Supabase Storage as full-size JPEGs (115–434 KB). They load lazily, but resizing them would need Supabase's paid image transforms or an image step in the build.
  - `@supabase/supabase-js` is removed from package.json, since nothing imports it any more.
- **Sitemap:** updated (adds about and service-area, drops contact).
- **CSP:** no inline scripts or styles. Dynamic values (slider position, view-transition names) go through CSSOM, which the CSP allows.
- **Local preview:** `npm run preview` runs `scripts/serve-dist.mjs`. It serves `dist` with the vercel.json headers, redirects and 404.
  - `--api=stub` runs the real handlers with fake env values and a fetch stub that never leaves the machine.
  - `.env` is never read.

## Supabase reads without supabase-js: the choice and why

**Chosen: plain `fetch` to the same Supabase REST endpoints the library called.** This is `src/lib/supabase.ts`, used by `useReviews` and `useGalleryItems`.

**What stays the same:**
- **Endpoints and queries.** The browser still sends `GET /rest/v1/reviews` and `GET /rest/v1/gallery_items` with the same filters and order as before:
  - `site=eq.allsurfacefix.com`;
  - `approved=eq.true` for reviews;
  - `display_order` ascending, then newest first.
- **Key and RLS.** The same public anon key (`VITE_SUPABASE_ANON_KEY`) goes in the `apikey` and `Authorization: Bearer` headers, exactly as supabase-js sent it. So the same row-level-security policies decide what can be read.
- **CSP.** The Supabase origin was already in `connect-src`, so the policy needs no change.
- **Writes.** The browser still never writes to Supabase. Quotes and reviews go through the existing `/api/submit-quote` and `/api/submit-review`, which forward them server-side as before.
- **Environment variables.** There are no new ones, on the server or in the browser. A preview needs exactly the `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` it needed before.

**Why not route reads through `/api`:** the two existing functions only accept form submissions; there's no read function to reuse. Reads through the server would need:
- a new function;
- server-side Supabase credentials, which means a new Vercel environment variable. A preview without it would silently lose reviews and gallery data;
- an extra serverless hop on every page view.

The `fetch` route keeps the security model identical and drops about 200 KB of JavaScript.

**The dependency:** before uninstalling `@supabase/supabase-js`, I grepped `api/`, `scripts/`, the configs and `src/`. Nothing imports it. The build-time snapshot (`scripts/snapshot-data.mjs`) already used plain REST, and the review ingest goes through `/api/submit-review` with `fetch`. After removal: the build passes, `tsc` on `api/*.ts` passes, and the review form passes against the local stub.

**Verified (headless Chrome against the local build):**
- The live read drives the UI, not just the snapshot, which holds the same rows. I altered the live response in flight, and the altered text appeared on `/reviews`, in the home reviews rail and on `/gallery`.
- The requests were GETs with the filters above and both headers present (values not printed). Upstream returned 200: 6 reviews and 17 gallery items.
- When the live read fails (a forced 500), the page keeps the 6 snapshot reviews, with no script errors.
- Submitting a review against the local stub returns 200, and the success message takes focus. The handler logged the ingest call it would have made; nothing left the machine.

## Owner facts (src/data/owner-facts.ts)

Every fact only the owner can give is one entry in `src/data/owner-facts.ts`, null until the owner confirms it, with the question to ask them beside it. Filling one in puts it on the site.

While a fact is missing, the dev server and Vercel previews show a dashed note where it would go ("[…, to confirm with the owner.]"). Production builds leave the note out. They also leave out the two questions on Before you book that have no answer without their fact (cost without starting prices, warranty without the terms), and the links that promise those answers change to match. `npm run build` ends with `scripts/check-owner-notes.mjs`, which fails a production build if a note reaches any page. `VITE_OWNER_NOTES=on` shows the notes in any build; `=off` hides them anywhere.

The facts: how appointments are confirmed; where prices start; the prep steps and coating; hours before a tub or counter can be used; airing out and how long the smell lasts; the warranty; care beyond the list; whether national average costs may be shown beside the options (production hides that column until the owner says yes); the owner's name, words and portrait; towns beyond the Tri-Cities; a number that takes texts; the Google review link.

Warranty and turnaround claims are held back. Only "within one business day" and "free, no-obligation quote" are kept, because the live site already says them.

## Motion spec

| Element | Trigger | Duration | Easing | Reduced motion |
|---|---|---|---|---|
| Buttons, chips | hover / press | 160ms | ease-out | instant state change |
| Link arrow nudge | hover / focus | 160ms | ease-out | none |
| Service card lift | hover / focus-within | 180ms | ease-out | none (focus ring only) |
| Headline highlight draw | page load, once | 450ms after 250ms | ease-out | shown fully drawn |
| Mobile menu | open | 220ms | ease-out | appears instantly |
| Section reveal | scroll (`view()` timeline, in `@supports`) | scroll-linked | linear | static, always visible |
| "How it works" line and dots | scroll (named view timeline, cover 18–48%) | scroll-linked | linear | line drawn, dots filled |
| **Home slider hint (signature)** | hero 60% visible, once | 1100ms after 600ms | cubic-bezier(.37,0,.2,1) | not played |
| Before/after slider | drag, tap, arrow keys (native range) | follows input | none | same, no animation |
| Quote progress bar | step change | 280ms | ease-out | instant |
| Quote step panel | step change (`@starting-style`) | 300ms, ±16px from direction of travel | ease-out | instant swap |
| Success panel and tick | submit success | 350ms, then tick clip-path 420ms | ease-out | static |
| Gallery filter reflow | chip click (View Transition) | browser default (~250ms) | ease-out | none |
| Lightbox | open / close (View Transition morph from thumbnail) | 340ms (fallback fade 220ms) | ease-out | none |
| Review rail | swipe (scroll-snap) or Prev/Next | native smooth scroll | browser | instant jump |

Nothing loops, and nothing auto-advances. Only transform, opacity and clip-path animate (the slider drives clip-path and transform through a registered `--pos` property).

## Checks run (local `dist` with vercel.json headers)

- `npm run build` passes. `npm run typecheck:api` (tsc on api/*.ts) passes.
- **Every route plus the 404, in the built-in browser at 1280 and 375:**
  - console clean (no CSP or hydration errors), hydrated, no `style=` attributes;
  - correct title and canonical, no horizontal overflow (a rail overflow bug was found and fixed);
  - the 404 page returns status 404 with noindex.
- **axe-core 4.11** (wcag2a/aa, 2.1, 2.2, best-practice) on 9 routes at 390 and 1440: 0 violations.
  - Contrast items axe could not judge (text over the tile pattern) were computed by hand. Every text pair is ≥ 5:1, and white-on-amber is never used for text.
- **Reduced motion (headless Chrome):** zero running animations at load and on scroll, and the hero is visible at once.
- **With motion on:** the hint plays once and clears, and scroll timelines are active.
- **Keyboard:**
  - the skip link focuses main;
  - the lightbox opens with focus on Close, arrow keys move the slider 5% a step, and Esc closes and returns focus to the thumbnail;
  - Enter continues on the quote steps.
- **After the round 2 weight cuts:** every route re-checked in headless Chrome at 390 and 1280 with the real CSP: hydrated, console clean, no overflow. axe still reports 0 violations.
  - Header-link navigation loads the next page's chunk on demand, and updates the title and canonical. Focus moves to main.
  - The two Supabase REST reads return 200 under the CSP.
  - The client-only render path used by `npm run dev` (empty `#root`, so `createRoot` and lazy pages) renders home, gallery, quote and the 404 with a clean console.
- **Review form (round 2):** run end to end against the local stubbed handler only.
  - Submitting it empty lists three errors in a summary that takes focus, and sends nothing.
  - The star rating works from the keyboard (Tab into the group, then the arrow keys).
  - The character count updates as you type.
  - The real handler accepted the submission and returned 200. It logged the review-ingest call it would have made, and the call never left the machine.
  - The success message appears and takes focus.
- **Quote form:** run end to end against the local stubbed handler only. The success state shows, and the handler's outbound calls were logged, not sent.
- **No form was submitted on a preview or on the live site.**

## Speed comparison with the live site

**Method:**
- Lighthouse isn't installed on this machine, so this is a stand-in that mirrors Lighthouse's mobile throttling.
- Tool: Playwright driving installed Chrome, headless.
- Device: 390×844 at 2× pixel density, mobile with touch.
- Network: 150 ms round trip, 1.6 Mbps down, 750 kbps up. CPU slowed 4×.
- Cache: cold, with a new browser context for every load. Two loads per page; the table shows the median.
- Metrics come from the browser's own performance entries:
  - first contentful paint (FCP) and largest contentful paint (LCP);
  - layout shift (CLS);
  - blocking time (TBT), summed from long tasks over 50 ms;
  - the load event;
  - bytes on the wire, read from the network layer.
- Pages compared: home, gallery and quote.
  - Live: https://allsurfacefix.com, served by Vercel.
  - Redesign: the local `dist` build, served by `scripts/serve-dist.mjs`.

### Round 1 (2026-12-15, before the weight cuts)

| Page | FCP live → new | LCP live → new | CLS | TBT live → new | Load event | Transfer |
|---|---|---|---|---|---|---|
| Home | 1476 → 1176 ms | 1476 → 1176 ms | 0 → 0 | 0 → 61 ms | 1.2 → 3.1 s | 245 → 583 KB |
| Gallery | 1400 → 944 ms | 1400 → 1244 ms | 0 → 0 | 0 → 1 ms | 1.2 → 3.4 s | 244 → 635 KB |
| Quote | 1428 → 924 ms | 1428 → 924 ms | 0 → 0 | 3 → 0 ms | 1.2 → 2.8 s | 242 → 498 KB |

**Caveat: this round is not like for like.** Vercel compresses every response, but the local server sent everything uncompressed. That inflates the redesign's transfer sizes and load times, and the JavaScript alone was 456 KB uncompressed (131 KB gzipped).

Even so, the redesign paints its first and largest content sooner on all three pages, because the HTML is prerendered. Layout shift stays at zero on both sites. The home page showed a small blocking-time cost from hydration on a slow CPU.

### Round 2 (2026-12-15, after the weight cuts, like for like)

This round uses the same method, pages and throttling. The local server now compresses responses the way Vercel does: brotli where the browser accepts it, otherwise gzip.

| Page | FCP live → new | LCP live → new | CLS | TBT live → new | Load event | Transfer | Requests |
|---|---|---|---|---|---|---|---|
| Home | 1428 → 956 ms | 1428 → 956 ms | 0 → 0 | 0 → 0 ms | 1.21 → 1.04 s | **246 → 165 KB** | 9 → 23 |
| Gallery | 1428 → 920 ms | 1428 → 1224 ms | 0 → 0 | 0 → 0 ms | 1.23 → 0.94 s | 244 → 203 KB | 7 → 23 |
| Quote | 1528 → 716 ms | 1528 → 716 ms | 0 → 0 | 3 → 0 ms | 1.25 → 0.77 s | 242 → 77 KB | 5 → 8 |

The redesign is now ahead or level on every timing and weight measure. The home page's compressed transfer is about a third lighter than the live site's.

It makes more requests because the JavaScript is split into small per-page chunks, and it shows more photos. Vercel serves over HTTP/2, which runs many requests over one connection, while this local server uses HTTP/1.1. So the extra requests should cost less in production than they did here.

Two caveats:
- Each figure is the median of two cold loads on one machine. Expect ±100 ms of noise.
- The local server applies brotli at maximum quality; Vercel's exact level may differ slightly.

### Round 3 (2026-12-30): both builds local, served the same way

Rounds 1 and 2 timed the live site over the internet against a local build, which is not like for like. This round replaces them:
- `main` (c7ebd24, the live site's code) is built in a scratch copy, and both builds are served by `scripts/serve-dist.mjs --api=stub`: one server, one machine, the same throttling as above.
- Both are built with made-up Supabase values pointing at their own local server, which answers the data reads from the same snapshot (17 jobs, 6 reviews). Nothing comes from the real database.
- Three cold loads per page, medians. Re-run with `scripts/phone-speed.mjs`.

| Page | main: main content on screen · transfer · requests | this branch | CLS |
|---|---|---|---|
| Home | 1.26 s · 123 KB · 6 | 0.92 s · 168 KB · 23 | 0 → 0 |
| Gallery | 4.55 s · 1,984 KB · 15 | 0.88 s · 209 KB · 25 | 0 → 0 |
| Job page | (no such page) | 1.13 s · 112 KB · 15 | 0 |
| Quote | 1.20 s · 119 KB · 4 | 0.86 s · 89 KB · 12 | 0 → 0 |

"Main content on screen" is LCP.
- Fixed in this round:
  - The gallery's first job was lazy-loaded (1.21 → 0.88 s, now at first paint).
  - The job page's photo waited for the scripts (1.27 → 1.13 s), fixed with a preload in the head the function fills.
- Home transfers 45 KB more than main: main showed no photos on its first screen, while the branch shows the before/after slider and the first jobs.
- Home and quote already show their main content at first paint. Blocking every script moves first paint only 0.08 s (home) and 0.16 s (quote), so the 52 KB script is not what holds them up.
- On the job page, the 0.35 s left after first paint is the script drawing the slider. Removing it would mean rendering the page's body in the function.
- Runs differ by about ±0.05 s.
- With 60 jobs (`STUB_JOBS=60`, checked by `scripts/qa-many-jobs.mjs`):
  - The gallery transfers 187 KB in 23 requests on first load, against 209 KB in 25 with 17 jobs.
  - Its compressed HTML grows from 5.9 to 8.5 KB and the data chunk from 3.4 to 4.3 KB; photos still load as you scroll.
  - Timings with test jobs are not comparable, because their photos are answered outside the slow-line simulation.

## Review page for the owner (round 3)

`docs/review/` holds a review page the owner can open on a phone without a Vercel login. It is published to the owner as a private Claude artifact.
- **Screenshots:** every route, live against redesign, at 390 and 1440 wide.
- **Clips:** the four signature motion moments.
- **Tables:** the speed table, the motion spec and the approval checklist.

Its screenshots and clips are made by the two capture scripts there and are not committed. See `docs/review/README.md`.

## Not verified

- View Transition visuals in Safari and Firefox, where the fallbacks apply. (The rail's Previous/Next buttons were checked in Chrome: Next moves one card, and Previous turns on.)
- The preview deployment itself, which sits behind the Vercel login: real 404 status, redirect, headers, and whether the Preview env has the `VITE_SUPABASE_*` vars (without them the gallery shows the 12 built-in jobs and reviews show the placeholder).
- Lighthouse itself was not run (it isn't installed here). The section above is a throttled stand-in.
- Chrome logs a warning for `browsing-topics` in the existing Permissions-Policy header. That header came from the security pass and was left as is.

## Owner approval checklist

- [ ] Open the preview on a phone and a desktop. Check every page reads right and the photos are the owner's own jobs.
- [ ] Go through `src/data/owner-facts.ts` with the owner: each entry has the question to ask. Anything left null stays off the live site.
- [ ] Confirm the facts used: phone, email, hours, "11 years", the Tri-Cities service area, and "reply within one business day".
- [ ] Check that the Vercel Preview and Production envs both have `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] Decide on the logo: the existing logo is kept on the new palette.
- [ ] After approval only: merge to `main`. Then, if wanted, send one supervised real test lead on production and confirm it arrives.
