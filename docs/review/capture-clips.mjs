// Short muted clips of the redesign's signature moments, recorded at phone size from the local build.
//
//   node scripts/serve-dist.mjs --api=stub     (port 3000; the quote form posts to the local stub only)
//   node docs/review/capture-clips.mjs
//
// Frames come from Chrome's screencast with their real timestamps and are encoded to H.264 MP4
// (plays on iPhone and Android) with ffmpeg. A translucent dot marks where the "finger" is.
// Playwright is not a dependency of this repo: PLAYWRIGHT=file:///…/node_modules/playwright/index.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.REDESIGN_URL ?? 'http://localhost:3000';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'media', 'clips');
mkdirSync(OUT, { recursive: true });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const pause = (page, ms) => page.waitForTimeout(ms);
const ONLY = process.env.ONLY?.split(',');
const want = (name) => !ONLY || ONLY.includes(name);

// A dot that follows the pointer, so taps and drags read in the video. Set through CSSOM, which the CSP allows.
async function addFinger(page) {
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.id = 'rv-finger';
    Object.assign(d.style, {
      position: 'fixed', left: '0', top: '0', width: '38px', height: '38px', margin: '-19px 0 0 -19px',
      borderRadius: '50%', background: 'rgba(20,20,20,.28)', border: '2px solid rgba(255,255,255,.9)',
      boxShadow: '0 1px 6px rgba(0,0,0,.35)', pointerEvents: 'none', zIndex: '2147483647', opacity: '0',
      transition: 'opacity .15s, transform .12s',
    });
    document.documentElement.append(d);
    const at = (e) => { d.style.left = `${e.clientX}px`; d.style.top = `${e.clientY}px`; };
    addEventListener('mousemove', (e) => { at(e); d.style.opacity = '1'; }, true);
    addEventListener('mousedown', (e) => { at(e); d.style.opacity = '1'; d.style.transform = 'scale(.8)'; }, true);
    addEventListener('mouseup', () => { d.style.transform = 'scale(1)'; }, true);
  });
}

async function drag(page, box, fractions, msPerLeg = 700) {
  const y = box.y + box.height * 0.55;
  const xAt = (f) => box.x + box.width * f;
  await page.mouse.move(xAt(fractions[0]), y);
  await page.mouse.down();
  for (let i = 1; i < fractions.length; i++) {
    const from = fractions[i - 1], to = fractions[i];
    const steps = Math.max(12, Math.round(msPerLeg / 16));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      await page.mouse.move(xAt(from + (to - from) * e), y);
      await pause(page, 16);
    }
    await pause(page, 250);
  }
  await page.mouse.up();
}

async function smoothScroll(page, to, ms) {
  await page.evaluate(([to, ms]) => new Promise((done) => {
    const from = scrollY, t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      scrollTo(0, from + (to - from) * e);
      if (t < 1) requestAnimationFrame(tick); else done();
    };
    requestAnimationFrame(tick);
  }), [to, ms]);
}

