# SEO and structured-data audit: live site against the redesign (2026-12-15)

**In short:** the live site's raw HTML tells search engines every page is the home page, and link previews show the logo for every page. The redesign fixes both, and each page now has its own share card. Four small gaps found in the redesign are fixed on `redesign/2026-12-build`. A few items need the owner (listed at the end).

**How this was checked:**
- **Live (allsurfacefix.com):** the raw HTML fetched with curl, which is what Google reads first and the only thing Facebook, iMessage, LinkedIn and X read. Status codes come from header-only requests. Its per-page titles and JSON-LD come from its source on `main`.
- **Redesign:** the built `dist/`, checked by `scripts/seo-check.mjs` (`npm run check:seo`). Its `--server` option runs against `scripts/serve-dist.mjs`, which applies the vercel.json redirects, clean URLs and 404.
- **Not checked:** the Vercel preview itself (it needs a login), and Google's Rich Results Test (it needs the public URL).

## Before and after

| Check | Live site now | Redesign |
|---|---|---|
| **Titles** | Every URL's HTML carries the home page's title. Each page's own title appears only after JavaScript runs. | Each page has its own title in the HTML. |
| **Descriptions** | Same: one description in the HTML, per-page ones only after JavaScript. | Each page has its own, 112–153 characters. |
| **Canonical URL** | **Every page says its canonical is the home page**, including /services, /gallery and unknown URLs. JavaScript never corrects it. This asks Google to treat every page as a copy of the home page. | Each page points at itself (absolute, no trailing slash). The 404 page has none. |
| **Open Graph** (Facebook, iMessage, LinkedIn) | One set for every URL: og:url is always the home page, and the image is the square logo, with no size or alt text. | Each page has its own title, description and URL, and its own 1200×630 share card with size and alt text. The cards were added in this audit; before, every page shared one photo. |
| **X / Twitter card** | A small "summary" card with the logo, the same on every page. | A large-image card showing each page's own card, with alt text (added in this audit). |
| **Robots meta** | None (indexed by default). | `index, follow`; the 404 page is `noindex`. |
| **JSON-LD** | HomeAndConstructionBusiness, added by JavaScript on the home page only, so not in the HTML. It claims `priceRange: "$$"`, which no page states. It has no hours: the display text didn't fit the format, so the script skipped it. | In the HTML of every page: a WebSite node (the site name for Google) plus HomeAndConstructionBusiness. It carries the name, phone, email, Johnson City TN, the three towns, the stated Mon–Fri 8–5 hours, Facebook, and the six services, each linked to its section on /services. No price range and no ratings. |
| **sitemap.xml** | 7 URLs, including /contact. | The 8 canonical pages: about and service-area added, contact dropped. It matches the canonicals exactly. |
| **robots.txt** | Allows everything; points at the sitemap. | Unchanged. |
| **Unknown URL** | 200, serving the home page shell (a "soft 404"). | **404**, with a noindex "page not found" page. |
| **Trailing slash** (`/services/`) | 200: a second copy of the page. | 308 to `/services`. |
| **`.html` URL** (`/services.html`) | 200: another copy. | 308 to `/services`. |
| **/contact** | 200 (its own page). | 308 (permanent) to `/about#contact`. |
| **http → https** | 308. | 308 (Vercel, unchanged). |
| **www.allsurfacefix.com** | **Fails**: its certificate doesn't cover `www`, so browsers show an error. | Same (a domain setting, not code; see below). |
| **One `<h1>` per page, `lang="en"`** | Not checkable in the raw HTML (client-rendered). | Yes, on every page. |
| **Internal links** | Not checkable in the raw HTML. | All point at real pages; none at redirects or 404s. |

## Fixed in this audit (commit 5181464)

- **Removed `priceRange: "$$"` from the JSON-LD.** It came from the old site's script, and no page states a price. Add it back only once the owner confirms a range.
- **Added a WebSite node** to the JSON-LD, so Google can show "All Surfaces Renewal and Repair" as the site name above each result.
- **Added `twitter:image:alt`**, to match `og:image:alt`.
- **Trimmed the home description** from 162 to 149 characters.
- **Added `scripts/seo-check.mjs`** (`npm run check:seo`), which repeats every check above after any build. It now reports 0 failures.

