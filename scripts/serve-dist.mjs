// Local stand-in for Vercel: serves dist/ the way vercel.json says production will.
//
//   npm run build && npm run preview                 -> http://localhost:4173
//   node scripts/serve-dist.mjs --api=stub           -> also runs the real /api handlers
//
// What it copies from vercel.json: every header rule (including the CSP),
// cleanUrls (/services -> services.html, /services.html -> 308 /services),
// trailingSlash: false (308 to the no-slash URL), the redirects, the rewrites
// (after the files, as on Vercel: /gallery/<slug> -> /api/job), and the real
// 404 for unknown paths (dist/404.html with status 404).
//
// One local-only difference: `upgrade-insecure-requests` is dropped from the
// CSP, because there is no https on localhost. Everything else is sent as is.
//
// /api: by default it answers 501, so nothing can be submitted. With
// --api=stub it bundles the real handlers in api/ and runs them with a fake
// fetch() and fake env values: validation, honeypot and timing checks all run,
// but no request ever leaves this machine. The would-be outbound calls are
// printed (without the key). Never point a browser at the live forms to test.
//
// The job pages (api/job.ts, api/job-image.ts) read gallery_items with the
// public key; here that read is answered from the build's snapshot plus a few
// test rows (STUB_JOB_ROWS below): a job added after the build, one with no
// before photo, one with quotes and angle brackets in its title, and one whose
// photo is on another site. STUB_DELETED=<id8,...> leaves jobs out, as if
// deleted since the build; STUB_SUPABASE=down makes the read fail. Bucket
// photos are answered with a local photo; nothing is fetched from outside.
//
// For measuring and for many jobs:
// - A build made with VITE_SUPABASE_URL=http://localhost:<port> (made-up values,
//   never a real .env) reads its reviews and gallery from /rest/v1 here, from the
//   same rows, so the browser never reaches the real database either.
// - STUB_ROWS=snapshot leaves the four test rows out (page-speed runs).
// - STUB_JOBS=<n> adds test jobs ahead of the snapshot's, as the photo inbox adds
//   them, until there are n (scripts/qa-many-jobs.mjs). Their photos keep the real
//   bucket's address and are cut from local photos to the size in their names, at
//   /__stub-bucket/<bucket path> for a browser test that routes them here.
// - An older build being compared (main, in a scratch copy) can be served with
//   this same script: regex rewrites like its "/((?!api(?:/|$)).*)" work, and only
//   the /api handlers it has are loaded. /api answers are compressed like Vercel's.
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, relative, resolve, dirname, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const port = Number(process.env.PORT || 4173);
const apiMode = process.argv.includes('--api=stub') ? 'stub' : 'off';
const vercel = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.ico': 'image/x-icon',
};

// vercel.json sources here only use "(.*)" groups; turn them into anchored regexes.
const toRegex = (source) =>
  new RegExp(`^${source.split('(.*)').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*)')}$`);

const headerRules = (vercel.headers || []).map((r) => ({ re: toRegex(r.source), headers: r.headers }));
const redirects = (vercel.redirects || []).map((r) => ({ re: toRegex(r.source), ...r }));

// Rewrites use ":name" segments, e.g. /gallery/:slug -> /api/job?slug=:slug, or one regex
// source, as older vercel.json files do for a single-page app: /((?!api(?:/|$)).*) -> /index.html.
const rewrites = (vercel.rewrites || []).map((r) => {
  if (r.source.includes('(')) return { re: new RegExp(`^${r.source}$`), names: [], destination: r.destination };
  const names = [];
  const re = new RegExp(
    `^${r.source
      .split('/')
      .map((part) => {
        if (!part.startsWith(':')) return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        names.push(part.slice(1));
        return '([^/]+)';
      })
      .join('/')}$`,
  );
  return { re, names, destination: r.destination };
});

