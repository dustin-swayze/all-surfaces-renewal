// SEO and structured-data check for the prerendered site in dist/. No dependencies.
//
//   npm run build && node scripts/seo-check.mjs
//   node scripts/seo-check.mjs --server=http://localhost:3000   (also checks status codes and redirects
//                                                                against scripts/serve-dist.mjs)
//
// Exits 1 if anything fails. Warnings (lengths that search results may cut) don't fail the run.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const SITE = 'https://allsurfacefix.com';
const server = process.argv.find((a) => a.startsWith('--server='))?.slice(9);

// The route list, read from the built HTML files rather than the TypeScript source.
const PAGES = [
  ['/', 'index.html'], ['/services', 'services.html'], ['/before-you-book', 'before-you-book.html'], ['/gallery', 'gallery.html'], ['/about', 'about.html'],
  ['/service-area', 'service-area.html'], ['/reviews', 'reviews.html'], ['/quote', 'quote.html'],
  ['/leave-review', 'leave-review.html'], ['/404', '404.html'],
];

const fails = [];
const warns = [];
const fail = (where, msg) => fails.push(`${where}: ${msg}`);
const warn = (where, msg) => warns.push(`${where}: ${msg}`);
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function metaTag(html, attr, name) {
  const re = new RegExp(`<meta\\s+${attr}="${name.replace(/[:.]/g, '\\$&')}"\\s+content="([^"]*)"`, 'i');
  const m = html.match(re);
  return m ? decode(m[1]) : null;
}

// Each finished job's own page (/gallery/<slug>, api/job.ts), for the jobs in the build's snapshot.
// src/lib/jobs.ts has no imports, so Node runs it as is (type stripping, Node 22.18+).
const { jobPath } = await import(pathToFileURL(join(root, 'src', 'lib', 'jobs.ts')).href);
const snapshotFile = join(root, 'src', 'data', 'generated', 'snapshot.json');
const snapshotRows = existsSync(snapshotFile) ? JSON.parse(readFileSync(snapshotFile, 'utf8')).gallery ?? [] : [];
const JOB_PAGES = snapshotRows
  .filter((r) => r.after_image_url)
  .map((r) => jobPath({ id: String(r.id), title: (r.title ?? '').trim() || 'Refinishing project' }))
  .filter(Boolean);

/** Width and height of a PNG or JPEG file (a path or the bytes), read from its header. */
function imageSize(file) {
  const b = Buffer.isBuffer(file) ? file : readFileSync(file);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  return null;
}