## Share images (commit 104c442)

**Before:** the live site shares its square logo for every page. Until this audit, the redesign shared one photo for every page: a tub before and after.

**Now:** each of the eight pages has its own 1200×630 card in the site's style. It shows:
- the page's own headline, with its amber underline;
- the logo, the three towns and the phone number;
- one of the owner's own jobs, split before and after like the site's slider.

Each card's alt text says what it shows. The 404 page keeps the general photo.

<p>
<img src="../public/images/og/home.jpg" width="24%" alt="Home page share card">
<img src="../public/images/og/services.jpg" width="24%" alt="Services share card">
<img src="../public/images/og/gallery.jpg" width="24%" alt="Gallery share card">
<img src="../public/images/og/about.jpg" width="24%" alt="About share card">
<img src="../public/images/og/service-area.jpg" width="24%" alt="Service area share card">
<img src="../public/images/og/reviews.jpg" width="24%" alt="Reviews share card">
<img src="../public/images/og/quote.jpg" width="24%" alt="Quote share card">
<img src="../public/images/og/leave-review.jpg" width="24%" alt="Leave a review share card">
</p>

**How they're made:**
- `scripts/og-images.mjs` lays out each card as a small HTML page, renders it in headless Chrome, and saves a 70–100 KB JPEG to `public/images/og/`. The images are committed.
- No package was installed: the script borrows Playwright from another project on this PC (`PLAYWRIGHT=file:///…/node_modules/playwright/index.mjs node scripts/og-images.mjs`).
- The script isn't part of `npm run build`, so **re-run it whenever a headline changes**. `npm run check:seo` fails if a card's headline no longer matches its page's `<h1>`.

### Plan: make the cards inside `npm run build` (not done: it needs new packages)

The build can't draw an image today: the repo has no image library, and Vercel's build machines have no Chrome. To make the cards on every build:

1. **Add two dev packages:** `satori` (lays out a card and returns SVG) and `@resvg/resvg-js` (turns the SVG into PNG). They're the pair behind Vercel's own `@vercel/og`, and they need no browser.
2. **Commit two openly licensed font files.** The build machine has none of the system fonts the site names. Use a Palatino-style serif, such as TeX Gyre Pagella, for the headline, and a plain sans, such as Inter, for the small text. The current cards use Windows' Palatino Linotype, which can't be committed.
3. **Port the card layout** from `scripts/og-images.mjs`. Satori supports a subset of CSS (flexbox, absolute positioning, borders, images), so a few details may need redoing; for example, the amber underline could become a bottom border. Give it the JPEG photos, not the WebP copies.
4. **Call it from `scripts/prerender.mjs`** for each route, writing `dist/images/og/<page>.png`, and point the meta tags there. Then delete the committed JPEGs, `scripts/og-images.mjs` and the headline check in `seo-check.mjs`.
5. **Expect** PNG files several times larger than today's JPEGs, which is fine for link previews, and a few more seconds per build.

Not recommended: `@vercel/og` in an `/api/og` function would draw each card on request. That adds a server function and a cold start for every crawler, for images that change only when a headline does.

## For the owner

- **Add `www.allsurfacefix.com` in Vercel → Project → Domains**, set to redirect to `allsurfacefix.com`. Right now `www` shows a certificate error.
- **After launch, in Google Search Console:** submit `https://allsurfacefix.com/sitemap.xml` and request indexing of the main pages. Because of the old canonical, Google may have folded every page into the home page, so the pages need re-crawling.
- **Then run Google's Rich Results Test** on the home page, which needs the public URL.
- **Refresh the link previews.** Facebook keeps the old logo preview for links already shared. Run each main page through Facebook's Sharing Debugger and press "Scrape Again" to show the new card.
- **Confirm Johnson City, TN** as the business's base in search data. The old site's data said so, and the new footer shows it.
- **Title length is your call.** Five titles run 70–90 characters, so search results will cut the "| All Surfaces Renewal and Repair" ending at around 60. Google already shows the site name above each result, so little is lost. A shorter ending such as "| All Surfaces Renewal" (the words on the logo) would fit.
