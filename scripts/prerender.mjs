// Build step 3: write one static HTML file per route.
//
// Runs after `vite build` (browser bundle, dist/) and `vite build --ssr`
// (dist-ssr/entry-server.js). For every route in src/routes.ts it renders the
// page with react-dom/server and writes dist/<file>, with that page's title,
// description, canonical, Open Graph tags and the LocalBusiness JSON-LD in the
// raw HTML. dist/404.html is the not-found page; vercel.json serves it with a
// real 404 status now that the catch-all SPA rewrite is gone.
//
// No new dependencies: react-dom/server ships with react-dom.
process.env.NODE_ENV = 'production';

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const ssrDir = resolve(root, 'dist-ssr');

const { render, ROUTES, NOT_FOUND, canonicalFor, localBusinessJsonLd } = await import(
  pathToFileURL(resolve(ssrDir, 'entry-server.js')).href
);

const template = readFileSync(resolve(dist, 'index.html'), 'utf8');
if (!template.includes('<!--app-head-->') || !template.includes('<!--app-html-->')) {
  throw new Error('dist/index.html is missing the <!--app-head--> / <!--app-html--> markers');
}

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// JSON-LD is a data block, not a script the browser runs, so the CSP
// (script-src 'self') does not apply to it. '<' is escaped so a value can
// never close the element.
const jsonLd = JSON.stringify(localBusinessJsonLd()).replace(/</g, '\\u003c');
const OG_IMAGE = 'https://allsurfacefix.com/images/og/og-before-after.jpg';

function head(meta) {
  const indexable = meta.index !== false;
  const canonical = indexable ? canonicalFor(meta) : null;
  return [
    `<title>${esc(meta.title)}</title>`,
    `<meta name="description" content="${esc(meta.description)}" />`,
    `<meta name="robots" content="${indexable ? 'index, follow' : 'noindex'}" />`,
    canonical ? `<link rel="canonical" href="${canonical}" />` : '',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="All Surfaces Renewal and Repair" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:title" content="${esc(meta.title)}" />`,
    `<meta property="og:description" content="${esc(meta.description)}" />`,
    canonical ? `<meta property="og:url" content="${canonical}" />` : '',
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="A green bathtub before refinishing, and the same tub refinished white" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ');
}

const pages = [...ROUTES, NOT_FOUND];
for (const meta of pages) {
  const html = render(meta.path === '/404' ? '/__not-found__' : meta.path);
  if (!html || html.length < 200) throw new Error(`Empty render for ${meta.path}`);
  const page = template.replace('<!--app-head-->', head(meta)).replace('<!--app-html-->', html);
  writeFileSync(resolve(dist, meta.file), page);
  console.log(`[prerender] ${meta.path.padEnd(14)} -> dist/${meta.file} (${(page.length / 1024).toFixed(1)} KB)`);
}

rmSync(ssrDir, { recursive: true, force: true });