function rewrite(path) {
  for (const r of rewrites) {
    const m = r.re.exec(path);
    if (!m) continue;
    let dest = r.destination;
    r.names.forEach((name, i) => {
      dest = dest.split(`:${name}`).join(encodeURIComponent(decodeURIComponent(m[i + 1])));
    });
    return new URL(dest, 'http://localhost');
  }
  return null;
}

function applyHeaders(res, path) {
  for (const rule of headerRules) {
    if (!rule.re.test(path)) continue;
    for (const { key, value } of rule.headers) {
      const v = key.toLowerCase() === 'content-security-policy' ? value.replace(/;\s*upgrade-insecure-requests/, '') : value;
      res.setHeader(key, v);
    }
  }
}

// Text responses are compressed like Vercel's CDN does (brotli, else gzip), so
// transfer sizes measured locally compare like for like with production.
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.xml']);
const packed = new Map();

function sendFile(req, res, file, status = 200) {
  const ext = extname(file).toLowerCase();
  res.setHeader('Cache-Control', file.includes(`${join('dist', 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  sendBody(req, res, status, TYPES[ext] || 'application/octet-stream', readFileSync(file), COMPRESSIBLE.has(ext), `${file}:${statSync(file).mtimeMs}`);
}

/** Send a body, compressed when it is text over 1 KB and the browser accepts it. `cacheKey` keeps the packed copy. */
function sendBody(req, res, status, type, body, compressible, cacheKey) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  const out = pack(req, res, body, compressible, cacheKey);
  res.setHeader('Content-Length', out.length);
  res.end(out);
}

function pack(req, res, body, compressible, cacheKey) {
  if (!compressible || body.length <= 1024) return body;
  res.setHeader('Vary', 'Accept-Encoding');
  const accept = String(req.headers['accept-encoding'] || '');
  const enc = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
  if (!enc) return body;
  const key = cacheKey && `${enc}:${cacheKey}`;
  let out = key && packed.get(key);
  if (!out) {
    out =
      enc === 'br'
        ? brotliCompressSync(body, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: body.length } })
        : gzipSync(body, { level: 9 });
    if (key) packed.set(key, out);
  }
  res.setHeader('Content-Encoding', enc);
  return out;
}

// Vercel serves files case-sensitively (/Services is a 404), but Windows and
// macOS disks are not, so check every path segment's exact spelling.
function existsExact(file) {
  if (!existsSync(file)) return false;
  let dir = dist;
  for (const part of relative(dist, file).split(sep)) {
    if (!readdirSync(dir).includes(part)) return false;
    dir = join(dir, part);
  }
  return true;
}

function fileFor(path) {
  const safe = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, '');
  const candidate = join(dist, safe);
  if (!candidate.startsWith(dist)) return null;
  if (path === '/') return join(dist, 'index.html');
  if (existsExact(candidate) && statSync(candidate).isFile() && !(vercel.cleanUrls && candidate.endsWith('.html'))) return candidate;
  if (vercel.cleanUrls && existsExact(`${candidate}.html`)) return `${candidate}.html`;
  return null;
}

// ---------------------------------------------------------------- /api (stub)
let handlers = null;
async function loadHandlers() {
  const { build } = await import('esbuild');
  const outdir = join(root, 'node_modules', '.cache', `api-stub-${port}`); // one per server, so two can start at once
  // Only the handlers this checkout has (an older build being compared may have fewer).
  const names = ['submit-quote', 'submit-review', 'job', 'job-image'].filter((name) => existsSync(join(root, 'api', `${name}.ts`)));
  await build({
    entryPoints: names.map((name) => join(root, 'api', `${name}.ts`)),
    outdir,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    packages: 'external',
    logLevel: 'error',
  });
  // Fake values only. The real ones live in Vercel; this script never reads .env.
  process.env.INGEST_API_KEY = 'local-stub-key';
  process.env.FORMSPREE_ENDPOINT = 'https://formspree.invalid/local-stub';
  // The real project's address (public: it is in the CSP), so the snapshot's bucket photos pass the
  // job pages' photo check; a fake key. Reads of it are answered below, never sent.
  const supabaseHost = JSON.stringify(vercel.headers).match(/https:\/\/[a-z0-9-]+\.supabase\.co/)?.[0];
  process.env.SUPABASE_URL = supabaseHost ?? 'https://local-stub.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'local-stub-anon-key';
  delete process.env.VITE_SUPABASE_URL;
  delete process.env.VITE_SUPABASE_ANON_KEY;
  delete process.env.VERCEL_ENV;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return realFetch(url, init); // the page shell, 404, site photos
    if (u.origin === process.env.SUPABASE_URL) return stubSupabase(u, init);
    let what = '';
    if (typeof init.body === 'string') {
      const body = JSON.parse(init.body);
      what = Object.keys(body).join(', ');
      if (Array.isArray(body.photos)) {
        const kb = Math.round(body.photos.reduce((n, p) => n + String(p.data).length * 0.75, 0) / 1024);
        what += ` (${body.photos.length} photos, ${kb} KB)`;
      }
    } else if (init.body instanceof FormData) {
      const files = [...init.body.values()].filter((v) => typeof v !== 'string');
      const kb = Math.round(files.reduce((n, f) => n + f.size, 0) / 1024);
      what = `multipart: ${[...init.body.keys()].join(', ')} (${files.length} files, ${kb} KB)`;
    }
    console.log(`[api stub] would ${init.method || 'GET'} ${u.origin}${u.pathname} with`, what);
    if (u.pathname === '/api/leads/photos') {
      const bearerOk = new Headers(init.headers).get('authorization') === 'Bearer local-stub-key';
      const keyInQuery = u.searchParams.has('key') || u.search.includes('local-stub-key');
      console.log(`[api stub] photos: Bearer header ${bearerOk ? 'ok' : 'MISSING OR WRONG'}, key in query string: ${keyInQuery ? 'yes' : 'no'}`);
      if (keyInQuery) console.warn('[api stub] WARNING: THE KEY IS IN THE PHOTOS URL. It must only be sent in the Authorization header.');
      const mode = process.env.STUB_PHOTOS || 'ok';
      const reply = (status, data) =>
        new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      if (mode === 'fail') return reply(500, { error: 'stub failure', code: 'stub' });
      if (mode === 'slow') {
        await new Promise((done, reject) => {
          const abort = () => {
            clearTimeout(timer);
            console.log('[api stub] photos: request aborted by the handler');
            reject(new DOMException('This operation was aborted', 'AbortError'));
          };
          const timer = setTimeout(done, 12000); // longer than the handler's 10 s wait
          if (init.signal?.aborted) abort();
          else init.signal?.addEventListener('abort', abort, { once: true });
        });
      }
      const saved = JSON.parse(init.body).photos.length;
      return reply(200, { success: true, saved, url: 'https://www.dswayze.dev/lead-photos/stub-token' });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  handlers = {};
  for (const name of names) handlers[`/api/${name}`] = (await import(pathToFileURL(join(outdir, `${name}.js`)).href)).default;
}

// ---------------------------------------------------------------- gallery_items (stub)
const STUB_JOB_ROWS = [
  {
    id: 'feed0001-0000-4000-8000-000000000001',
    title: 'Stub: job approved a minute ago',
    category: 'sink',
    description: 'A row that exists only in the local stub, added after the build.',
    before_image_url: '/images/gallery/sink-02-before.jpg',
    after_image_url: '/images/gallery/sink-02-after.jpg',
  },
  {
    id: 'feed0002-0000-4000-8000-000000000002',
    title: 'Stub: finished photo only',
    category: 'bathtub',
    description: null,
    before_image_url: null,
    after_image_url: '/images/gallery/showcase-03-clawfoot-red.jpg',
  },
  {
    id: 'feed0003-0000-4000-8000-000000000003',
    title: 'Stub: "Quoted" <b>bold</b> & \'single\' </title></script><script>alert(1)</script>',
    category: 'countertop',
    description: 'Caption with <img src=x onerror=alert(1)> and "quotes" & ampersands $& $1',
    before_image_url: '/images/gallery/countertop-02-before.jpg',
    after_image_url: '/images/gallery/countertop-02-after.jpg',
  },
  {
    id: 'feed0004-0000-4000-8000-000000000004',
    title: 'Stub: photo on another site',
    category: 'other',
    description: null,
    before_image_url: null,
    after_image_url: 'https://example.com/photo.jpg',
  },
];

function snapshotData() {
  const snapFile = join(root, 'src', 'data', 'generated', 'snapshot.json');
  return existsSync(snapFile) ? JSON.parse(readFileSync(snapFile, 'utf8')) : {};
}

/**
 * The gallery rows: the snapshot, plus the test rows unless STUB_ROWS=snapshot (used when
 * measuring). STUB_JOBS=<n> first adds jobs as the photo inbox would, ahead of the rest, until
 * there are n (see emailedRows).
 */
function stubRows() {
  const snapshot = snapshotData().gallery ?? [];
  const emailed = emailedRows(Number(process.env.STUB_JOBS || 0) - snapshot.length);
  const extra = process.env.STUB_ROWS === 'snapshot' ? [] : STUB_JOB_ROWS;
  const deleted = (process.env.STUB_DELETED || '').split(',').filter(Boolean);
  return [...emailed, ...snapshot, ...extra].filter((r) => !deleted.some((d) => String(r.id).startsWith(d)));
}

// Test jobs as photos by email will add them: newest first, every type, photos of every
// shape a phone sends (portrait, landscape, square, very tall, very wide, one pixel off),
// every third job with no before photo, one pair whose two photos differ in shape, titles
// from short to long, some captions. Named like the inbox's v2 uploads, in the real bucket's
// address (so the job pages accept them); their photos are answered by stubPhoto below.
const SHAPES = [[1200, 1600], [1600, 1200], [1600, 1600], [900, 1600], [1600, 900], [1199, 1600]];
const TYPES_OF_WORK = ['bathtub', 'bathroom', 'countertop', 'sink', 'repair', 'other'];
const TEST_TITLES = [
  'tub refinished white',
  'tile surround and tub, one finish',
  'kitchen counters resurfaced',
  'double sink, chips repaired',
  'chip repaired near the drain',
  'fiberglass shower pan',
  'whole bathroom: tub, tile surround, vanity top and the sink, all refinished to match in one visit',
];
function emailedRows(count) {
  const bucket = `${process.env.SUPABASE_URL}/storage/v1/object/public/asr-gallery/v2`;
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const n = count - i; // the newest (highest number) first
    const category = TYPES_OF_WORK[n % TYPES_OF_WORK.length];
    const [w, h] = SHAPES[n % SHAPES.length];
    const [bw, bh] = n % 7 === 0 ? [h, w] : [w, h];
    const batch = (0xe0000000 + n).toString(16);
    return {
      id: `${batch}-0000-4000-8000-${String(n).padStart(12, '0')}`,
      title: `Test ${n}: ${TEST_TITLES[n % TEST_TITLES.length]}`,
      category,
      description: n % 2 ? null : n % 5 === 0 ? `Test caption ${n}. ${'A longer caption, as an owner might write one. '.repeat(4).trim()}` : `Test caption ${n}.`,
      before_image_url: n % 3 === 0 ? null : `${bucket}/${category}/${batch}-2-before-${bw}x${bh}.jpg`,
      after_image_url: `${bucket}/${category}/${batch}-1-after-${w}x${h}.jpg`,
    };
  });
}

/** A test job's photo (or one of its .webp copies), cut from a local photo to the size in its name. */
const stubPhotos = new Map();
async function stubPhoto(pathname) {
  const m = /\/asr-gallery\/v2\/[a-z]+\/([0-9a-f]{8})-(\d)-(after|before)-(\d+)x(\d+)(?:-(\d+)\.webp|\.jpg)$/.exec(pathname);
  if (!m) return null;
  if (!stubPhotos.has(pathname)) {
    const { default: sharp } = await import('sharp');
    const [, batch, , role, w, h, copy] = m;
    const sources = readdirSync(join(dist, 'images', 'gallery')).filter((f) => f.endsWith(`-${role === 'before' ? 'before' : 'after'}.jpg`)).sort();
    const source = join(dist, 'images', 'gallery', sources[parseInt(batch, 16) % sources.length]);
    const label = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect x="24" y="${h - 96}" width="420" height="72" fill="#000" opacity=".7"/>` +
        `<text x="44" y="${h - 48}" font-family="Arial" font-size="34" fill="#fff">Test photo ${w}x${h}</text></svg>`,
    );
    let img = sharp(source).resize(Number(w), Number(h), { fit: 'cover' }).composite([{ input: label }]);
    if (copy) img = sharp(await img.jpeg().toBuffer()).resize(Number(copy)).webp({ quality: 75 });
    else img = img.jpeg({ quality: 80, mozjpeg: true });
    stubPhotos.set(pathname, { body: await img.toBuffer(), type: copy ? 'image/webp' : 'image/jpeg' });
  }
  return stubPhotos.get(pathname);
}

