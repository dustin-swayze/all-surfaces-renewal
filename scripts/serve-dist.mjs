// Local stand-in for Vercel: serves dist/ the way vercel.json says production will.
//
//   npm run build && npm run preview                 -> http://localhost:4173
//   node scripts/serve-dist.mjs --api=stub           -> also runs the real /api handlers
//
// What it copies from vercel.json: every header rule (including the CSP),
// cleanUrls (/services -> services.html, /services.html -> 308 /services),
// trailingSlash: false (308 to the no-slash URL), the redirects, and the real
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
  res.statusCode = status;
  res.setHeader('Content-Type', TYPES[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', file.includes(`${join('dist', 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
  let body = readFileSync(file);
  if (COMPRESSIBLE.has(ext) && body.length > 1024) {
    res.setHeader('Vary', 'Accept-Encoding');
    const accept = String(req.headers['accept-encoding'] || '');
    const enc = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null;
    if (enc) {
      const key = `${enc}:${file}:${statSync(file).mtimeMs}`;
      let out = packed.get(key);
      if (!out) {
        out =
          enc === 'br'
            ? brotliCompressSync(body, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: body.length } })
            : gzipSync(body, { level: 9 });
        packed.set(key, out);
      }
      res.setHeader('Content-Encoding', enc);
      body = out;
    }
  }
  res.setHeader('Content-Length', body.length);
  res.end(body);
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
  if (existsExact(candidate) && statSync(candidate).isFile() && !candidate.endsWith('.html')) return candidate;
  if (vercel.cleanUrls && existsExact(`${candidate}.html`)) return `${candidate}.html`;
  return null;
}

// ---------------------------------------------------------------- /api (stub)
let handlers = null;
async function loadHandlers() {
  const { build } = await import('esbuild');
  const outdir = join(root, 'node_modules', '.cache', 'api-stub');
  await build({
    entryPoints: [join(root, 'api', 'submit-quote.ts'), join(root, 'api', 'submit-review.ts')],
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
  delete process.env.VERCEL_ENV;
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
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
  handlers = {
    '/api/submit-quote': (await import(pathToFileURL(join(outdir, 'submit-quote.js')).href)).default,
    '/api/submit-review': (await import(pathToFileURL(join(outdir, 'submit-review.js')).href)).default,
  };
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
