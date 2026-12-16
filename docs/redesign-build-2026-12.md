# allsurfacefix.com redesign build (2026-12)

Branch: `redesign/2026-12-build`, cut from `main` at c7ebd24 (the security pass).
**Not merged and not live.** Nothing ships until the owner signs off (see the checklist at the end).

- Preview (needs a Vercel login): https://all-surfaces-renewal-iwsdgiq4r-dustin-swayzes-projects.vercel.app
- Build log: https://vercel.com/dustin-swayzes-projects/all-surfaces-renewal/2pa3pATvzEPMG5qNxs1Uax4YM164 (status: success)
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
- **Sitemap:** updated (adds about and service-area, drops contact).
- **CSP:** no inline scripts or styles. Dynamic values (slider position, view-transition names) go through CSSOM, which the CSP allows.
- **Local preview:** `npm run preview` runs `scripts/serve-dist.mjs`. It serves `dist` with the vercel.json headers, redirects and 404.
  - `--api=stub` runs the real handlers with fake env values and a fetch stub that never leaves the machine.
  - `.env` is never read.

## Placeholders (visible on the pages in [brackets])

- Owner's name, portrait and a few words, on About.
- The full list of surrounding towns, on Service area.
- The Google review link, on Reviews.
- Warranty and turnaround claims are held back. Only "within one business day" is kept, because the live site already says it.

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

## Not verified

- The review form against the stub. It was reviewed against the handler contract but not submitted locally.
- The rail Prev/Next buttons, and View Transition visuals in Safari and Firefox (where the fallbacks apply).
- The preview deployment itself, which sits behind the Vercel login: real 404 status, redirect, headers, and whether the Preview env has the `VITE_SUPABASE_*` vars (without them the gallery shows the 12 built-in jobs and reviews show the placeholder).
- Lighthouse itself was not run (it isn't installed here). The section above is a throttled stand-in.
- Chrome logs a warning for `browsing-topics` in the existing Permissions-Policy header. That header came from the security pass and was left as is.

## Owner approval checklist

- [ ] Open the preview on a phone and a desktop. Check every page reads right and the photos are the owner's own jobs.
- [ ] Confirm or supply: owner name and portrait, the town list, the Google review link, and any warranty or turnaround wording.
- [ ] Confirm the facts used: phone, email, hours, "11 years", the Tri-Cities service area, and "reply within one business day".
- [ ] Check that the Vercel Preview and Production envs both have `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] Decide on the logo: the existing logo is kept on the new palette.
- [ ] After approval only: merge to `main`. Then, if wanted, send one supervised real test lead on production and confirm it arrives.
