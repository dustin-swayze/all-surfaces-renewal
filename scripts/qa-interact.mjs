// Click-and-keyboard checks for the interactive parts: the phone menu, the
// gallery filters and lightbox, the before/after slider, the skip link, reduced
// motion, and both forms end to end. Run it only against the local server with
// the stub API (node scripts/serve-dist.mjs --api=stub): it submits the forms,
// so it refuses any other host. axe runs in each open state.
//
//   PLAYWRIGHT=file:///…/playwright/index.mjs AXE=…/axe.min.js \
//     node scripts/qa-interact.mjs [--base=http://localhost:3000]

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const BASE = arg('base', 'http://localhost:3000');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
  console.error('qa-interact submits forms: run it against the local stub server only.');
  process.exit(2);
}
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
});

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...opts });
  if (process.env.AXE) await ctx.addInitScript({ path: process.env.AXE });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page, errors };
}
async function axe(page, label) {
  if (!process.env.AXE) return;
  // Let entrance fades finish: half-faded text would be reported as low contrast.
  await page
    .waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 3000 })
    .catch(() => {});
  const v = await page.evaluate(async () =>
    (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((x) => `${x.id} x${x.nodes.length}`),
  );
  check(`axe: ${label}`, v.length === 0, v.join(', '));
}
const focused = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}|${(el.textContent || '').trim().slice(0, 40)}` : '';
  });

// ---------------------------------------------------------------- skip link + menu
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.keyboard.press('Tab');
  check('first Tab lands on the skip link', /skip to content/i.test(await focused(page)), await focused(page));
  await page.keyboard.press('Enter');
  const inMain = await page.evaluate(() => !!document.activeElement?.closest('main') || document.activeElement?.tagName === 'MAIN');
  check('skip link moves focus into main', inMain, await focused(page));

  const summary = page.locator('details.menu > summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  check('menu opens from the keyboard', await page.locator('details.menu').evaluate((d) => d.open));
  const links = await page.locator('details.menu[open] a').count();
  check('menu shows its links', links >= 6, `${links} links`);
  await axe(page, 'home with the phone menu open');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  check('Escape closes the menu', !(await page.locator('details.menu').evaluate((d) => d.open)));
  check('focus returns to the menu button', /menu/i.test(await focused(page)), await focused(page));
  await summary.click();
  await page.locator('details.menu[open] a', { hasText: 'Reviews' }).first().click();
  await page.waitForURL('**/reviews');
  const closed = await page
    .waitForFunction(() => !document.querySelector('details.menu')?.open, null, { timeout: 2000 })
    .then(() => true, () => false);
  check('a menu link navigates and the menu closes', closed);
  check('no script errors (menu)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- slider
{
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const range = page.locator('input[type="range"]').first();
  const v0 = Number(await range.inputValue());
  await range.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const v1 = Number(await range.inputValue());
  check('slider moves with the arrow keys', v1 > v0, `${v0} -> ${v1}`);
  await page.keyboard.press('Home');
  check('Home sends the slider to the start', Number(await range.inputValue()) === Number(await range.getAttribute('min') ?? 0));
  // The range input itself is visually hidden; pointer input goes to the photo.
  const photo = page.locator('.ba').first();
  await photo.scrollIntoViewIfNeeded();
  const box = await photo.boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.click(box.x + box.width * 0.8, y);
  const v2 = Number(await range.inputValue());
  check('a click on the photo moves the divider there', Math.abs(v2 - 80) <= 3, `value ${v2}`);
  await page.mouse.move(box.x + box.width * 0.7, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 10 });
  await page.mouse.up();
  const v3 = Number(await range.inputValue());
  check('dragging the photo moves the divider', Math.abs(v3 - 20) <= 3, `value ${v3}`);
  await ctx.close();
}

// ---------------------------------------------------------------- gallery
{
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  const visible = () => page.locator('.job:visible').count();
  const all = await visible();
  const total = Number(((await page.textContent('p[role="status"]')) || '').match(/of (\d+) projects/)?.[1]);
  const moreButton = await page.locator('button', { hasText: 'Show more jobs' }).count();
  check('gallery: up to 24 jobs, every one shown and no "Show more jobs" (24 a time past that)', total > 24 ? all === 24 && moreButton === 1 : all === total && moreButton === 0, `${all} of ${total}, button ${moreButton}`);
  const chip = page.locator('button.chip', { hasText: 'Countertops' });
  await chip.click();
  await page.waitForTimeout(400);
  const some = await visible();
  check('a filter chip narrows the gallery', some > 0 && some < all, `${all} -> ${some}`);
  check('the chip reports its state', (await chip.getAttribute('aria-pressed')) === 'true');
  await page.locator('button.chip').first().click();
  await page.waitForTimeout(400);
  check('"All" brings every job back', (await visible()) === all, `${await visible()}`);

  const opener = page.locator('.job-open').first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  check('Enter opens the lightbox', await page.locator('dialog[open]').count() === 1);
  await axe(page, 'gallery with the lightbox open');
  const t1 = await page.locator('dialog[open] h2, dialog[open] [id$="title"]').first().textContent().catch(() => '');
  await page.locator('dialog[open] button', { hasText: 'Next' }).click();
  await page.waitForTimeout(500);
  const t2 = await page.locator('dialog[open] h2, dialog[open] [id$="title"]').first().textContent().catch(() => '');
  check('Next goes to the next job', t1 && t2 && t1 !== t2, `${(t1 || '').trim().slice(0, 30)} -> ${(t2 || '').trim().slice(0, 30)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  check('Escape closes the lightbox', await page.locator('dialog[open]').count() === 0);
  check('focus returns to a job in the grid', /button|a/.test((await focused(page)).split('|')[0]), await focused(page));
  check('no script errors (gallery)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- gallery links (?type=, ?job=)
const param = (page, key) => new URL(page.url()).searchParams.get(key);
const pressedChip = async (page) => ((await page.locator('button.chip[aria-pressed="true"]').textContent()) || '').trim();
let farJob = '';
{
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/gallery?type=sink`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  check('gallery link: ?type=sink opens on the Sinks filter', /Sinks/.test(await pressedChip(page)), await pressedChip(page));
  await page.evaluate(() => window.scrollTo(0, 250));
  await page.locator('button.chip', { hasText: 'Countertops' }).click();
  await page.waitForTimeout(600);
  check('gallery link: a chip puts its filter in the address', param(page, 'type') === 'countertop', page.url());
  check('gallery link: and the page does not jump to the top', (await page.evaluate(() => window.scrollY)) > 100, `scrollY ${await page.evaluate(() => window.scrollY)}`);
  await page.locator('button.chip').first().click();
  await page.waitForTimeout(600);
  check('gallery link: "All" takes the filter out of the address', param(page, 'type') === null, page.url());
  const ids = await page.locator('.job').evaluateAll((els) => els.map((e) => e.getAttribute('data-job')));
  farJob = ids[ids.length - 2] || ids[0];
  await page.locator('.job-open').first().click();
  await page.waitForSelector('dialog[open]', { timeout: 5000 });
  await page.waitForTimeout(500);
  check('gallery link: an open job is in the address', param(page, 'job') === ids[0], `${param(page, 'job')}`);
  await page.locator('dialog[open] button', { hasText: 'Next' }).click();
  await page.waitForTimeout(400);
  check('gallery link: Next changes it', param(page, 'job') === ids[1], `${param(page, 'job')}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  check('gallery link: closing takes the job out of the address', param(page, 'job') === null && (await page.locator('dialog[open]').count()) === 0, page.url());
  check('no script errors (gallery links)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  // A link straight to one job, on a phone, with no share sheet (so the link is copied).
  const { ctx, page, errors } = await newPage();
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }));
  await page.goto(`${BASE}/gallery?job=${farJob}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('dialog[open]', { timeout: 5000 }).catch(() => null);
  const label = (await page.locator(`.job[data-job="${farJob}"] .job-open`).getAttribute('aria-label').catch(() => '')) || '';
  const lbTitle = ((await page.locator('dialog[open] #lb-title').textContent().catch(() => '')) || '').trim();
  check('gallery link: ?job= opens that job', lbTitle !== '' && label.endsWith(`: ${lbTitle}`), `${farJob}: ${lbTitle}`);
  await axe(page, 'gallery opened from a job link');
  await page.locator('dialog[open] button', { hasText: 'Send someone this job' }).click();
  await page.waitForTimeout(400);
  const note = ((await page.locator('dialog[open] [aria-live]').textContent()) || '').trim();
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `(clipboard: ${e.message})`);
  const pageHref = await page.locator(`.job[data-job="${farJob}"] a.job-title-link`).getAttribute('href').catch(() => null);
  check(
    "share: with no share sheet, the job's own page link is copied",
    /Link copied/.test(note) && !!pageHref && clip === `${BASE}${pageHref}`,
    `${note} | ${clip}`,
  );
  await page.locator('dialog[open] button', { hasText: 'Close' }).click();
  await page.waitForTimeout(600);
  const opener = page.locator(`.job[data-job="${farJob}"] .job-open`);
  check('gallery link: on close, focus goes to that job', (await opener.evaluate((el) => el === document.activeElement)) === true, await focused(page));
  check('gallery link: and that job is on screen', await opener.evaluate((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }));
  check('no script errors (gallery job link)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/services`, { waitUntil: 'networkidle' });
  const link = page.locator('a[href="/gallery?type=bathtub"]');
  const text = ((await link.first().textContent().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
  const n = Number((text.match(/See our (\d+) bathtub jobs/) || [])[1] || 0);
  check('services: a service links to its own jobs, with the count', (await link.count()) === 1 && n > 0, text);
  check('services: no link where the gallery has no jobs', (await page.locator('a[href="/gallery?type=repair"]').count()) === 0);
  await link.click();
  await page.waitForURL(/\/gallery\?type=bathtub/);
  await page.waitForSelector('button.chip[aria-pressed="true"]', { timeout: 5000 });
  await page.waitForTimeout(500);
  check('services to gallery: the Bathtubs filter is on', /Bathtubs/.test(await pressedChip(page)), await pressedChip(page));
  check('services to gallery: and it shows that many jobs', (await page.locator('.job').count()) === n, `${await page.locator('.job').count()} vs ${n}`);
  check('no script errors (services to gallery)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- job pages (api/job.ts)
// The stub server answers the job pages' database read from the build's
// snapshot plus test rows (scripts/serve-dist.mjs): feed0001 was "approved
// after the build", feed0002 has no before photo, feed0003 has quotes and
// angle brackets in its title. 0badf00d is a job that doesn't exist.
const head = (page) =>
  page.evaluate(() => ({
    title: document.title,
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
    image: document.querySelector('meta[property="og:image"]')?.getAttribute('content') ?? '',
  }));
const h1 = async (page) => ((await page.locator('h1').first().textContent()) || '').trim();
const BRAND = 'All Surfaces Renewal and Repair';
// A page answered with a 404 makes Chrome log one console line for the page itself; anything else is a real error.
const besides404 = (errors) => {
  const doc = errors.filter((e) => /status of 404 \(Not Found\)/.test(e));
  return [...doc.slice(1), ...errors.filter((e) => !doc.includes(e))];
};
let firstJob = null;
{
  // From the gallery: a card's title opens its page (in the site, no reload).
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  const links = await page.locator('a.job-title-link').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })));
  firstJob = links[0];
  check('job pages: every gallery card links to its own page', links.length === (await page.locator('.job').count()) && links.every((l) => /^\/gallery\/[a-z0-9-]+-[0-9a-f]{8}$/.test(l.href)), `${links.length} links`);
  await page.locator('a.job-title-link').first().click();
  await page.waitForURL(`**${firstJob.href}`);
  await page.waitForFunction((t) => document.querySelector('h1')?.textContent?.trim() === t, firstJob.text, { timeout: 5000 }).catch(() => {});
  check('job page: a card title opens the job in the site', (await h1(page)) === firstJob.text, await h1(page));
  check('job page: in-site, the tab title follows', (await head(page)).title === `${firstJob.text} | ${BRAND}`, (await head(page)).title);
  await page.goBack();
  await page.waitForURL('**/gallery');
  await page.locator('.job-open').first().click();
  await page.waitForSelector('dialog[open]', { timeout: 5000 });
  await page.locator('dialog[open] a', { hasText: "Open this job's page" }).click();
  await page.waitForURL(`**${firstJob.href}`);
  await page.waitForFunction((t) => document.querySelector('h1')?.textContent?.trim() === t, firstJob.text, { timeout: 5000 }).catch(() => {});
  check('job page: the lightbox links to the job page too', (await page.locator('dialog[open]').count()) === 0 && (await h1(page)) === firstJob.text);
  check('no script errors (gallery to job page)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
if (firstJob) {
  // Loaded straight from a link: what a crawler and a visitor get.
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const res = await page.goto(`${BASE}${firstJob.href}`, { waitUntil: 'networkidle' });
  const raw = await res.text();
  check('job page: known job answers 200 with its title in the HTML', res.status() === 200 && raw.includes(`<title>`) && raw.includes(`property="og:title"`), `${res.status()}`);
  const tags = await head(page);
  check('job page: its own head tags', tags.title === `${firstJob.text} | ${BRAND}` && tags.robots === 'index, follow' && tags.canonical === `https://allsurfacefix.com${firstJob.href}` && /\/og\/jobs\/[0-9a-f]{8}-[0-9a-f]{8}\.jpg$/.test(tags.image), JSON.stringify(tags));
  check('job page: the job shows, with the slider', (await h1(page)) === firstJob.text && (await page.locator('.ba-frame').count()) === 1, await h1(page));
  const quote = await page.locator('a', { hasText: 'Get a quote for one like this' }).getAttribute('href');
  check('job page: quote link picks the service', /^\/quote\?service=[a-z-]+$/.test(quote || ''), quote);
  check('job page: a link to the next job, none to a previous one (first job)', (await page.locator('nav[aria-label="More of our work"] a', { hasText: 'Next job' }).count()) === 1 && (await page.locator('nav[aria-label="More of our work"] a', { hasText: 'Previous job' }).count()) === 0);
  await axe(page, 'job page (desktop)');
  // A computer: the share button offers copy link and Facebook.
  await page.locator('button', { hasText: 'Share this job' }).click();
  const fb = await page.locator('a', { hasText: 'Share on Facebook' }).getAttribute('href').catch(() => null);
  check('job page share (computer): Facebook link carries the page address', fb === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(BASE + firstJob.href)}`, fb);
  await page.locator('button', { hasText: 'Copy link' }).click();
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `(clipboard: ${e.message})`);
  check('job page share (computer): Copy link copies the page address', clip === BASE + firstJob.href, clip);
  await axe(page, 'job page with the share choices open');
  const nextTitle = ((await page.locator('nav[aria-label="More of our work"] a').last().locator('span').last().textContent()) || '').trim();
  await page.locator('nav[aria-label="More of our work"] a').last().click();
  await page.waitForFunction((t) => document.querySelector('h1')?.textContent?.trim() === t, nextTitle, { timeout: 5000 }).catch(() => {});
  check('job page: Next job goes to the next job', (await h1(page)) === nextTitle && /\/gallery\/[a-z0-9-]+$/.test(new URL(page.url()).pathname) && page.url() !== BASE + firstJob.href, `${await h1(page)}`);
  check('job page: and the tab title follows', (await head(page)).title === `${nextTitle} | ${BRAND}`);
  await page.locator('a', { hasText: 'Get a quote for one like this' }).click();
  await page.waitForURL(/\/quote\?service=/);
  const want = new URL(page.url()).searchParams.get('service');
  await page.waitForFunction((v) => document.querySelector('select[name="service"]')?.value === v, want, { timeout: 5000 }).catch(() => {});
  check('job page: the quote form opens with that service picked', (await page.locator('select[name="service"]').inputValue()) === want, want);
  check('no script errors (job page from a link)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  // A job approved a minute ago (not in the build), on a phone with a share sheet.
  const { ctx, page, errors } = await newPage({ isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    window.__shared = null;
    Object.defineProperty(Navigator.prototype, 'share', { value: async (d) => { window.__shared = d; }, configurable: true });
  });
  const res = await page.goto(`${BASE}/gallery/stub-job-approved-a-minute-ago-feed0001`, { waitUntil: 'networkidle' });
  check('job page (new job): answers 200', res.status() === 200, `${res.status()}`);
  check('job page (new job): shows it with no rebuild', (await h1(page)) === 'Stub: job approved a minute ago' && (await page.locator('.ba-frame').count()) === 1, await h1(page));
  check('job page (new job): its quote link picks Sink repair', (await page.locator('a', { hasText: 'Get a quote for one like this' }).getAttribute('href')) === '/quote?service=sink-repair');
  await axe(page, 'job page (phone)');
  await page.locator('button', { hasText: 'Share this job' }).click();
  await page.waitForTimeout(300);
  const shared = await page.evaluate(() => window.__shared);
  check('job page share (phone): opens the share sheet with the page address', shared?.url === `${BASE}/gallery/stub-job-approved-a-minute-ago-feed0001` && shared?.title === 'Stub: job approved a minute ago', JSON.stringify(shared));
  check('job page share (phone): no copy/Facebook menu as well', (await page.locator('a', { hasText: 'Share on Facebook' }).count()) === 0);
  check('no script errors (new job page)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  // No before photo: the single photo, labelled, no slider.
  const { ctx, page, errors } = await newPage();
  const res = await page.goto(`${BASE}/gallery/stub-finished-photo-only-feed0002`, { waitUntil: 'networkidle' });
  check('job page (no before): answers 200', res.status() === 200, `${res.status()}`);
  // The job's own photo, not the "More …" cards under it.
  const own = 'main .photo:not([aria-labelledby="more-h"] .photo)';
  check('job page (no before): one photo, labelled Finished, no slider', (await page.locator('.ba-frame').count()) === 0 && (await page.locator(`${own} img`).count()) === 1 && /Finished/.test((await page.locator(`${own} .photo-label`).textContent().catch(() => '')) || ''));
  check('job page (no before): no "drag to compare" help', (await page.locator('.ba-help').count()) === 0);
  check('job page (no before): no caption, a plain description in the head', /^Photos of a bathtub job by /.test((await page.locator('meta[name="description"]').getAttribute('content')) || ''));
  check('no script errors (no-before job page)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  // Quotes and angle brackets in the title: shown as text, never run, and the old address redirects.
  const { ctx, page, errors } = await newPage();
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  const res = await page.goto(`${BASE}/gallery/an-old-title-feed0003`, { waitUntil: 'networkidle' });
  const nasty = `Stub: "Quoted" <b>bold</b> & 'single' </title></script><script>alert(1)</script>`;
  check('job page (odd title): an old address lands on the current one', res.status() === 200 && new URL(page.url()).pathname === '/gallery/stub-quoted-b-bold-b-and-single-title-script-feed0003', page.url());
  check('job page (odd title): the title shows exactly as typed', (await h1(page)) === nasty && (await page.locator('h1 b').count()) === 0, await h1(page));
  check('job page (odd title): the tab title too', (await head(page)).title === `${nasty} | ${BRAND}`);
  check('job page (odd title): nothing in it ran', dialogs.length === 0 && (await page.locator('main img[src="x"]').count()) === 0, dialogs.join(' | '));
  check('no script errors (odd title job page)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  // A job that isn't there (never added, or deleted): the site's 404 page, with a 404 status.
  const { ctx, page, errors } = await newPage();
  const res = await page.goto(`${BASE}/gallery/a-deleted-job-0badf00d`, { waitUntil: 'networkidle' });
  check('job page (missing): a real 404', res.status() === 404, `${res.status()}`);
  check('job page (missing): the 404 page shows, not a broken job page', /isn.t here/.test(await h1(page)) && (await head(page)).robots === 'noindex' && /^Page Not Found/.test((await head(page)).title), await h1(page));
  await page.locator('a', { hasText: 'See our work' }).click();
  await page.waitForURL('**/gallery');
  await page.locator('a.job-title-link').first().click();
  await page.waitForFunction(() => !/isn.t here/.test(document.querySelector('h1')?.textContent || ''), null, { timeout: 5000 }).catch(() => {});
  check('job page (missing): after it, other job pages still open', !/isn.t here/.test(await h1(page)) && /\/gallery\/[a-z0-9-]+$/.test(page.url()), await h1(page));
  check('no script errors (missing job page)', besides404(errors).length === 0, besides404(errors).join(' | '));
  await ctx.close();
}
if (process.env.DELETED_BASE && process.env.DELETED_JOB) {
  // Deleted since the build (a second stub with STUB_DELETED): the server's 404 wins over the build's list.
  const { ctx, page, errors } = await newPage();
  const res = await page.goto(`${process.env.DELETED_BASE}${process.env.DELETED_JOB}`, { waitUntil: 'networkidle' });
  check('job page (deleted since the build): a real 404', res.status() === 404, `${res.status()}`);
  check('job page (deleted since the build): the 404 page stays, though the build still lists it', /isn.t here/.test(await h1(page)), await h1(page));
  check('no script errors (deleted job page)', besides404(errors).length === 0, besides404(errors).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- Back from a job page
{
  // In the site to a job's page and Back again: the gallery comes back at the same place.
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  const links = page.locator('.job a.job-title-link');
  const link = links.nth(Math.max(0, (await links.count()) - 3));
  const title = ((await link.textContent()) || '').trim();
  await link.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy({ top: -150, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const top = () =>
    page.evaluate((t) => Math.round([...document.querySelectorAll('.job a.job-title-link')].find((a) => a.textContent.trim() === t)?.getBoundingClientRect().top ?? -1), title);
  const was = await top();
  await link.click();
  await page.waitForFunction((t) => document.querySelector('h1')?.textContent?.trim() === t, title, { timeout: 8000 }).catch(() => {});
  await page.goBack();
  await page.waitForFunction(() => location.pathname === '/gallery' && !!document.querySelector('.job-grid'), null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const is = await top();
  check('gallery: Back from a job page returns to the same place', was > 0 && Math.abs(is - was) <= 3, `"${title}" at ${was}, then ${is} px from the top`);
  check('no script errors (gallery, Back)', besides404(errors).length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- more of the same kind, under a job
{
  // Up to three more jobs of the first job's kind, each to its own page, and their photos only
  // after the job's own photos have arrived (they must not slow the page down).
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}${firstJob.href}`, { waitUntil: 'networkidle' });
  const tag = ((await page.locator('article p.tag').first().textContent()) || '').trim();
  const more = page.locator('section[aria-labelledby="more-h"]');
  const heading = ((await more.locator('h2').textContent().catch(() => '')) || '').trim();
  const links = await more.locator('a.job-title-link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  check('job page: "More …" under it, up to three, each to another job\'s page', /^More [a-z ]+$/.test(heading) && links.length >= 1 && links.length <= 3 && links.every((h) => /^\/gallery\/[a-z0-9-]+$/.test(h || '') && h !== firstJob.href), `${heading}: ${links.join(', ')}`);
  await more.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('section[aria-labelledby="more-h"] img')].length > 0 && [...document.querySelectorAll('section[aria-labelledby="more-h"] img')].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
  const timing = await page.evaluate(() => {
    const entry = (img) => performance.getEntriesByName(img.currentSrc)[0];
    const inMore = (img) => !!img.closest('section[aria-labelledby="more-h"]');
    const own = [...document.querySelectorAll('article img')].filter((i) => !inMore(i)).map(entry).filter(Boolean);
    const others = [...document.querySelectorAll('article img')].filter(inMore).map(entry).filter(Boolean);
    return { own: own.length, others: others.length, ownDone: Math.round(Math.max(...own.map((e) => e.responseEnd))), othersStart: Math.round(Math.min(...others.map((e) => e.startTime))) };
  });
  check('job page: the "More" photos start only after the job\'s own photos arrive', timing.own > 0 && timing.others > 0 && timing.othersStart >= timing.ownDone, JSON.stringify(timing));
  const kinds = [];
  for (const href of links) {
    await page.goto(`${BASE}${href}`, { waitUntil: 'networkidle' });
    kinds.push(((await page.locator('article p.tag').first().textContent()) || '').trim());
  }
  check('job page: the "More" jobs are the same kind of work', kinds.length > 0 && kinds.every((k) => k === tag), `${tag}: ${kinds.join(', ')}`);
  check('job page "More": no script errors', besides404(errors).length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- review rail on Home
for (const [w, want] of [[390, 1], [768, 2], [1440, 3]]) {
  const { ctx, page, errors } = await newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const rail = page.locator('.rail');
  await rail.scrollIntoViewIfNeeded();
  const seen = () =>
    rail.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const cards = [...el.querySelectorAll('li')].map((li) => li.getBoundingClientRect());
      const vis = cards.map((r) => Math.min(r.right, box.right) - Math.max(r.left, box.left));
      return {
        total: cards.length,
        whole: vis.filter((v, i) => v >= cards[i].width - 1).length,
        part: vis.filter((v, i) => v > 1 && v < cards[i].width - 1).length,
        first: cards.findIndex((r) => r.left >= box.left - 1),
      };
    });
  const c = await seen();
  if (want === 1) check(`review rail @${w}: one card and a glimpse of the next`, c.whole === 1 && c.part === 1, JSON.stringify(c));
  else check(`review rail @${w}: ${want} whole cards, none cut off`, c.whole === want && c.part === 0, JSON.stringify(c));
  if (want === 3) {
    await page.locator('button[aria-label="Next reviews"]').click();
    await page.waitForTimeout(900);
    const after = await seen();
    check('review rail: Next shows the next three', after.first === 3 && after.part === 0, JSON.stringify(after));
    const atEnd = (await page.locator('button[aria-label="Next reviews"]').getAttribute('aria-disabled')) === 'true';
    check('review rail: Next knows when it is at the end', atEnd === (after.total <= 6), `${after.total} reviews, at end: ${atEnd}`);
  }
  check(`no script errors (review rail @${w})`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- reduced motion
{
  const { ctx, page } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const moving = await page.evaluate(() => {
    const slow = [];
    for (const el of document.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      const t = Math.max(...cs.transitionDuration.split(',').map(parseFloat));
      const a = Math.max(...cs.animationDuration.split(',').map(parseFloat));
      if ((t > 0.02 && cs.transitionProperty !== 'none') || (a > 0.02 && cs.animationName !== 'none')) slow.push(el.className || el.tagName);
    }
    return slow.slice(0, 8);
  });
  check('reduced motion: nothing animates on the home page', moving.length === 0, moving.join(', '));
  await ctx.close();
}

// ---------------------------------------------------------------- phone bar, not on the quote page
{
  // The bar's "Get a quote" would lead to the page itself, and the bar would cover Continue
  // and the box being typed in: on the quote page there is no bar and no room kept for it.
  const { ctx, page } = await newPage({ isMobile: true, hasTouch: true });
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const onQuote = await page.locator('.mobile-bar').count();
  const room = await page.evaluate(() => getComputedStyle(document.querySelector('.site')).paddingBottom);
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const onHome = await page.locator('.mobile-bar').count();
  check('phone bar: on Home, not on the quote page, with no empty room kept for it there', onQuote === 0 && onHome === 1 && room === '0px', `quote ${onQuote}, home ${onHome}, room ${room}`);
  await page.locator('.mobile-bar a', { hasText: 'Get a quote' }).click();
  await page.waitForURL('**/quote');
  // The page before stays on screen until the quote page's code has arrived.
  await page.waitForSelector('textarea[name="description"]');
  const gone = await page.locator('.mobile-bar').count();
  await page.goBack();
  await page.waitForURL(`${BASE}/`);
  const back = await page.locator('.mobile-bar').count();
  check('phone bar: leaves when the quote page opens in the site, and comes back after', gone === 0 && back === 1, `${gone}, ${back}`);
  await ctx.close();
}

// ---------------------------------------------------------------- photo viewer on short screens
for (const [w, h] of [[390, 664], [375, 553], [320, 568], [844, 390]]) {
  const { ctx, page, errors } = await newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (w === 390) await page.goto(`${BASE}/services`, { waitUntil: 'networkidle' });
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  // The tallest pair of real photos.
  const card = page.locator('.job', { hasText: 'Green tub and surround' }).first();
  await card.scrollIntoViewIfNeeded();
  await card.locator('.job-open').first().click();
  await page.waitForSelector('dialog[open]');
  await page.waitForTimeout(700);
  const closeBtn = page.locator('dialog[open] button', { hasText: /^Close$/ });
  const box = await closeBtn.boundingBox();
  check(`viewer at ${w}x${h}: Close is on screen`, !!box && box.y >= 0 && box.y + box.height <= h, box ? `top ${Math.round(box.y)} px` : 'no box');
  const y = await page.evaluate(() => Math.round(scrollY));
  await page.mouse.move(4, Math.round(h / 2));
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  check(`viewer at ${w}x${h}: a swipe doesn't move the page behind it`, (await page.evaluate(() => Math.round(scrollY))) === y);
  if (w === 390) {
    await page.goBack();
    await page.waitForTimeout(700);
    const url = new URL(page.url());
    check('viewer: Back closes it and stays on the gallery', (await page.locator('dialog[open]').count()) === 0 && url.pathname === '/gallery' && !url.searchParams.has('job'), page.url());
    await card.locator('.job-open').first().click();
    await page.waitForSelector('dialog[open]');
    await page.waitForTimeout(500);
    await closeBtn.click();
    await page.waitForTimeout(700);
    check('viewer: Close shuts it and takes the job out of the address', (await page.locator('dialog[open]').count()) === 0 && !new URL(page.url()).searchParams.has('job'), page.url());
    await page.goBack();
    await page.waitForTimeout(700);
    check('viewer: after Close, Back leaves the gallery (no step left behind)', new URL(page.url()).pathname === '/services', page.url());
  }
  check(`no script errors (viewer at ${w}x${h})`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- a page whose code doesn't arrive
{
  // As if the signal dropped, or the site was updated and the old files are gone, right
  // after a reload that didn't help: the page says so instead of going blank.
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.route(/\/assets\/Services-[^/]+\.js$/, (route) => route.abort());
  await page.evaluate(() => sessionStorage.setItem('reloaded-at', String(Date.now())));
  await page.locator('a[href="/services"]:visible').first().click();
  await page.waitForTimeout(1500);
  const text = ((await page.locator('main').textContent()) || '').replace(/\s+/g, ' ');
  check(
    "a page that doesn't load says so, with the phone number and Load again",
    /didn.t load/.test(text) && /863-7041/.test(text) && (await page.locator('main button', { hasText: 'Load again' }).count()) === 1,
    text.trim().slice(0, 90),
  );
  check('and the header and footer are still there', (await page.locator('header.site-header').count()) === 1 && (await page.locator('footer').count()) > 0);
  await ctx.close();
}
{
  // The first time, the site loads itself again once, with the new files.
  const { ctx, page } = await newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  let tries = 0;
  await page.route(/\/assets\/Services-[^/]+\.js$/, (route) => (tries++ === 0 ? route.abort() : route.continue()));
  const reloaded = page.waitForEvent('load', { timeout: 8000 }).then(() => true, () => false);
  await page.locator('a[href="/services"]:visible').first().click();
  const again = await reloaded;
  await page.waitForLoadState('networkidle');
  check('a page whose code failed once is loaded again by itself, and shows', again && new URL(page.url()).pathname === '/services' && !/didn.t load/.test((await page.locator('main').textContent()) || ''), `${again} ${page.url()}`);
  await ctx.close();
}

// ---------------------------------------------------------------- quote: a link's service, then a reload
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const opts = await page.locator('select[name="service"] option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await page.goto(`${BASE}/quote?service=${opts[0]}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  check('quote link: ?service= picks that service, then leaves the address', (await page.inputValue('select[name="service"]')) === opts[0] && !new URL(page.url()).searchParams.has('service'), page.url());
  await page.selectOption('select[name="service"]', opts[1]);
  await page.fill('textarea[name="description"]', 'Test only: a draft kept for the tab.');
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  check("quote link: after a reload, the customer's own choice stays", (await page.inputValue('select[name="service"]')) === opts[1], await page.inputValue('select[name="service"]'));
  check('no script errors (quote link)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- forms: "thank you" only when it arrived
{
  const { ctx, page } = await newPage();
  // As if no delivery route took the request (the stub's own routes all accept).
  await page.route('**/api/submit-quote', (route) =>
    route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: "Your request didn't reach us." }) }),
  );
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const service = page.locator('select[name="service"]');
  const opts = await service.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await service.selectOption(opts[0]);
  await page.fill('textarea[name="description"]', 'Test only: nothing should be sent.');
  await page.locator('button', { hasText: /^Continue$/ }).click();
  await page.waitForTimeout(300);
  await page.fill('input[name="name"]', 'Test Person');
  await page.fill('input[name="phone"]', '423-555-0100');
  await page.fill('input[name="email"]', 'test@example.com');
  await page.fill('input[name="city"]', 'Johnson City');
  await page.locator('input[name="contact"]').first().check();
  await page.locator('button[type="submit"]', { hasText: 'Send my request' }).click();
  await page.waitForTimeout(1000);
  const text = ((await page.locator('main').textContent()) || '').replace(/\s+/g, ' ');
  check('quote not delivered: no thank-you; it says so, with the phone number', !/Thanks, Test/.test(text) && /didn.t reach us/.test(text) && /863-7041/.test(text), text.slice(0, 120));
  check('quote not delivered: what was typed is kept', (await page.inputValue('input[name="name"]')) === 'Test Person' && (await page.inputValue('input[name="phone"]')) === '423-555-0100');
  await ctx.close();
}
{
  const { ctx, page } = await newPage();
  await page.route('**/api/submit-review', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Too many reviews were sent from this connection just now. Please wait a few minutes.' }),
    }),
  );
  await page.goto(`${BASE}/leave-review`, { waitUntil: 'networkidle' });
  await page.fill('input[name="customer_name"]', 'Test Person');
  await page.locator('input[name="rating"][value="5"]').focus();
  await page.keyboard.press('Space');
  await page.fill('textarea[name="text"]', 'Test only: this review should not be sent.');
  await page.waitForTimeout(3500); // the form doesn't send in the first seconds
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(1000);
  const text = ((await page.locator('main').textContent()) || '').replace(/\s+/g, ' ');
  check('review turned away as too many: it says so in plain words, and keeps the review', /Too many reviews/.test(text) && (await page.inputValue('textarea[name="text"]')).startsWith('Test only'), text.slice(0, 120));
  await ctx.close();
}