function localFile(url) {
  if (!url?.startsWith(SITE + '/')) return null;
  return join(dist, decodeURIComponent(url.slice(SITE.length + 1).split(/[?#]/)[0]));
}

const titles = new Map();
const descriptions = new Map();
const routeIds = new Map(); // path -> Set of element ids, for anchor checks
const h1Text = new Map(); // path -> the <h1> as plain text, for the share-card check
const report = [];

for (const [path, file] of PAGES) {
  const where = path;
  const full = join(dist, file);
  if (!existsSync(full)) { fail(where, `missing dist/${file}`); continue; }
  const html = readFileSync(full, 'utf8');
  const headEnd = html.indexOf('</head>');
  const head = html.slice(0, headEnd);
  const body = html.slice(headEnd);
  const is404 = path === '/404';
  routeIds.set(path, new Set([...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  h1Text.set(path, decode((body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim());

  const title = decode(head.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const description = metaTag(head, 'name', 'description');
  const robots = metaTag(head, 'name', 'robots');
  const canonical = head.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null;
  const og = Object.fromEntries(['type', 'site_name', 'locale', 'title', 'description', 'url', 'image', 'image:width', 'image:height', 'image:alt']
    .map((k) => [k, metaTag(head, 'property', `og:${k}`)]));
  const tw = Object.fromEntries(['card', 'title', 'description', 'image', 'image:alt'].map((k) => [k, metaTag(head, 'name', `twitter:${k}`)]));
  const h1s = (body.match(/<h1[\s>]/g) ?? []).length;
  const lang = html.match(/<html[^>]*\slang="([^"]+)"/)?.[1];

  if (!title) fail(where, 'no <title>');
  else {
    if (titles.has(title)) fail(where, `title duplicates ${titles.get(title)}`);
    titles.set(title, path);
    if (!is404 && title.length > 65) warn(where, `title is ${title.length} characters; results may cut it around 60`);
  }
  if (!description) fail(where, 'no meta description');
  else {
    if (descriptions.has(description)) fail(where, `description duplicates ${descriptions.get(description)}`);
    descriptions.set(description, path);
    if (!is404 && (description.length < 70 || description.length > 160)) warn(where, `description is ${description.length} characters (aim for 70–160)`);
  }
  if (lang !== 'en') fail(where, `<html lang> is ${lang ?? 'missing'}`);
  if (h1s !== 1) fail(where, `${h1s} <h1> elements (want 1)`);

  if (is404) {
    if (!/noindex/.test(robots ?? '')) fail(where, 'the 404 page is not noindex');
    if (canonical) fail(where, 'the 404 page has a canonical');
  } else {
    const want = path === '/' ? `${SITE}/` : `${SITE}${path}`;
    if (robots !== 'index, follow') fail(where, `robots is "${robots}"`);
    if (canonical !== want) fail(where, `canonical is ${canonical}, want ${want}`);
    if (og.url !== want) fail(where, `og:url is ${og.url}, want ${want}`);
  }
  if (og.type !== 'website') fail(where, `og:type is ${og.type}`);
  for (const k of ['site_name', 'locale', 'title', 'description', 'image', 'image:alt']) if (!og[k]) fail(where, `no og:${k}`);
  if (og.title && og.title !== title) fail(where, 'og:title differs from <title>');
  if (og.description && og.description !== description) fail(where, 'og:description differs from the meta description');
  if (tw.card !== 'summary_large_image') fail(where, `twitter:card is ${tw.card}`);
  for (const k of ['title', 'description', 'image', 'image:alt']) if (!tw[k]) fail(where, `no twitter:${k}`);
  if (og.image) {
    const f = localFile(og.image);
    if (!f) fail(where, `og:image is not an absolute ${SITE} URL: ${og.image}`);
    else if (!existsSync(f)) fail(where, `og:image file missing: ${og.image}`);
    else {
      const size = imageSize(f);
      if (!size || size[0] !== 1200 || size[1] !== 630) fail(where, `og:image is ${size?.join('×') ?? 'unreadable'}, want 1200×630`);
      if (og['image:width'] !== '1200' || og['image:height'] !== '630') fail(where, 'og:image:width/height do not say 1200×630');
    }
    if (tw.image && tw.image !== og.image) fail(where, 'twitter:image differs from og:image');
    if (!is404 && og.image.endsWith('/og-before-after.jpg')) warn(where, 'shares the general photo, not its own card');
  }

  // JSON-LD: one block, valid JSON, only facts the site states.
  const blocks = [...head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (blocks.length !== 1) fail(where, `${blocks.length} JSON-LD blocks (want 1)`);
  for (const raw of blocks) {
    let doc;
    try { doc = JSON.parse(raw); } catch (e) { fail(where, `JSON-LD does not parse: ${e.message}`); continue; }
    if (doc['@context'] !== 'https://schema.org') fail(where, 'JSON-LD @context is not https://schema.org');
    const nodes = doc['@graph'] ?? [doc];
    const site = nodes.find((n) => n['@type'] === 'WebSite');
    if (!site || site.name !== 'All Surfaces Renewal and Repair' || site.url !== `${SITE}/`) fail(where, 'JSON-LD has no WebSite node with the site name and URL');
    const ld = nodes.find((n) => n['@type'] === 'HomeAndConstructionBusiness');
    if (!ld) { fail(where, 'JSON-LD has no HomeAndConstructionBusiness node'); continue; }
    if (site?.publisher?.['@id'] !== ld['@id']) fail(where, 'WebSite publisher does not point at the business');
    for (const k of ['name', 'url', 'telephone', 'address', 'image']) if (!ld[k]) fail(where, `JSON-LD has no ${k}`);
    for (const k of ['priceRange', 'aggregateRating', 'review', 'openingHours']) if (k in ld) fail(where, `JSON-LD carries ${k}, which the site does not state`);
    if (ld.telephone && !/^\+1-\d{3}-\d{3}-\d{4}$/.test(ld.telephone)) fail(where, `JSON-LD telephone ${ld.telephone} is not +1-XXX-XXX-XXXX`);
    const a = ld.address ?? {};
    if (a['@type'] !== 'PostalAddress' || !a.addressLocality || !a.addressRegion || !a.addressCountry) fail(where, 'JSON-LD address is incomplete');
    for (const k of ['image', 'logo']) {
      const f = localFile(ld[k]);
      if (ld[k] && (!f || !existsSync(f))) fail(where, `JSON-LD ${k} does not resolve to a file in dist: ${ld[k]}`);
    }
    for (const spec of ld.openingHoursSpecification ?? []) {
      const days = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
      if (!spec.dayOfWeek?.every((d) => days.has(d)) || !/^\d{2}:\d{2}$/.test(spec.opens) || !/^\d{2}:\d{2}$/.test(spec.closes)) fail(where, 'JSON-LD openingHoursSpecification is malformed');
    }
    for (const offer of ld.hasOfferCatalog?.itemListElement ?? []) {
      const url = offer.itemOffered?.url ?? '';
      const [, anchor] = url.split('#');
      if (!url.startsWith(`${SITE}/services#`) || !anchor) fail(where, `offer URL ${url} is not a /services anchor`);
      else report.push(['anchor', anchor]);
    }
  }

  // Internal links point at real pages, not at redirects or 404s.
  for (const [, href] of body.matchAll(/<a\s[^>]*href="(\/[^"]*)"/g)) {
    if (href.startsWith('//')) continue;
    const p = href.split(/[?#]/)[0] || '/';
    if (p === '/contact') fail(where, `links to ${href}, which is a redirect`);
    else if (!PAGES.some(([route]) => route === p) && !JOB_PAGES.includes(p) && !existsSync(join(dist, p))) fail(where, `links to ${href}, which is not a page`);
  }
}

// Anchors used by the JSON-LD service offers must exist on /services.
const serviceIds = routeIds.get('/services') ?? new Set();
for (const [, anchor] of report.filter(([k]) => k === 'anchor')) {
  if (!serviceIds.has(anchor)) fail('/services', `JSON-LD offer anchor #${anchor} is not on the page`);
}

// The share cards are drawn by scripts/og-images.mjs, outside the build: flag a card whose headline
// no longer matches its page, so it gets re-run.
const cardSource = readFileSync(join(root, 'scripts', 'og-images.mjs'), 'utf8');
for (const [, id, parts] of cardSource.matchAll(/\{ id: '([\w-]+)', h1: \[([^\]]*)\]/g)) {
  const text = [...parts.matchAll(/'([^']*)'/g)].map((m) => m[1]).join('');
  const path = id === 'home' ? '/' : `/${id}`;
  if (!h1Text.has(path)) fail(`card ${id}`, 'no page for this share card');
  else if (h1Text.get(path) !== text) fail(path, `its share card says "${text}" but the page's <h1> says "${h1Text.get(path)}": re-run scripts/og-images.mjs`);
}

// Sitemap and robots.txt.
const sitemap = existsSync(join(dist, 'sitemap.xml')) ? readFileSync(join(dist, 'sitemap.xml'), 'utf8') : '';
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
const wantLocs = [
  ...PAGES.filter(([p]) => p !== '/404').map(([p]) => (p === '/' ? `${SITE}/` : `${SITE}${p}`)),
  ...JOB_PAGES.map((p) => `${SITE}${p}`),
].sort();
if (JSON.stringify(locs) !== JSON.stringify(wantLocs)) fail('sitemap.xml', `lists ${locs.length} URLs; want exactly the ${wantLocs.length} canonical pages and job pages`);
if (!existsSync(join(dist, 'shell', 'job.html'))) fail('dist/shell/job.html', 'missing: api/job.ts fills it in for every job page');
else if (!/<!--job-head-->[\s\S]*<meta name="robots" content="noindex" \/>[\s\S]*<!--\/job-head-->/.test(readFileSync(join(dist, 'shell', 'job.html'), 'utf8'))) {
  fail('dist/shell/job.html', 'the head markers or its noindex are missing');
}
const robotsTxt = existsSync(join(dist, 'robots.txt')) ? readFileSync(join(dist, 'robots.txt'), 'utf8') : '';
if (!robotsTxt.includes(`Sitemap: ${SITE}/sitemap.xml`)) fail('robots.txt', 'no Sitemap line');
if (/Disallow:\s*\/\s*$/m.test(robotsTxt)) fail('robots.txt', 'disallows the whole site');

// Status codes and redirects, against the local server that mirrors vercel.json.
if (server) {
  const expect = [
    ['/no-such-page', 404, null],
    ['/services/', 308, '/services'],
    ['/services.html', 308, '/services'],
    ['/contact', 308, '/about#contact'],
    ['/sitemap.xml', 200, null],
    ['/robots.txt', 200, null],
    ...PAGES.filter(([p]) => p !== '/404').map(([p]) => [p, 200, null]),
  ];
  for (const [path, status, location] of expect) {
    const res = await fetch(server + path, { redirect: 'manual' });
    const loc = res.headers.get('location');
    if (res.status !== status) fail(`HTTP ${path}`, `status ${res.status}, want ${status}`);
    else if (location && loc !== location) fail(`HTTP ${path}`, `redirects to ${loc}, want ${location}`);
  }

  // Job pages (needs --api=stub): their own head tags in the HTML, and a 1200x630 share picture.
  for (const path of JOB_PAGES) {
    const where = `HTTP ${path}`;
    const res = await fetch(server + path, { redirect: 'manual' });
    if (res.status !== 200) {
      fail(where, `status ${res.status}, want 200 (is the server running with --api=stub?)`);
      continue;
    }
    const html = await res.text();
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    if (canonical !== `${SITE}${path}`) fail(where, `canonical is ${canonical}`);
    if (metaTag(html, 'name', 'robots') !== 'index, follow') fail(where, 'not indexable');
    const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
    if (!title) fail(where, 'no title');
    if ((html.match(/<title>/g) ?? []).length !== 1) fail(where, 'more than one <title>');
    if (!html.includes('id="job-data"')) fail(where, 'no job data for the page');
    for (const [attr, name] of [['property', 'og:title'], ['property', 'og:description'], ['property', 'og:url'], ['name', 'twitter:card']]) {
      if (!metaTag(html, attr, name)) fail(where, `no ${name}`);
    }
    const image = metaTag(html, 'property', 'og:image') ?? '';
    const m = image.match(/^https?:\/\/[^/]+(\/og\/jobs\/[0-9a-f]{8}-[0-9a-f]{8}\.jpg)$/);
    if (!m) {
      fail(where, `og:image is ${image}`);
      continue;
    }
    const img = await fetch(server + m[1]);
    const bytes = Buffer.from(await img.arrayBuffer());
    const size = img.ok ? imageSize(bytes) : null;
    if (!img.ok || img.headers.get('content-type') !== 'image/jpeg') fail(where, `share picture answered ${img.status} ${img.headers.get('content-type')}`);
    else if (size?.join('x') !== '1200x630') fail(where, `share picture is ${size?.join('x')}, want 1200x630`);
    else if (bytes.length > 300 * 1024) warn(where, `share picture is ${Math.round(bytes.length / 1024)} KB`);
  }
  const first = JOB_PAGES[0];
  if (first) {
    const id8 = first.slice(-8);
    for (const [path, status, location] of [
      [`/gallery/an-old-title-${id8}`, 301, first],
      [`/gallery/${id8}`, 301, first],
      ['/gallery/not-a-job', 404, null],
      ['/gallery/a-deleted-job-00000000', 404, null],
      ['/og/jobs/00000000-00000000.jpg', 404, null],
    ]) {
      const res = await fetch(server + path, { redirect: 'manual' });
      const loc = res.headers.get('location');
      if (res.status !== status) fail(`HTTP ${path}`, `status ${res.status}, want ${status}`);
      else if (location && loc !== location) fail(`HTTP ${path}`, `redirects to ${loc}, want ${location}`);
      else if (status === 404 && path.startsWith('/gallery/') && !(await res.text()).includes('data-page="not-found"')) fail(`HTTP ${path}`, 'not the site\'s 404 page');
    }
  }
}

for (const w of warns) console.log(`warn  ${w}`);
for (const f of fails) console.log(`FAIL  ${f}`);
console.log(`\n${PAGES.length} pages checked${server ? ` plus status codes and ${JOB_PAGES.length} job pages` : ''}: ${fails.length} failures, ${warns.length} warnings.`);
process.exitCode = fails.length ? 1 : 0;
