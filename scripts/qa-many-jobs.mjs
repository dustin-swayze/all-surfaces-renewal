// The gallery as photos by email will fill it. Start the stub with test jobs added ahead of
// the real ones, as the photo inbox adds them, and (for the sitemap and the prerendered
// gallery) build once with the snapshot taken from that stub:
//
//   PORT=3000 STUB_JOBS=60 STUB_ROWS=snapshot node scripts/serve-dist.mjs --api=stub
//   VITE_SUPABASE_URL=http://localhost:3000 VITE_SUPABASE_ANON_KEY=local-stub-anon-key npm run build
//   PLAYWRIGHT=file:///…/playwright/index.mjs node scripts/qa-many-jobs.mjs --jobs=60 [--shots=<dir>]
//
// That build's snapshot holds the test jobs: build again normally afterwards.
// Checks: order (newest first), filter counts, next and previous in the big view (all of
// them, wrapping), every photo shape (cards, big view, job page, share picture), the home
// row (the newest job leads, every card links to its page) and the sitemap. The test jobs'
// photos are on the real bucket's address, so the browser's requests for them are answered
// by the stub's /__stub-bucket/ route; nothing is fetched from outside.
import { readFileSync } from 'node:fs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const BASE = arg('base', 'http://localhost:3000');
const JOBS = Number(arg('jobs', '60'));
const SHOTS = arg('shots', '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error('qa-many-jobs needs the local stub server (STUB_JOBS): give --base=http://localhost:<port>.');
  process.exit(2);
}
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const SB = JSON.stringify(vercel.headers).match(/https:\/\/[a-z0-9-]+\.supabase\.co/)[0];
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });

let pass = 0;
let fail = 0;
const check = (ok, what, extra = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${extra ? ` (${extra})` : ''}`);
};

async function context(opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.route(`${SB}/storage/v1/object/public/asr-gallery/v2/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const res = await fetch(`${BASE}/__stub-bucket${path}`);
    await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'image/jpeg' }, body: Buffer.from(await res.arrayBuffer()) });
  });
  return ctx;
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 } };

const rows = await (
  await fetch(`${BASE}/rest/v1/gallery_items?select=id,title,category,before_image_url,after_image_url&site=eq.allsurfacefix.com`, {
    headers: { apikey: 'local-stub-anon-key', Authorization: 'Bearer local-stub-anon-key' },
  })
).json();
check(rows.length === JOBS, `stub serves ${JOBS} jobs`, `${rows.length}`);