// ---------------------------------------------------------------- review typed before the scripts arrive
{
  const { ctx, page, errors } = await newPage();
  let release = () => {};
  const gate = new Promise((r) => (release = r));
  await page.route(/\/assets\/.+\.js$/, async (route) => {
    await gate;
    await route.continue();
  });
  // Module scripts hold back DOMContentLoaded, so wait for the form itself.
  await page.goto(`${BASE}/leave-review`, { waitUntil: 'commit' });
  await page.waitForSelector('textarea[name="text"]');
  await page.locator('input[name="rating"][value="4"]').focus();
  await page.keyboard.press('Space');
  await page.fill('textarea[name="text"]', 'Test only: typed before the scripts arrived.');
  release();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);
  // Sending without a name shows the errors and draws the form again: what was typed must survive it.
  await page.locator('form button[type="submit"]').click();
  await page.waitForTimeout(500);
  check(
    'review: a star and words given before the scripts loaded are kept',
    (await page.inputValue('textarea[name="text"]')) === 'Test only: typed before the scripts arrived.' &&
      (await page.locator('input[name="rating"][value="4"]').isChecked()),
  );
  check('no script errors (early review)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- Back on other pages, and the menu
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/services`, { waitUntil: 'networkidle' });
  const link = page.locator('main a[href^="/gallery?type="]').last();
  await link.scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy({ top: -200, behavior: 'instant' }));
  await page.waitForTimeout(400);
  const was = await page.evaluate(() => Math.round(scrollY));
  await link.click();
  await page.waitForURL(/\/gallery/);
  await page.waitForTimeout(600);
  await page.goBack();
  await page.waitForURL(/\/services$/);
  await page.waitForTimeout(700);
  const is = await page.evaluate(() => Math.round(scrollY));
  check('Back to the services page returns to the same place', was > 300 && Math.abs(is - was) <= 3, `${was} then ${is} px`);
  await page.locator('details.menu summary').click();
  await page.locator('details.menu a[href="/services"]').click();
  await page.waitForTimeout(400);
  check('menu: a link to the page already open closes the menu', !(await page.locator('details.menu').evaluate((d) => d.open)));
  check('no script errors (Back on services, menu)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  const { ctx, page, errors } = await newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
  await page.locator('button.chip', { hasText: 'Sinks' }).click();
  await page.waitForTimeout(600);
  await page.locator('header a[href="/gallery"]').first().click();
  await page.waitForTimeout(700);
  check('"Our work" on the gallery clears its filter', /All/.test(await pressedChip(page)) && !new URL(page.url()).searchParams.has('type'), `${await pressedChip(page)} · ${page.url()}`);
  check('no script errors (Our work)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- quote form (stub API)
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const cont = page.locator('button', { hasText: /^Continue$/ });
  await cont.click();
  await page.waitForTimeout(300);
  const alert = page.locator('[role="alert"]');
  check('quote: empty step 1 shows an error summary', await alert.count() > 0);
  check('quote: focus moves to the error summary', /alert|err|there|problem|fix/i.test(await focused(page)) || (await page.evaluate(() => document.activeElement?.getAttribute('role'))) === 'alert', await focused(page));
  await axe(page, 'quote with step 1 errors');
  const service = page.locator('select[name="service"]');
  const opts = await service.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await service.selectOption(opts[0]);
  await page.fill('textarea[name="description"]', 'Test only: chipped tub, about five feet long.');
  await cont.click();
  await page.waitForTimeout(300);
  check('quote: step 2 appears', await page.locator('input[name="name"]').isVisible());
  await page.locator('button', { hasText: /^Back$/ }).click();
  await page.waitForTimeout(200);
  check('quote: Back keeps what was typed', (await page.inputValue('textarea[name="description"]')).startsWith('Test only'));
  await cont.click();
  await page.waitForTimeout(300);
  await page.fill('input[name="name"]', 'Test Person');
  await page.fill('input[name="phone"]', '423-555-0100');
  await page.fill('input[name="email"]', 'test@example.com');
  await page.fill('input[name="city"]', 'Johnson City');
  check('quote: two steps, the second sends', (await page.locator('.stepper-head').textContent()).includes('Step 2 of 2'));
  await axe(page, 'quote step 2');
  await page.locator('input[name="contact"]').first().check();
  const posted = page.waitForResponse((r) => r.url().endsWith('/api/submit-quote'), { timeout: 10000 });
  await page.locator('button[type="submit"]', { hasText: 'Send my request' }).click();
  const res = await posted.catch(() => null);
  check('quote: the form posts to /api/submit-quote', res?.status() === 200, `status ${res?.status()}`);
  await page.waitForSelector('[role="status"]', { timeout: 5000 }).catch(() => null);
  const done = (await page.locator('[role="status"]').first().textContent().catch(() => '')) || '';
  check('quote: the thank-you panel shows', /Thanks, Test/.test(done), done.trim().slice(0, 60));
  await axe(page, 'quote after sending');
  await page.reload({ waitUntil: 'networkidle' });
  check('quote: once sent, nothing typed is kept', (await page.inputValue('textarea[name="description"]')) === '');
  check('no script errors (quote)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- quote draft, kept for the tab
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const service = page.locator('select[name="service"]');
  await service.selectOption((await service.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean)))[1]);
  await page.fill('textarea[name="description"]', 'Test only: keep this draft.');
  const kept = 'We kept what you typed earlier.';
  await page.locator('main a[href="/before-you-book"]').first().click();
  await page.waitForURL(/before-you-book/);
  // Wait for the page itself: until its code arrives the quote form is still on screen.
  await page.waitForSelector('h1:has-text("before you book")', { timeout: 10000 });
  await page.goBack();
  await page.waitForURL(/\/quote$/);
  await page.waitForSelector(`text=${kept}`, { timeout: 5000 }).catch(() => null);
  check('quote draft: the description survives a look at another page', (await page.inputValue('textarea[name="description"]')) === 'Test only: keep this draft.');
  check('quote draft: so does the service', (await service.inputValue()) !== '');
  check('quote draft: the form says it kept them', (await page.locator(`text=${kept}`).count()) === 1);
  await axe(page, 'quote with a kept draft');
  await page.reload({ waitUntil: 'networkidle' });
  check('quote draft: kept through a reload (a phone dropping the tab)', (await page.inputValue('textarea[name="description"]')) === 'Test only: keep this draft.');
  await page.locator('button', { hasText: 'Start over' }).click();
  await page.waitForTimeout(200);
  check('quote draft: Start over empties the form', (await page.inputValue('textarea[name="description"]')) === '' && (await page.locator(`text=${kept}`).count()) === 0);
  await page.reload({ waitUntil: 'networkidle' });
  check('quote draft: nothing comes back after Start over', (await page.inputValue('textarea[name="description"]')) === '');
  check('no script errors (quote draft)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- quote photos (stub API)
// Only when the build shows the photo field (VITE_QUOTE_PHOTOS=on). PHOTOS is a
// comma list of local JPEG paths; the first should be a full-size phone photo.
// PHOTOS_EXPECT says what the stub's photos endpoint will do: "sent" (default,
// STUB_PHOTOS unset) or "not-sent" (STUB_PHOTOS=fail or slow).
if (process.env.PHOTOS) {
  const files = process.env.PHOTOS.split(',');
  const expect = process.env.PHOTOS_EXPECT || 'sent';
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  const input = page.locator('input[type="file"]');
  if ((await input.count()) === 0) {
    check('quote photos: the field is on in this build', false, 'build with VITE_QUOTE_PHOTOS=on');
  } else {
    // An iPhone HEIC picked in Chrome can't be decoded: it must say so plainly, not vanish.
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(64)]);
    await input.setInputFiles({ name: 'IMG_0412.HEIC', mimeType: 'image/heic', buffer: heic });
    await page.waitForFunction(() => /HEIC/.test(document.querySelector('[id$="photos-note"]')?.textContent || ''), null, { timeout: 8000 }).catch(() => {});
    const heicNote = (await page.locator('[id$="photos-note"]').textContent()) || '';
    check('quote photos: a HEIC photo gets a plain message', /HEIC format/.test(heicNote) && (await page.locator('.photo-list img').count()) === 0, heicNote.trim().slice(0, 90));
    await input.setInputFiles(files);
    await page.waitForFunction((n) => document.querySelectorAll('.photo-list img').length === n, files.length, { timeout: 15000 }).catch(() => {});
    const shown = await page.locator('.photo-list img').count();
    check('quote photos: each picked photo shows a preview', shown === files.length, `${shown} of ${files.length}`);
    check('quote photos: the field says how many', /of 4 photos added/.test(await page.locator('[id$="photos-note"]').textContent()));
    await axe(page, 'quote step 1 with photos');
    await page.locator('.photo-remove').last().click();
    check('quote photos: Remove takes one away', (await page.locator('.photo-list img').count()) === files.length - 1);
    check('quote photos: focus stays in the photo field', /input/.test((await focused(page)).split('|')[0]), await focused(page));
    const service = page.locator('select[name="service"]');
    await service.selectOption((await service.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean)))[0]);
    await page.fill('textarea[name="description"]', 'Test only: photo check.');
    const cont = page.locator('button', { hasText: /^Continue$/ });
    await cont.click();
    await page.fill('input[name="name"]', 'Test Person');
    await page.fill('input[name="phone"]', '423-555-0100');
    await page.fill('input[name="city"]', 'Johnson City');
    const row = await page.locator('dt', { hasText: 'Photos' }).count();
    check('quote photos: the summary lists the photos', row === 1);
    // The server quietly drops forms sent within 2.5 s of appearing (a bot check);
    // with two steps a script can get there sooner, a person can't.
    await page.waitForTimeout(2600);
    // Held back 1.5 s in the browser, so the button's sending label can be read.
    await page.route('**/api/submit-quote', async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
    const reqP = page.waitForRequest((r) => r.url().endsWith('/api/submit-quote'));
    const resP = page.waitForResponse((r) => r.url().endsWith('/api/submit-quote'), { timeout: 20000 });
    await page.locator('button[type="submit"]').click();
    await page.waitForTimeout(400);
    const sendingLabel = ((await page.locator('button[type="submit"]').textContent().catch(() => '')) || '').trim();
    check('quote photos: while sending, the button says it is sending the photos', sendingLabel === 'Sending your photos…', sendingLabel);
    const req = await reqP;
    const res = await resP.catch(() => null);
    const raw = req.postData() || '';
    const sent = JSON.parse(raw);
    const bytes = sent.photos.map((p) => Math.round(p.data.length * 0.75));
    check('quote photos: the request carries the photos', sent.photos.length === files.length - 1, `${sent.photos.length} photos, ${bytes.map((b) => Math.round(b / 1024) + ' KB').join(', ')}`);
    check('quote photos: every photo was shrunk under 650 KB', bytes.every((b) => b <= 650_000));
    check('quote photos: the whole request is under 4 MB', raw.length < 4_000_000, `${Math.round(raw.length / 1024)} KB`);
    const json = res ? await res.json() : null;
    check(`quote photos: the server reports the photos ${expect}`, json?.photos === expect, JSON.stringify(json));
    await page.waitForSelector('[role="status"]', { timeout: 5000 }).catch(() => null);
    const done = (await page.locator('[role="status"]').first().textContent().catch(() => '')) || '';
    check(
      'quote photos: the thank-you says honestly what happened to the photos',
      expect === 'sent' ? /photos came with it/.test(done) : /photos didn.t come through/.test(done),
      done.trim().slice(0, 120),
    );
  }
  check('no script errors (quote photos)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- quote photos added just before Send
// Both steps filled, back to the first, photos added, then Continue and Send at once,
// while the photos may still be being prepared: they go with the request, or the page
// says they didn't make it. Never a "thank you" that quietly leaves them out.
if (process.env.PHOTOS) {
  const files = process.env.PHOTOS.split(',').slice(0, 3);
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' });
  if ((await page.locator('input[type="file"]').count()) > 0) {
    const service = page.locator('select[name="service"]');
    await service.selectOption((await service.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean)))[0]);
    await page.fill('textarea[name="description"]', 'Test only: photos added just before sending.');
    await page.locator('button', { hasText: /^Continue$/ }).click();
    await page.fill('input[name="name"]', 'Test Person');
    await page.fill('input[name="phone"]', '423-555-0100');
    await page.fill('input[name="city"]', 'Johnson City');
    await page.waitForTimeout(2600); // the server's check for forms sent within 2.5 s
    await page.locator('button', { hasText: /^Back$/ }).click();
    const reqP = page.waitForRequest((r) => r.url().endsWith('/api/submit-quote'), { timeout: 30000 });
    const resP = page.waitForResponse((r) => r.url().endsWith('/api/submit-quote'), { timeout: 30000 });
    await page.locator('input[type="file"]').setInputFiles(files);
    const ready = await page.locator('.photo-list img').count();
    await page.locator('button', { hasText: /^Continue$/ }).click();
    await page.locator('button[type="submit"]').click();
    const req = await reqP.catch(() => null);
    const res = await resP.catch(() => null);
    const carried = req ? (JSON.parse(req.postData() || '{}').photos || []).length : -1;
    await page.waitForSelector('[role="status"]', { timeout: 10000 }).catch(() => null);
    const done = ((await page.locator('[role="status"]').first().textContent().catch(() => '')) || '').trim();
    check(
      "quote photos added just before Send: they go with the request, or the page says they didn't",
      res?.status() === 200 && (carried === files.length ? /photos came with it/.test(done) : /photos didn.t come through/.test(done)),
      `${ready} of ${files.length} ready when Continue was pressed, ${carried} sent: "${done.slice(0, 70)}"`,
    );
  }
  check('no script errors (photos just before Send)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------- review form (stub API)
{
  const { ctx, page, errors } = await newPage();
  await page.goto(`${BASE}/leave-review`, { waitUntil: 'networkidle' });
  const submit = page.locator('form button[type="submit"]');
  await submit.click();
  await page.waitForTimeout(300);
  check('review: empty form shows an error summary', await page.locator('[role="alert"]').count() > 0);
  await axe(page, 'review form with errors');
  await page.fill('input[name="customer_name"]', 'Test Person');
  await page.locator('input[name="rating"][value="5"]').focus();
  await page.keyboard.press('Space');
  check('review: a star rating can be picked from the keyboard', await page.locator('input[name="rating"][value="5"]').isChecked());
  await page.fill('textarea[name="text"]', 'Test only: this review was sent to the local stub, not to the site.');
  await page.fill('input[name="email"]', 'test@example.com');
  const sel = page.locator('select[name="project_type"]');
  const opts = await sel.locator('option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  if (opts.length) await sel.selectOption(opts[0]);
  const posted = page.waitForResponse((r) => r.url().endsWith('/api/submit-review'), { timeout: 10000 });
  await submit.click();
  const res = await posted.catch(() => null);
  check('review: the form posts to /api/submit-review', res?.status() === 200 || res?.status() === 201, `status ${res?.status()}`);
  await page.waitForSelector('[role="status"]', { timeout: 5000 }).catch(() => null);
  const done = (await page.locator('[role="status"]').first().textContent().catch(() => '')) || '';
  check('review: the thank-you message shows', done.trim().length > 0, done.trim().slice(0, 60));
  check('no script errors (review)', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length} checks, ${failed.length} failed.`);
process.exit(failed.length ? 1 : 0);
