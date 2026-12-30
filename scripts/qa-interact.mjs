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
  check('share: with no share sheet, the job link is copied', /Link copied/.test(note) && clip === `${BASE}/gallery?job=${farJob}`, `${note} | ${clip}`);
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
    const reqP = page.waitForRequest((r) => r.url().endsWith('/api/submit-quote'));
    const resP = page.waitForResponse((r) => r.url().endsWith('/api/submit-quote'), { timeout: 15000 });
    await page.locator('button[type="submit"]').click();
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