async function stubSupabase(u, init) {
  const reply = (status, data, type = 'application/json') =>
    new Response(type === 'application/json' ? JSON.stringify(data) : data, { status, headers: { 'Content-Type': type } });
  if (u.pathname.startsWith('/storage/v1/object/public/asr-gallery/')) {
    const test = await stubPhoto(u.pathname);
    if (test) return new Response(test.body, { status: 200, headers: { 'Content-Type': test.type } });
    // A bucket photo: answer with one of the local photos, picked by its name.
    const photos = readdirSync(join(dist, 'images', 'gallery')).filter((f) => f.endsWith('.jpg')).sort();
    const pick = photos[[...u.pathname].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % photos.length];
    console.log(`[api stub] bucket photo ${u.pathname.split('/').pop()} -> local ${pick}`);
    return new Response(readFileSync(join(dist, 'images', 'gallery', pick)), { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
  }
  const headers = new Headers(init.headers);
  const keyOk = headers.get('apikey') === 'local-stub-anon-key' && headers.get('authorization') === 'Bearer local-stub-anon-key';
  console.log(`[api stub] read ${u.pathname}${u.search.replace(/select=[^&]*&?/, '')} (public key ${keyOk ? 'ok' : 'MISSING'})`);
  if (process.env.STUB_SUPABASE === 'down') return reply(503, { message: 'stub outage' });
  const table = { '/rest/v1/gallery_items': stubRows, '/rest/v1/reviews': () => snapshotData().reviews ?? [] }[u.pathname];
  if (!table) return reply(404, { message: 'not stubbed' });
  let rows = table();
  for (const [key, value] of u.searchParams) {
    const [op, ...rest] = value.split('.');
    const arg = rest.join('.');
    if (key === 'select' || key === 'limit' || key === 'order') continue;
    if (key === 'site') rows = op === 'eq' && arg === 'allsurfacefix.com' ? rows : [];
    else if (key === 'approved') rows = op === 'eq' && arg === 'true' ? rows : []; // the snapshot holds approved reviews only
    else if (key === 'id' && op === 'gte') rows = rows.filter((r) => String(r.id).toLowerCase() >= arg);
    else if (key === 'id' && op === 'lte') rows = rows.filter((r) => String(r.id).toLowerCase() <= arg);
    else if (key === 'id' && op === 'eq') rows = rows.filter((r) => String(r.id) === arg);
    else return reply(400, { message: `filter ${key} not stubbed` });
  }
  const limit = Number(u.searchParams.get('limit') || 1000);
  return reply(200, rows.slice(0, limit));
}

async function runApi(req, res, path) {
  if (apiMode !== 'stub') {
    res.statusCode = 501;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'The /api handlers do not run in this local preview. Start it with --api=stub.' }));
    return;
  }
  const handler = handlers?.[path];
  if (!handler) {
    res.statusCode = 404;
    res.end();
    return;
  }
  // req.query, as @vercel/node gives it (a rewrite's own query included).
  const query = {};
  for (const [key, value] of (req.rewrittenUrl ?? new URL(req.url, 'http://localhost')).searchParams) {
    query[key] = key in query ? [].concat(query[key], value) : value;
  }
  req.query = query;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  Object.defineProperty(req, 'body', {
    get() {
      if (!raw) return undefined;
      return JSON.parse(raw); // throws on bad JSON, like @vercel/node
    },
  });
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(obj));
    return res;
  };
  // Vercel's CDN compresses function answers too (the job pages' HTML).
  const end = res.end.bind(res);
  res.end = (chunk, ...rest) => {
    if (chunk == null || typeof chunk === 'function' || res.headersSent) return end(chunk, ...rest);
    const text = /^(text\/|application\/(json|xml))/.test(String(res.getHeader('Content-Type') || ''));
    const out = pack(req, res, Buffer.from(chunk), text);
    res.setHeader('Content-Length', out.length);
    return end(out);
  };
  await handler(req, res);
  console.log(`[api stub] ${req.method} ${path} -> ${res.statusCode}`);
}

