// Full-page screenshots of every route: the live site against the redesign, at 390 and 1440.
//
//   node docs/review/capture-shots.mjs
//
// The redesign is read from the local build (`node scripts/serve-dist.mjs` on port 3000).
// The live site is loaded read-only: one cold page load per route and width, nothing typed or clicked.
// Reduced motion is on so scroll-driven reveals show their finished state in a full-page capture.
// Nothing is scrolled: scrolling flips scroll-dependent header states, and a fixed header then
// lands mid-page in a full-page capture. Lazy images are switched to eager instead.
//
// Playwright is not a dependency of this repo. Point PLAYWRIGHT at any install:
//   PLAYWRIGHT=file:///C:/path/to/node_modules/playwright/index.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const LIVE = 'https://allsurfacefix.com';
const NEXT = process.env.REDESIGN_URL ?? 'http://localhost:3000';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'media', 'shots');
mkdirSync(OUT, { recursive: true });

// The live /contact page now redirects to /about#contact, so the two are paired.
export const PAIRS = [
  { id: 'home', live: '/', next: '/' },
  { id: 'services', live: '/services', next: '/services' },
  { id: 'gallery', live: '/gallery', next: '/gallery' },
  { id: 'reviews', live: '/reviews', next: '/reviews' },
  { id: 'quote', live: '/quote', next: '/quote' },
  { id: 'leave-review', live: '/leave-review', next: '/leave-review' },
  { id: 'about', live: '/contact', next: '/about' },
  { id: 'service-area', live: null, next: '/service-area' },
];
const WIDTHS = {
  390: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  1440: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const ONLY = process.env.ONLY?.split(',');
const jobs = [];
for (const p of PAIRS) {
  for (const w of Object.keys(WIDTHS)) {
    if (p.live) jobs.push({ id: p.id, site: 'live', url: LIVE + p.live, w });
    jobs.push({ id: p.id, site: 'new', url: NEXT + p.next, w });
  }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function shoot(job) {
  const ctx = await browser.newContext({ ...WIDTHS[job.w], reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  try {
    await page.goto(job.url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.waitForLoadState('load'));
    // The redesign's header is sticky, so a scroll-through is safe there and lets the gallery's
    // lazy photos load the way they do for a visitor. The live site is never scrolled.
    if (job.site === 'new') {
      await page.evaluate(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await wait(200); }
        scrollTo(0, 0);
      });
    }
    await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const i of document.images) i.loading = 'eager';
      const pending = [...document.images].filter((i) => !i.complete);
      await Promise.race([
        Promise.all(pending.map((i) => new Promise((r) => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); }))),
        wait(12000),
      ]);
      await document.fonts?.ready;
    });
    await page.waitForTimeout(600);
    const file = join(OUT, `${job.id}-${job.site}-${job.w}.jpg`);
    // The first screen exactly as a visitor sees it (fixed bars included) is the card thumbnail.
    const first = file.replace(/\.jpg$/, '.first.jpg');
    await page.screenshot({ path: first, type: 'jpeg', quality: 80 });
    const thumb = file.replace(/\.jpg$/, '.thumb.jpg');
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', first, '-vf', job.w === '390' ? 'scale=360:-2' : 'scale=640:-2', '-q:v', '4', thumb]);
    rmSync(first);
    // Bars fixed to the bottom of the screen would sit over content one screen down in a
    // full-page capture; move them to the end of the page instead.
    await page.evaluate(() => {
      const h = document.documentElement.scrollHeight;
      for (const el of document.body.querySelectorAll('*')) {
        if (getComputedStyle(el).position !== 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.height === 0 || r.top < innerHeight / 2 || r.bottom < innerHeight - 4) continue;
        el.style.position = 'absolute';
        el.style.top = `${h - r.height}px`;
        el.style.bottom = 'auto';
      }
    });
    await page.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 72 });
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    console.log(`${job.site.padEnd(4)} ${job.w.padEnd(4)} ${job.id.padEnd(13)} ${size.join('x')} ${page.url().replace(/^https?:\/\/[^/]+/, '')}`);
  } finally {
    await ctx.close();
  }
}

// Three at a time. ONLY=gallery-new re-shoots a subset.
const queue = jobs.filter((j) => !ONLY || ONLY.includes(`${j.id}-${j.site}`));
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await shoot(queue.shift()); }));
await browser.close();