async function record(name, { setup, run }) {
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await setup(page);
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
  await pause(page, 400);
  await run(page);
  await pause(page, 900);
  await cdp.send('Page.stopScreencast');
  await ctx.close();

  const dir = mkdtempSync(join(tmpdir(), `clip-${name}-`));
  const lines = ['ffconcat version 1.0'];
  frames.forEach((f, i) => {
    const file = join(dir, `${String(i).padStart(5, '0')}.jpg`).replaceAll('\\', '/');
    writeFileSync(file, Buffer.from(f.data, 'base64'));
    const next = frames[i + 1]?.t ?? f.t + 0.8;
    lines.push(`file '${file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  lines.push(`file '${join(dir, `${String(frames.length - 1).padStart(5, '0')}.jpg`).replaceAll('\\', '/')}'`);
  writeFileSync(join(dir, 'list.ffconcat'), lines.join('\n'));
  const mp4 = join(OUT, `${name}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(dir, 'list.ffconcat'),
    '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26',
    '-movflags', '+faststart', '-an', mp4]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-frames:v', '1', '-q:v', '4', join(OUT, `${name}.poster.jpg`)]);
  rmSync(dir, { recursive: true, force: true });
  const seconds = frames.length ? (frames.at(-1).t - frames[0].t + 0.8).toFixed(1) : 0;
  console.log(`${name}: ${frames.length} frames, ${seconds}s`);
}

// 1. Before/after slider on the home hero: scrolled into view, its one-time hint, then a drag both ways.
//    (The range input is visually hidden; the drag goes to the photo frame, as a finger would.)
if (want('slider')) await record('slider', {
  setup: async (page) => { await page.goto(`${BASE}/`, { waitUntil: 'networkidle' }); await addFinger(page); },
  run: async (page) => {
    await pause(page, 500);
    const target = await page.evaluate(() => {
      const r = document.querySelector('.ba-frame').getBoundingClientRect();
      return r.top + scrollY - (innerHeight - r.height) / 2 + 30;
    });
    await smoothScroll(page, target, 1300);
    await pause(page, 2600);
    const box = await page.locator('.ba-frame').first().boundingBox();
    await drag(page, box, [0.5, 0.12, 0.88, 0.5], 900);
  },
});

// 2. The process steps drawing themselves as the page scrolls.
if (want('steps')) await record('steps', {
  setup: async (page) => {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    const top = await page.evaluate(() => document.querySelector('.process').getBoundingClientRect().top + scrollY);
    await page.evaluate((y) => scrollTo(0, y), Math.max(0, top - 844 * 0.95));
    await pause(page, 700);
  },
  run: async (page) => {
    const end = await page.evaluate(() => {
      const r = document.querySelector('.process').getBoundingClientRect();
      return r.bottom + scrollY - innerHeight * 0.55;
    });
    await smoothScroll(page, end, 5200);
  },
});

// 3. The stepped quote form, sent to the local stub (nothing leaves the machine).
if (want('quote')) await record('quote', {
  setup: async (page) => { await page.goto(`${BASE}/quote`, { waitUntil: 'networkidle' }); await addFinger(page); },
  run: async (page) => {
    const type = async (sel, text) => { await page.locator(sel).click(); await page.keyboard.type(text, { delay: 28 }); await pause(page, 250); };
    await page.locator('select[name=service]').click();
    await page.locator('select[name=service]').selectOption({ index: 1 });
    await pause(page, 500);
    await type('textarea[name=description]', 'Tub has chips near the drain and the finish has gone dull.');
    await page.getByRole('button', { name: 'Continue' }).click();
    await pause(page, 1000);
    await type('input[name=name]', 'Sample Customer');
    await type('input[name=phone]', '423-555-0142');
    await type('input[name=city]', 'Kingsport');
    await page.getByRole('button', { name: 'Continue' }).click();
    await pause(page, 1000);
    await page.locator('label.choice', { hasText: 'Text message' }).click();
    await pause(page, 600);
    await page.getByRole('button', { name: 'Send my request' }).click();
    await page.locator('.ok-panel').waitFor({ timeout: 10000 });
    await pause(page, 1800);
  },
});

// 4. A gallery photo morphing into the lightbox, a compare drag, and the morph back.
if (want('lightbox')) await record('lightbox', {
  setup: async (page) => {
    await page.goto(`${BASE}/gallery`, { waitUntil: 'networkidle' });
    const btn = page.locator('button[aria-label^="Compare before and after"]').first();
    await btn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await pause(page, 700);
    await addFinger(page);
  },
  run: async (page) => {
    await page.locator('button[aria-label^="Compare before and after"]').first().click();
    // A modal dialog draws above everything, so the finger dot moves inside it while it is open.
    await page.evaluate(() => document.querySelector('dialog[open]')?.append(document.getElementById('rv-finger')));
    await pause(page, 1300);
    const box = await page.locator('dialog[open] .ba-frame').boundingBox();
    await drag(page, box, [0.5, 0.2, 0.8, 0.5], 700);
    await pause(page, 500);
    await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).first().click();
    await page.evaluate(() => document.documentElement.append(document.getElementById('rv-finger')));
    await pause(page, 1300);
  },
});

await browser.close();
