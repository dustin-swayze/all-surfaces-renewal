import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as client from '../src/lib/jobs.ts';
import { imgAttrs } from '../src/lib/images.ts';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import {
  allowedImage,
  clearPageCache,
  fillShell,
  idPrefixFromSlug,
  jobSlug,
  JOB_PHOTO_SIZES,
  photoSrcset,
  renderJobPage,
  shareVersion,
  slugWords,
  toJob,
  type JobRow,
} from '../api/_lib/job-page.ts';

const SB = 'https://abcdefghijklmnop.supabase.co';
const ENV = { VITE_SUPABASE_URL: SB, VITE_SUPABASE_ANON_KEY: 'anon-key' };
const SB_ENV = { url: SB, key: 'anon-key' };
const HEADERS = { host: 'localhost:3000' };
const SHELL = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <!--job-head-->
    <title>Our work</title>
    <meta name="robots" content="noindex" />
    <!--/job-head-->
  </head>
  <body>
    <div id="root"><article aria-busy="true"></article></div>
  </body>
</html>
`;
const NOT_FOUND_PAGE = '<!doctype html><html lang="en" data-page="not-found"><body>not here</body></html>';

const ROW: JobRow = {
  id: '69e9028d-1111-4222-8333-444455556666',
  title: 'Green tub and surround refinished to white',
  category: 'bathtub',
  description: 'Same tub, new finish.',
  before_image_url: '/images/gallery/bathtub-01-before.jpg',
  after_image_url: '/images/gallery/bathtub-01-after.jpg',
};

/** A fetch that answers the gallery read with `rows` and the site's own pages from memory. */
function fakeFetch(rows: JobRow[] | 'down', seen: string[] = []): typeof fetch {
  return (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    if (url.startsWith(`${SB}/rest/v1/gallery_items`)) {
      if (rows === 'down') return new Response('{}', { status: 503 });
      const u = new URL(url);
      const [gte, lte] = u.searchParams.getAll('id').map((v) => v.slice(4));
      return Response.json(rows.filter((r) => r.id >= gte && r.id <= lte));
    }
    if (url === 'http://localhost:3000/shell/job') return new Response(SHELL);
    if (url === 'http://localhost:3000/404') return new Response(NOT_FOUND_PAGE);
    return new Response('nope', { status: 404 });
  }) as typeof fetch;
}

test('the page function and the browser make the same slugs', () => {
  const titles = [
    'Green tub and surround refinished to white',
    'Clawfoot tub — custom-finished feet',
    'Tub - Stone finish!',
    'Crème brûlée colored vanity & sink',
    'A very long title that goes on and on about a countertop that was resurfaced',
    '   ',
    '!!!',
    'Stub: "Quoted" <b>bold</b>',
  ];
  for (const title of titles) {
    const job = { id: '0e785ee7-aaaa-4bbb-8ccc-dddddddddddd', title };
    assert.equal(jobSlug(job), client.jobSlug(job), title);
    assert.equal(idPrefixFromSlug(jobSlug(job)), '0e785ee7');
    assert.equal(client.idPrefixFromSlug(jobSlug(job)), '0e785ee7');
  }
  assert.equal(jobSlug(ROW), 'green-tub-and-surround-refinished-to-white-69e9028d');
  assert.equal(slugWords('Clawfoot tub — custom-finished feet'), 'clawfoot-tub-custom-finished-feet');
  assert.equal(slugWords('Crème brûlée colored vanity & sink'), 'creme-brulee-colored-vanity-and-sink');
  const long = slugWords('A very long title that goes on and on about a countertop that was resurfaced');
  assert.ok(long.length <= 48 && !long.endsWith('-'), long);
  assert.equal(jobSlug({ id: '0e785ee7-aaaa-4bbb-8ccc-dddddddddddd', title: '!!!' }), '0e785ee7');
  assert.equal(client.jobPath({ id: 'bathtub-01', title: 'Static fallback item' }), null);
  assert.equal(client.jobPath(ROW), '/gallery/green-tub-and-surround-refinished-to-white-69e9028d');
});

test('only well-formed slugs are looked up', () => {
  for (const bad of ['', 'deadbee', 'DEADBEEF', 'tub-DEADBEEF', '../deadbeef', 'tub--deadbeef', '-deadbeef', 'tub_deadbeef', `${'a-'.repeat(60)}deadbeef`]) {
    assert.equal(idPrefixFromSlug(bad), null, bad);
  }
  assert.equal(idPrefixFromSlug('deadbeef'), 'deadbeef');
  assert.equal(idPrefixFromSlug('a-tub-2-deadbeef'), 'deadbeef');
});

test('photos are only taken from the site or its gallery bucket', () => {
  assert.equal(allowedImage('/images/gallery/bathtub-01-after.jpg', SB_ENV), '/images/gallery/bathtub-01-after.jpg');
  const v2 = `${SB}/storage/v1/object/public/asr-gallery/v2/bathtub/0e785ee7-after-1600x1200.jpg`;
  assert.equal(allowedImage(v2, SB_ENV), v2);
  const old = `${SB}/storage/v1/object/public/asr-gallery/other/1779987891567-after-marble`;
  assert.equal(allowedImage(old, SB_ENV), old);
  for (const bad of [
    'https://example.com/photo.jpg',
    `${SB}.example.com/storage/v1/object/public/asr-gallery/x.jpg`,
    `${SB}/storage/v1/object/public/other-bucket/x.jpg`,
    `${SB}/storage/v1/object/public/asr-gallery/../uploads/x.jpg`,
    `${SB}/storage/v1/object/public/asr-gallery/x.jpg?download=1`,
    `${SB}/storage/v1/object/sign/asr-gallery/x.jpg`,
    'http://abcdefghijklmnop.supabase.co/storage/v1/object/public/asr-gallery/x.jpg',
    '/images/gallery/../../.env',
    '//example.com/images/gallery/x.jpg',
    'javascript:alert(1)',
    null,
    42,
  ]) {
    assert.equal(allowedImage(bad, SB_ENV), null, String(bad));
  }
  const job = toJob({ ...ROW, before_image_url: 'https://example.com/b.jpg' }, SB_ENV);
  assert.equal(job?.before, null, 'a before photo from elsewhere is dropped');
  assert.equal(toJob({ ...ROW, after_image_url: 'https://example.com/a.jpg' }, SB_ENV), null);
});

test('every value from the row is escaped', () => {
  const nasty: JobRow = {
    ...ROW,
    title: `Stub: "Quoted" <b>bold</b> & 'single' </title></script><script>alert(1)</script>`,
    description: 'Caption with <img src=x onerror=alert(1)> and "quotes" & $& $1',
  };
  const job = toJob(nasty, SB_ENV)!;
  const html = fillShell(SHELL, job, 'http://localhost:3000')!;
  const head = html.slice(0, html.indexOf('</head>'));
  assert.ok(!head.includes('<b>') && !head.includes('<script>') && !head.includes('<img'), head);
  assert.match(head, /<title>Stub: &quot;Quoted&quot; &lt;b&gt;bold&lt;\/b&gt; &amp; &#39;single&#39; &lt;\/title&gt;/);
  assert.ok(head.includes('$&amp; $1'), 'replacement patterns stay text');
  const data = html.slice(html.indexOf('id="job-data">') + 14, html.lastIndexOf('</script>'));
  assert.ok(!/[<>]/.test(data), data);
  assert.equal(JSON.parse(data).title, nasty.title, 'the data block reads back as the exact title');
  assert.equal((html.match(/<title>/g) ?? []).length, 1);
  assert.ok(html.indexOf('id="job-data"') > html.indexOf('</div>'), 'the data block is outside #root');
});

test('a known job gets its own head tags and data', async () => {
  clearPageCache();
  const page = await renderJobPage({ slug: jobSlug(ROW), env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
  assert.equal(page.status, 200);
  assert.match(page.headers['Cache-Control'], /s-maxage=300/);
  const v = shareVersion(toJob(ROW, SB_ENV)!);
  assert.ok(page.body.includes('<link rel="canonical" href="https://allsurfacefix.com/gallery/green-tub-and-surround-refinished-to-white-69e9028d" />'));
  assert.ok(page.body.includes(`<meta property="og:image" content="http://localhost:3000/og/jobs/69e9028d-${v}.jpg" />`));
  assert.ok(page.body.includes('<meta name="robots" content="index, follow" />'));
  assert.ok(!page.body.includes('noindex'));
  assert.ok(page.body.includes('id="job-data"'));
});

test('on the live site the share picture points at the canonical address', async () => {
  clearPageCache();
  const page = await renderJobPage({
    slug: jobSlug(ROW),
    env: ENV,
    headers: { host: 'www.allsurfacefix.com' },
    fetchImpl: (async (u: string) =>
      String(u).startsWith(SB) ? Response.json([ROW]) : new Response(SHELL)) as typeof fetch,
  });
  assert.match(page.body, /<meta property="og:image" content="https:\/\/allsurfacefix\.com\/og\/jobs\/69e9028d-[0-9a-f]{8}\.jpg" \/>/);
});

test('an old or partial address redirects to the current one', async () => {
  for (const slug of ['an-old-title-69e9028d', '69e9028d', 'Green-Tub-And-Surround-Refinished-To-White-69e9028d']) {
    const page = await renderJobPage({ slug, env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
    assert.equal(page.status, 301, slug);
    assert.equal(page.headers.Location, '/gallery/green-tub-and-surround-refinished-to-white-69e9028d');
  }
});

test('unknown, deleted and malformed jobs get the 404 page with a 404 status', async () => {
  clearPageCache();
  const seen: string[] = [];
  const gone = await renderJobPage({ slug: 'a-deleted-job-0badf00d', env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW], seen) });
  assert.equal(gone.status, 404);
  assert.equal(gone.body, NOT_FOUND_PAGE);
  const before = seen.length;
  const bad = await renderJobPage({ slug: '../../etc/passwd', env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW], seen) });
  assert.equal(bad.status, 404);
  assert.ok(!seen.slice(before).some((u) => u.includes('/rest/v1/')), 'a malformed slug never reaches the database');
  const elsewhere = await renderJobPage({
    slug: jobSlug(ROW),
    env: ENV,
    headers: HEADERS,
    fetchImpl: fakeFetch([{ ...ROW, after_image_url: 'https://example.com/a.jpg' }]),
  });
  assert.equal(elsewhere.status, 404);
});

test('a database outage is a 503 that is not cached, not a 404', async () => {
  const page = await renderJobPage({ slug: jobSlug(ROW), env: ENV, headers: HEADERS, fetchImpl: fakeFetch('down') });
  assert.equal(page.status, 503);
  assert.equal(page.headers['Cache-Control'], 'no-store');
});

test('without the shell the page still carries the link preview tags', async () => {
  clearPageCache();
  const page = await renderJobPage({
    slug: jobSlug(ROW),
    env: ENV,
    headers: { host: 'evil.example' },
    fetchImpl: fakeFetch([ROW]),
  });
  assert.equal(page.status, 200);
  assert.ok(page.body.includes('<meta property="og:title" content="Green tub and surround refinished to white" />'));
  assert.match(page.body, /og:image" content="https:\/\/allsurfacefix\.com\/og\/jobs\//, 'an unknown host never becomes the picture address');
});

test('the plain fallback job page is not cached', async () => {
  // No shell at all, and a shell without the head markers.
  for (const shell of [new Response('nope', { status: 404 }), new Response('<html><body>no markers</body></html>')]) {
    clearPageCache();
    const rows = fakeFetch([ROW]);
    const page = await renderJobPage({
      slug: jobSlug(ROW),
      env: ENV,
      headers: HEADERS,
      fetchImpl: (async (input, init) => (String(input).endsWith('/shell/job') ? shell : rows(input, init))) as typeof fetch,
    });
    assert.equal(page.status, 200);
    assert.equal(page.headers['Cache-Control'], 'no-store');
    assert.ok(page.body.includes('See this job in our gallery'));
  }
  clearPageCache();
});

test('the page preloads its photos with the same srcset and sizes the page uses', async () => {
  // Same rules as src/lib/images.ts, for every original photo, the v2 uploads and older uploads.
  const urls = [
    ...readdirSync(new URL('../public/images/gallery/', import.meta.url))
      .filter((f) => f.endsWith('.jpg'))
      .map((f) => `/images/gallery/${f}`),
    `${SB}/storage/v1/object/public/asr-gallery/v2/sink/1a2b3c4d-1-after-1600x1200.jpg`,
    `${SB}/storage/v1/object/public/asr-gallery/v2/sink/1a2b3c4d-2-before-1199x1600.jpg`,
    `${SB}/storage/v1/object/public/asr-gallery/v2/bathtub/1a2b3c4d-1-after-640x480.jpg`,
    `${SB}/storage/v1/object/public/asr-gallery/bathtub/1777918175797-after-old-name.jpg`,
    '/images/gallery/not-a-known-photo.jpg',
  ];
  assert.ok(urls.length > 20);
  for (const url of urls) assert.equal(photoSrcset(url), imgAttrs(url, '').srcSet ?? null, url);
  const jobTsx = readFileSync(new URL('../src/pages/Job.tsx', import.meta.url), 'utf8');
  assert.equal(JOB_PHOTO_SIZES, /const SIZES = '([^']+)'/.exec(jobTsx)?.[1]);

  clearPageCache();
  const res = await renderJobPage({ slug: jobSlug(ROW), env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
  const preloads = res.body.match(/<link rel="preload" as="image"[^>]*>/g) ?? [];
  assert.equal(preloads.length, 2);
  assert.match(preloads[0], /imagesrcset="\/images\/gallery\/opt\/bathtub-01-after-480\.webp 480w, [^"]+" imagesizes="[^"]+" fetchpriority="high"/);
  assert.doesNotMatch(preloads[1], /fetchpriority/);
});

test('a job page suggests up to three more of the same kind, and none when there are none', () => {
  const j = (id: string, category: string) => ({ id, category });
  const list = [j('a', 'tub'), j('b', 'sink'), j('c', 'tub'), j('d', 'tub'), j('e', 'tub'), j('f', 'tub'), j('g', 'other')];
  assert.deepEqual(client.moreLike(list[0], list).map((x) => x.id), ['c', 'd', 'e'], 'the next three of its kind');
  assert.deepEqual(client.moreLike(list[5], list).map((x) => x.id), ['a', 'c', 'd'], 'then from the top');
  assert.deepEqual(client.moreLike(list[1], list), [], 'the only sink: no section');
  assert.deepEqual(client.moreLike(j('new', 'tub'), list).map((x) => x.id), ['a', 'c', 'd'], 'a job too new for the list');
});

test('the share picture address changes when the photos do', () => {
  const a = toJob(ROW, SB_ENV)!;
  const b = toJob({ ...ROW, after_image_url: '/images/gallery/sink-01-after.jpg' }, SB_ENV)!;
  assert.match(shareVersion(a), /^[0-9a-f]{8}$/);
  assert.notEqual(shareVersion(a), shareVersion(b));
});

// ------------------------------------------------- a job taken down leaves the caches quickly
// The approval page's Undo deletes the gallery row and its photo files. Nothing may keep showing
// the job for long after that: not the page, not its share picture.

test('a job page is cached for 5 minutes at the edge and never served stale', async () => {
  clearPageCache();
  const page = await renderJobPage({ slug: jobSlug(ROW), env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
  assert.equal(page.status, 200);
  assert.equal(page.headers['Cache-Control'], 'public, max-age=0, s-maxage=300');
});

// api/job-image.ts imports './_lib/job-page.js', the name the deployed function uses; here the .ts file answers.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\/_lib\/[\w-]+\.js$/.test(specifier) && context.parentURL?.includes('/api/')) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});

test('a share picture is cached for a day at most, an hour in the browser, and not as immutable', async () => {
  const { default: jobImage } = await import('../api/job-image.ts');
  const saved = { fetch: globalThis.fetch, url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY };
  const rows = fakeFetch([ROW]);
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('http://localhost:3000/images/gallery/')) {
      return new Response(readFileSync(`public${new URL(url).pathname}`), { headers: { 'content-type': 'image/jpeg' } });
    }
    return rows(input, init);
  }) as typeof fetch;
  process.env.VITE_SUPABASE_URL = SB;
  process.env.VITE_SUPABASE_ANON_KEY = 'anon-key';
  try {
    const res = {
      statusCode: 0,
      headers: {} as Record<string, string>,
      setHeader(k: string, v: string) {
        this.headers[k.toLowerCase()] = String(v);
      },
      end() {},
    };
    const file = `69e9028d-${shareVersion(toJob(ROW, SB_ENV)!)}.jpg`;
    await jobImage({ method: 'HEAD', query: { file }, headers: HEADERS } as never, res as never);
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'image/jpeg');
    assert.equal(res.headers['cache-control'], 'public, max-age=3600, s-maxage=86400');
  } finally {
    globalThis.fetch = saved.fetch;
    if (saved.url === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = saved.url;
    if (saved.key === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = saved.key;
  }
});

// ------------------------------------------------- the photo inbox reads these pages: keep this working
// After an approval, the photo inbox (portfolio repo, feature/photo-inbox, src/lib/photos/job-pages.ts)
// asks https://allsurfacefix.com/gallery/<first 8 of the id>, follows the redirect, and takes the
// address from /<link rel="canonical" href="([^"]+)"/ : the slug must end in those 8 characters.
// So: keep the redirect, and keep the canonical tag on one line in exactly this form.

test('the photo inbox finds a job page from the first 8 characters of its id', async () => {
  clearPageCache();
  const id8 = ROW.id.slice(0, 8);
  const hop = await renderJobPage({ slug: id8, env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
  assert.equal(hop.status, 301);
  assert.match(hop.headers.Location, /^\/gallery\/[a-z0-9-]+$/);
  const slug = hop.headers.Location.slice('/gallery/'.length);
  const page = await renderJobPage({ slug, env: ENV, headers: HEADERS, fetchImpl: fakeFetch([ROW]) });
  assert.equal(page.status, 200);
  // The inbox's own reading of the page, step for step.
  const address = /<link rel="canonical" href="([^"]+)"/.exec(page.body)?.[1] ?? '';
  const [, found] = address.split('https://allsurfacefix.com/gallery/');
  assert.ok(found && /^[a-z0-9-]+$/.test(found) && found.endsWith(id8), `canonical address: ${address}`);
  assert.equal(found, slug);
  // On one line of its own, in this form.
  assert.ok(page.body.split('\n').some((line) => line.trim() === `<link rel="canonical" href="${address}" />`));
});