// ------------------------------------------------------------ gallery: order, filters
{
  const ctx = await context(DESKTOP);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // The first 24, then "Show more jobs" adds 24 at a time. In the prerendered HTML: the first 24.
  const PAGE = 24;
  const raw = await (await fetch(`${BASE}/gallery`)).text();
  const inHtml = (raw.match(/<li class="job" data-job=/g) || []).length;
  check(inHtml === Math.min(JOBS, PAGE) && raw.includes('Show more jobs') === JOBS > PAGE, `prerendered gallery: the first ${PAGE} jobs and the button`, `${inHtml} jobs`);
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  const cards = () => page.$$eval('.job-grid > li', (lis) => lis.length);
  const more = page.locator('button', { hasText: 'Show more jobs' });
  check((await cards()) === Math.min(JOBS, PAGE) && (await more.count()) === (JOBS > PAGE ? 1 : 0), `gallery shows the first ${PAGE}, then "Show more jobs"`, `${await cards()} cards`);
  const status = await page.textContent('p[role="status"]');
  check(new RegExp(`Showing ${Math.min(JOBS, PAGE)} of ${JOBS} projects`).test(status), 'status line: how many shown, of all of them', status.trim());
  let clicks = 0;
  while ((await more.count()) && clicks < 10) {
    const before = await cards();
    await more.click();
    clicks++;
    await page.waitForFunction((n) => document.querySelectorAll('.job-grid > li').length > n, before, { timeout: 5000 }).catch(() => {});
    const now = await cards();
    const focus = await page.evaluate(() => document.activeElement?.closest('.job')?.querySelector('.job-title-link')?.textContent?.trim() ?? document.activeElement?.tagName);
    const show = new URL(page.url()).searchParams.get('show');
    check(now === Math.min(JOBS, before + PAGE) && focus === rows[before].title.trim() && show === String(before + PAGE), `"Show more jobs" adds ${Math.min(PAGE, JOBS - before)}, focus on the first of them, address ?show=${before + PAGE}`, `${now} cards, focus "${focus}", show=${show}`);
  }
  check((await more.count()) === 0, 'no button once every job is shown');
  const titles = await page.$$eval('.job-grid > li', (lis) => lis.map((li) => li.querySelector('.job-title-link, h2, h3')?.textContent?.trim() || ''));
  check(titles.length === JOBS, `then the gallery shows all ${JOBS}`, `${titles.length}`);
  check(titles[0] === rows[0].title.trim(), 'newest job first, as the inbox orders them', titles[0]);
  check(titles.at(-1) === rows.at(-1).title.trim(), 'the oldest job last', titles.at(-1));

  // Back from a job page past the first 24: the same jobs, at the same place.
  if (JOBS > PAGE + 16) {
    await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
    await more.click();
    const link = page.locator('.job-grid > li .job-title-link').nth(PAGE + 15);
    const title = (await link.textContent()).trim();
    await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -200));
    await page.waitForTimeout(300);
    const top = () => page.evaluate((t) => Math.round([...document.querySelectorAll('.job-title-link')].find((a) => a.textContent.trim() === t)?.getBoundingClientRect().top ?? -1), title);
    const was = await top();
    await link.click();
    await page.waitForFunction((t) => document.querySelector('h1')?.textContent?.trim() === t, title, { timeout: 8000 }).catch(() => {});
    await page.goBack();
    await page.waitForFunction(() => location.pathname === '/gallery' && document.querySelector('.job-grid'), null, { timeout: 8000 });
    await page.waitForTimeout(800);
    const is = await top();
    check(new URL(page.url()).searchParams.get('show') === String(2 * PAGE) && (await cards()) === Math.min(JOBS, 2 * PAGE) && Math.abs(is - was) <= 3, 'Back from a job page: the same jobs shown, at the same place', `?show=${new URL(page.url()).searchParams.get('show')}, ${await cards()} cards, title at ${was} then ${is} px`);
    await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  }

  const chips = await page.$$eval('[aria-pressed]', (bs) => bs.map((b) => ({ text: b.textContent.replace(/\s+/g, ' ').trim(), pressed: b.getAttribute('aria-pressed') })));
  const byCat = rows.reduce((m, r) => ((m[r.category] = (m[r.category] || 0) + 1), m), {});
  console.log('     chips:', chips.map((c) => c.text).join(' | '), ' data:', JSON.stringify(byCat));
  for (const chip of chips.slice(1)) {
    await page.click(`[aria-pressed]:has-text("${chip.text.replace(/\d+$/, '').replace(/[✓]/g, '').trim()}")`);
    await page.waitForTimeout(250);
    const n = await page.$$eval('.job-grid > li', (lis) => lis.length);
    const want = Number(chip.text.match(/(\d+)\s*$/)?.[1]);
    const label = chip.text.replace(/\d+$/, '').replace(/[✓]/g, '').trim();
    const cat = Object.keys(byCat).find((c) => byCat[c] === want);
    check(n === Math.min(want, PAGE) && cat !== undefined, `filter "${label}" counts all its ${want} and shows ${Math.min(want, PAGE)}`, `${n}`);
  }
  await page.click('[aria-pressed]:first-child');
  await page.waitForTimeout(250);

  // big view: next and previous, wrapping at both ends, all jobs, then within a filter
  await page.locator('.job-open').first().click();
  await page.waitForSelector('dialog[open]');
  const seen = new Set();
  // (the arrow keys move the before/after divider when it has focus, so use the buttons)
  const next = page.locator('dialog[open] button', { hasText: /^Next/ });
  const prev = page.locator('dialog[open] button', { hasText: /Previous$/ });
  for (let i = 0; i < JOBS; i++) {
    seen.add(new URL(page.url()).searchParams.get('job')); // by address: two real jobs share a title
    await next.click();
    await page.waitForTimeout(60);
  }
  check(seen.size === JOBS, `Next walks through all ${JOBS} in the big view`, `${seen.size} different`);
  const firstTitle = (await page.textContent('dialog[open] h2'))?.trim();
  check(firstTitle === titles[0].trim(), 'after the last, Next comes back to the first', firstTitle);
  await prev.click();
  await page.waitForTimeout(100);
  const lastTitle = (await page.textContent('dialog[open] h2'))?.trim();
  check(lastTitle === titles.at(-1).trim(), 'Previous from the first goes to the last', lastTitle);
  const url = page.url();
  check(/[?&]job=/.test(url), 'the address follows the open job', url.replace(BASE, ''));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const backTo = await page.evaluate(() => document.activeElement?.closest('.job')?.querySelector('.job-title-link')?.textContent?.trim() ?? null);
  check(backTo === titles.at(-1).trim(), 'closing the big view on a job past those shown: its card is there, with focus', backTo);
  check(errors.length === 0, 'no script errors on the gallery', errors.slice(0, 3).join(' | '));
  if (SHOTS) {
    await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/g60-desktop-top.png` });
  }
  await ctx.close();
}
// ------------------------------------------------------------ gallery: opened from a link with ?show= or ?type=
{
  // The page is prerendered without the address, so React first attaches to it as
  // built and only then applies ?show= and ?type=. A mismatch shows as a React error.
  const ctx = await context(DESKTOP);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const PAGE = 24;
  const count = () => page.$$eval('.job-grid > li', (lis) => lis.length);
  await page.goto(`${BASE}/gallery?show=${2 * PAGE}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const many = await count();
  check(many === Math.min(JOBS, 2 * PAGE), `a link with ?show=${2 * PAGE} opens on that many jobs`, `${many} cards`);
  await page.goto(`${BASE}/gallery?type=bathtub`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const pressed = ((await page.locator('button.chip[aria-pressed="true"]').textContent()) || '').trim();
  const tubs = await count();
  check(/Bathtubs/.test(pressed) && tubs > 0 && tubs <= PAGE, 'a link with ?type=bathtub opens on the Bathtubs filter', `${pressed}, ${tubs} cards`);
  check(errors.length === 0, 'no script errors on links with ?show= or ?type= (the prerendered page attaches as built)', errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ------------------------------------------------------------ phone: shapes in cards and the big view
{
  const ctx = await context(PHONE);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  await page.waitForFunction((n) => document.querySelectorAll('.job-grid > li').length === n, JOBS, { timeout: 15000 }).catch(() => {});
  if (SHOTS) {
    await page.waitForFunction(() => [...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete), null, { timeout: 20000 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/g60-phone-top.png` });
  }
  // load every card's photos, then check none is broken and none spills out of its frame
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    document.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = 'eager'));
  });
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 60000 });
  const bad = await page.$$eval('.job-grid img', (imgs) =>
    imgs
      .map((i) => {
        const r = i.getBoundingClientRect();
        const f = i.closest('.photo')?.getBoundingClientRect();
        return { src: i.currentSrc.split('/').pop(), broken: i.naturalWidth === 0, spills: f && (r.width > f.width + 1 || r.height > f.height + 1) };
      })
      .filter((x) => x.broken || x.spills),
  );
  check(bad.length === 0, 'every card photo loads and stays in its frame', JSON.stringify(bad.slice(0, 4)));
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(`     phone gallery is ${height} px tall with ${JOBS} jobs (${(height / 844).toFixed(0)} screens)`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  check(!overflow, 'no sideways scrolling on a phone');

  // big view of each shape
  const shapes = {};
  for (const r of rows) {
    const m = /-(\d+)x(\d+)\.jpg$/.exec(r.after_image_url || '');
    const key = m ? `${m[1]}x${m[2]}${r.before_image_url ? '' : ' single'}` : null;
    if (key && !shapes[key]) shapes[key] = r;
  }
  for (const [shape, r] of Object.entries(shapes)) {
    await page.goto(`${BASE}/gallery?job=${r.id}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('dialog[open]', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(400);
    const info = await page.evaluate(() => {
      const d = document.querySelector('dialog[open]');
      if (!d) return null;
      const box = d.getBoundingClientRect();
      const imgs = [...d.querySelectorAll('img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0, w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height) }));
      const frame = d.querySelector('.ba-frame, .photo')?.getBoundingClientRect();
      return { fits: box.bottom <= innerHeight + 1 && box.right <= innerWidth + 1, frame: frame && `${Math.round(frame.width)}x${Math.round(frame.height)}`, imgs, scroll: d.scrollHeight > d.clientHeight };
    });
    check(info && info.imgs.every((i) => i.ok), `big view, ${shape}: photos load`, info ? `frame ${info.frame}, dialog scrolls: ${info.scroll}` : 'no dialog');
    if (SHOTS && /900x1600|1600x900/.test(shape)) await page.screenshot({ path: `${SHOTS}/g60-phone-big-${shape.replace(' ', '-')}.png` });
  }
  await ctx.close();
}

// ------------------------------------------------------------ job pages of test jobs, and their share pictures
{
  const ctx = await context(PHONE);
  const page = await ctx.newPage();
  const tests = rows.filter((r) => /^Test \d+:/.test(r.title)).slice(0, 7);
  for (const r of tests) {
    const id8 = String(r.id).slice(0, 8);
    const res = await page.goto(`${BASE}/gallery/x-${id8}`, { waitUntil: 'networkidle' });
    const final = page.url();
    const ok = res && res.status() === 200 && (await page.locator('h1').textContent())?.trim() === r.title.trim();
    const og = await page.getAttribute('meta[property="og:image"]', 'content');
    const ogPath = og ? new URL(og).pathname : '';
    const img = ogPath ? await fetch(`${BASE}${ogPath}`) : null;
    const buf = img ? Buffer.from(await img.arrayBuffer()) : Buffer.alloc(0);
    // JPEG size from the SOF0/SOF2 marker
    let dims = '';
    for (let i = 2; i < buf.length - 9; ) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker === 0xc0 || marker === 0xc2) {
        dims = `${buf.readUInt16BE(i + 7)}x${buf.readUInt16BE(i + 5)}`;
        break;
      }
      i += 2 + len;
    }
    const shape = /-(\d+x\d+)\.jpg$/.exec(r.after_image_url)?.[1];
    check(ok && img?.status === 200 && dims === '1200x630', `job page ${id8} (${shape}${r.before_image_url ? '' : ', no before'}): page and share picture`, `${res?.status()} ${final.replace(BASE, '').slice(0, 60)} share ${img?.status} ${dims}`);
    if (SHOTS && r === tests[0]) await page.screenshot({ path: `${SHOTS}/g60-phone-job.png` });
  }
  await ctx.close();
}

// ------------------------------------------------------------ home: the newest job leads the row, with or without a before
for (const variant of ['newest has a before', 'newest has no before']) {
  const ctx = await context(PHONE);
  if (variant === 'newest has no before') {
    await ctx.route('**/rest/v1/gallery_items*', async (route) => {
      const res = await route.fetch();
      const list = await res.json();
      const i = list.findIndex((x) => !x.before_image_url);
      list.unshift(list.splice(i, 1)[0]);
      await route.fulfill({ response: res, json: list });
    });
  }
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  const row = await page.$$eval('div.md\\:grid-cols-3 > figure', (fs) => fs.map((f) => ({ title: f.querySelector('figcaption .font-semibold')?.textContent.trim(), href: f.querySelector('a.job-title-link')?.getAttribute('href') })));
  const list = await (await fetch(`${BASE}/rest/v1/gallery_items?site=eq.allsurfacefix.com`, { headers: { apikey: 'local-stub-anon-key' } })).json();
  const newest = variant === 'newest has a before' ? list[0] : list.find((x) => !x.before_image_url);
  check(row.length === 3 && row[0].title === newest.title.trim(), `home row, ${variant}: it leads, 3 jobs`, row.map((x) => x.title).join(' | '));
  check(row.every((x) => /^\/gallery\/[a-z0-9-]+-[0-9a-f]{8}$/.test(x.href || '')), `home row, ${variant}: every card links to its job page`, row.map((x) => x.href).join(' '));
  const broken = await page.$$eval('main img', (imgs) => imgs.filter((i) => i.complete && i.naturalWidth === 0).length);
  check(broken === 0, `home row, ${variant}: no broken photos`);
  await ctx.close();
}

// ------------------------------------------------------------ sitemap (build-time jobs)
{
  const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
  const jobs = (xml.match(/\/gallery\/[a-z0-9-]+<\/loc>/g) || []).length;
  console.log(`     sitemap lists ${jobs} job pages`);
  check(jobs === JOBS || jobs === 17, `sitemap lists the build's jobs (${JOBS} after a build from this stub, else 17)`, `${jobs}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exitCode = fail ? 1 : 0;