// ---------------------------------------------------------------- server
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    const path = url.pathname;
    applyHeaders(res, path);

    if (path.startsWith('/api/')) return await runApi(req, res, path);
    // A build made with VITE_SUPABASE_URL=http://localhost:<port> reads its data here, from the
    // same rows the job pages get, so nothing leaves this machine (used to measure page speed).
    if (apiMode === 'stub' && path.startsWith('/rest/v1/') && req.method === 'GET') {
      const answer = await stubSupabase(url, { headers: req.headers });
      res.setHeader('Cache-Control', 'no-store');
      return sendBody(req, res, answer.status, answer.headers.get('content-type') || 'application/json', Buffer.from(await answer.arrayBuffer()), true);
    }
    // The test jobs' photos, for a browser test that routes the bucket's address here.
    if (apiMode === 'stub' && path.startsWith('/__stub-bucket/')) {
      const photo = await stubPhoto(path.slice('/__stub-bucket'.length));
      if (!photo) return sendBody(req, res, 404, 'text/plain', Buffer.from('not a test photo'), false);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return sendBody(req, res, 200, photo.type, photo.body, false);
    }

    for (const r of redirects) {
      if (r.re.test(path)) {
        res.statusCode = r.permanent ? 308 : 307;
        res.setHeader('Location', r.destination);
        return res.end();
      }
    }
    if (vercel.trailingSlash === false && path.length > 1 && path.endsWith('/')) {
      res.statusCode = 308;
      res.setHeader('Location', path.replace(/\/+$/, '') + url.search);
      return res.end();
    }
    if (vercel.cleanUrls && path.endsWith('.html')) {
      res.statusCode = 308;
      res.setHeader('Location', (path === '/index.html' ? '/' : path.slice(0, -5)) + url.search);
      return res.end();
    }

    const file = fileFor(path);
    if (file) return sendFile(req, res, file);
    const target = rewrite(path);
    if (target) {
      for (const [key, value] of url.searchParams) if (!target.searchParams.has(key)) target.searchParams.append(key, value);
      if (target.pathname.startsWith('/api/')) {
        req.rewrittenUrl = target;
        return await runApi(req, res, target.pathname);
      }
      const rewritten = fileFor(target.pathname);
      if (rewritten) return sendFile(req, res, rewritten);
    }
    return sendFile(req, res, join(dist, '404.html'), 404);
  } catch (err) {
    console.error(err);
    res.statusCode = 500;
    res.end('Server error');
  }
});

if (apiMode === 'stub') await loadHandlers();
server.listen(port, () => {
  console.log(`dist/ on http://localhost:${port}  (vercel.json headers on; /api: ${apiMode === 'stub' ? 'real handlers, stubbed fetch' : 'off'})`);
});
