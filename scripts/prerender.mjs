// Build step 3: write one static HTML file per route.
//
// Runs after `vite build` (browser bundle, dist/) and `vite build --ssr`
// (dist-ssr/entry-server.js). For every route in src/routes.ts it renders the
// page with react-dom/server and writes dist/<file>, with that page's title,
// description, canonical, Open Graph tags and the LocalBusiness JSON-LD in the
// raw HTML. dist/404.html is the not-found page; vercel.json serves it with a
// real 404 status now that the catch-all SPA rewrite is gone.
//
// Each finished job's own page (/gallery/<slug>) is sent by api/job.ts, so a
// job approved after the build works too. This writes the shell it fills in,
// dist/shell/job.html (the page's loading view, with markers around the head
// tags the function replaces), and adds the jobs known now to the sitemap.
//
// No new dependencies: react-dom/server ships with react-dom.
process.env.NODE_ENV = 'production';

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fillTemplate } from './fill-template.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const ssrDir = resolve(root, 'dist-ssr');

const { render, ROUTES, NOT_FOUND, canonicalFor, pageFor, structuredData, jobPages } = await import(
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
const jsonLd = JSON.stringify(structuredData()).replace(/</g, '\\u003c');
const OG_IMAGE = 'https://allsurfacefix.com/images/og/og-before-after.jpg';
const OG_ALT = 'A green bathtub before refinishing, and the same tub refinished white';

// Each page's code is its own chunk (main.tsx). Preload the chunk this route
// needs, plus the shared chunks it imports, so they download alongside the
// main bundle instead of after it. The entry itself is already a <script>.
const manifestPath = resolve(dist, '.vite', 'manifest.json');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
function chunksFor(key, seen = new Set()) {
  const entry = manifest[key];
  if (!entry || entry.isEntry || seen.has(key)) return [];
  seen.add(key);
  return [entry.file, ...(entry.imports || []).flatMap((k) => chunksFor(k, seen))];
}
function preloads(path, html) {
  const page = pageFor(path);
  const key = `src/pages/${page}.tsx`;
  if (!manifest[key]) throw new Error(`No chunk in the Vite manifest for ${key}`);
  const links = [...new Set(chunksFor(key))].map((f) => `<link rel="modulepreload" crossorigin href="/${f}" />`);
  // The one high-priority image on the page (the home hero), preloaded so it
  // starts before the stylesheet and scripts are parsed.
  const hero = html.match(/<img\b[^>]*\bfetchpriority="high"[^>]*>/);
  if (hero) {
    const attr = (name) => hero[0].match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1]; // React writes srcSet
    const srcset = attr('srcset');
    const sizes = attr('sizes');
    links.unshift(
      `<link rel="preload" as="image" href="${attr('src')}"${srcset ? ` imagesrcset="${srcset}"` : ''}${sizes ? ` imagesizes="${sizes}"` : ''} fetchpriority="high" />`,
    );
  }
  return links;
}

function head(meta, extra = []) {
  const indexable = meta.index !== false;
  const canonical = indexable ? canonicalFor(meta) : null;
  // Each page's own share card (scripts/og-images.mjs); the 404 keeps the general photo.
  const image = meta.image ? `https://allsurfacefix.com/images/og/${meta.image}` : OG_IMAGE;
  const imageAlt = esc(meta.imageAlt ?? OG_ALT);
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
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${imageAlt}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${imageAlt}" />`,
    `<script type="application/ld+json">${jsonLd}</script>`,
    ...extra,
  ]
    .filter(Boolean)
    .join('\n    ');
}

const pages = [...ROUTES, NOT_FOUND];
for (const meta of pages) {
  const path = meta.path === '/404' ? '/__not-found__' : meta.path;
  const html = render(path);
  if (!html || html.length < 200) throw new Error(`Empty render for ${meta.path}`);
  let page = fillTemplate(template, head(meta, preloads(path, html)), html);
  // Marked so a job page answered with this 404 (api/job.ts) shows it as is, rather than looking the job up.
  if (meta === NOT_FOUND) page = page.replace('<html lang="en">', '<html lang="en" data-page="not-found">');
  writeFileSync(resolve(dist, meta.file), page);
  console.log(`[prerender] ${meta.path.padEnd(14)} -> dist/${meta.file} (${(page.length / 1024).toFixed(1)} KB)`);
}

// The job page shell. api/job.ts swaps everything between the markers for the
// job's own title, description, canonical and share tags, and adds the job's
// data; this version is only ever seen directly, so it is noindex.
{
  const path = '/gallery/__shell__';
  const html = render(path);
  if (!html.includes('aria-busy')) throw new Error('The job shell did not render the loading view');
  const shellHead = [
    '<!--job-head-->',
    `<title>${esc(`Our work | ${'All Surfaces Renewal and Repair'}`)}</title>`,
    '<meta name="description" content="Before and after photos of one of our jobs." />',
    '<meta name="robots" content="noindex" />',
    '<!--/job-head-->',
    `<script type="application/ld+json">${jsonLd}</script>`,
    ...preloads(path, html),
  ].join('\n    ');
  const page = template.replace('<!--app-head-->', shellHead).replace('<!--app-html-->', html);
  mkdirSync(resolve(dist, 'shell'), { recursive: true });
  writeFileSync(resolve(dist, 'shell', 'job.html'), page);
  console.log(`[prerender] job shell      -> dist/shell/job.html (${(page.length / 1024).toFixed(1)} KB)`);
}

// Jobs known at build time go in the sitemap, after the gallery.
{
  const file = resolve(dist, 'sitemap.xml');
  const xml = readFileSync(file, 'utf8');
  const jobs = jobPages();
  const entries = jobs
    .map((p) => `  <url>\n    <loc>https://allsurfacefix.com${p}</loc>\n    <changefreq>yearly</changefreq>\n    <priority>0.5</priority>\n  </url>\n`)
    .join('');
  if (!xml.includes('</urlset>')) throw new Error('dist/sitemap.xml has no </urlset>');
  writeFileSync(file, xml.replace('</urlset>', `${entries}</urlset>`));
  console.log(`[prerender] sitemap.xml    +${jobs.length} job pages`);
}

rmSync(ssrDir, { recursive: true, force: true });
rmSync(resolve(dist, '.vite'), { recursive: true, force: true }); // build metadata, not for the web
