# SEO and structured-data audit: live site against the redesign (2026-12-15)

**In short:** the live site's raw HTML tells search engines every page is the home page, and link previews show the logo for every page. The redesign fixes both. Four small gaps found in the redesign are fixed on `redesign/2026-12-build`. A few items need the owner (listed at the end).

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
| **Open Graph** (Facebook, iMessage, LinkedIn) | One set for every URL: og:url is always the home page, and the image is the square logo, with no size or alt text. | Each page has its own title, description and URL. The 1200×630 image has its size and alt text. |
| **X / Twitter card** | A small "summary" card with the logo, the same on every page. | A large-image card per page, with alt text (alt added in this audit). |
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

## For the owner

- **Add `www.allsurfacefix.com` in Vercel → Project → Domains**, set to redirect to `allsurfacefix.com`. Right now `www` shows a certificate error.
- **After launch, in Google Search Console:** submit `https://allsurfacefix.com/sitemap.xml` and request indexing of the main pages. Because of the old canonical, Google may have folded every page into the home page, so the pages need re-crawling.
- **Then run Google's Rich Results Test** on the home page, which needs the public URL.
- **Confirm Johnson City, TN** as the business's base in search data. The old site's data said so, and the new footer shows it.
- **Title length is your call.** Five titles run 70–90 characters, so search results will cut the "| All Surfaces Renewal and Repair" ending at around 60. Google already shows the site name above each result, so little is lost. A shorter ending such as "| All Surfaces Renewal" (the words on the logo) would fit.
