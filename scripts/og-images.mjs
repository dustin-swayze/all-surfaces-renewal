// Share images (1200×630) for each page, in the site's own style: paper ground with the tile grid,
// the page's real <h1> with its amber-underlined phrase, and one of the owner's jobs as a
// before/after split. Written to public/images/og/<page>.jpg and committed.
//
//   PLAYWRIGHT=file:///…/node_modules/playwright/index.mjs node scripts/og-images.mjs [--only=quote,home]
//
// Not part of `npm run build`: rasterising needs a browser or an image library, and neither is a
// dependency of this repo. Re-run it when a headline changes. docs/seo-audit-2026-12.md has the
// plan for moving it into the build.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const out = join(pub, 'images', 'og');
mkdirSync(out, { recursive: true });

// The phone number as the site shows it (src/data/site.ts).
const phone = readFileSync(join(root, 'src', 'data', 'site.ts'), 'utf8').match(/\(\d{3}\) \d{3}-\d{4}/)?.[0];
if (!phone) throw new Error('phone number not found in src/data/site.ts');

// Each page's <h1> as it appears on the site: [before, underlined phrase, after]. Jobs: clean pairs only,
// no words or scribbles on the photos and no view into the customer's rooms (as src/data/services.ts).
const CARDS = [
  { id: 'home', h1: ['Your tub, tile and counters, ', 'refinished in place', '. Not torn out.'], job: 'bathtub-01' },
  { id: 'services', h1: ['Repair and refinishing, ', 'in your home', ''], job: 'countertop-01' },
  { id: 'before-you-book', h1: ['Straight answers ', 'before you book', ''], photo: 'showcase-04-gray-sink' },
  { id: 'gallery', h1: ['Before and after, ', 'our own jobs', ''], job: 'bathtub-01' },
  { id: 'about', h1: ['A local refinishing trade, ', '11 years', ' in'], photo: 'showcase-03-clawfoot-red' },
  { id: 'service-area', h1: ['Serving ', 'the Tri-Cities', ' and the surrounding areas'], job: 'bathroom-02' },
  { id: 'reviews', h1: ['What customers ', 'say', ''], job: 'bathroom-02' },
  { id: 'quote', h1: ['Request a ', 'quote', ''], job: 'sink-01' },
  { id: 'leave-review', h1: ['Tell us ', 'how we did', ''], job: 'countertop-01' },
];

const dataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const photo = (name) => dataUri(join(pub, 'images', 'gallery', 'opt', `${name}-800.webp`), 'image/webp');
const logo = dataUri(join(pub, 'images', 'logo-360.webp'), 'image/webp');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function html(card) {
  const text = card.h1.join('');
  const size = text.length <= 24 ? 76 : text.length <= 44 ? 64 : 54;
  const media = card.job
    ? `<img src="${photo(`${card.job}-after`)}" alt=""><img class="before" src="${photo(`${card.job}-before`)}" alt="">
       <i class="divider"></i><i class="knob">‹ ›</i><b class="label b">Before</b><b class="label a">After</b>`
    : `<img src="${photo(card.photo)}" alt="">`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;position:relative;background:#faf8f4;color:#18222e;
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(30,58,95,.06) 1px,transparent 1px),
  linear-gradient(90deg,rgba(30,58,95,.06) 1px,transparent 1px);background-size:56px 56px}
.left{position:absolute;left:72px;top:60px;bottom:58px;width:576px;display:flex;flex-direction:column}
.logo{width:132px;height:auto;align-self:flex-start}
.eyebrow{margin-top:36px;font-size:17px;font-weight:600;letter-spacing:.12em;color:#46515e}
h1{margin-top:16px;font:600 ${size}px/1.08 "Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;color:#18222e}
h1 u{text-decoration-color:#d97706;text-decoration-thickness:${Math.round(size / 12)}px;text-underline-offset:${Math.round(size / 6)}px;text-decoration-skip-ink:none}
.foot{margin-top:auto;display:flex;gap:28px;align-items:baseline;font-size:26px;font-weight:700;color:#1e3a5f}
.foot span{font-weight:500;color:#46515e}
.media{position:absolute;right:90px;top:70px;width:410px;height:476px}
.back{position:absolute;left:20px;top:20px;right:-20px;bottom:-20px;background:#1e3a5f}
.frame{position:absolute;inset:0;overflow:hidden;border-radius:4px;background:#e9e4da;box-shadow:0 10px 30px rgba(24,34,46,.18)}
.frame img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.frame .before{clip-path:inset(0 50% 0 0)}
.divider{position:absolute;top:0;bottom:0;left:50%;width:3px;margin-left:-1.5px;background:#fff}
.knob{position:absolute;left:50%;top:50%;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;background:#fff;
  box-shadow:0 2px 10px rgba(0,0,0,.25);display:grid;place-items:center;font:700 22px/1 system-ui;font-style:normal;color:#1e3a5f}
.label{position:absolute;top:14px;padding:5px 11px;background:#fff;border-radius:3px;font-size:17px;font-weight:600}
.b{left:14px}.a{right:14px}
</style></head><body><div class="grid"></div>
<div class="left">
  <img class="logo" src="${logo}" alt="">
  <p class="eyebrow">JOHNSON CITY · KINGSPORT · BRISTOL</p>
  <h1>${esc(card.h1[0])}<u>${esc(card.h1[1])}</u>${esc(card.h1[2])}</h1>
  <p class="foot">allsurfacefix.com <span>${phone}</span></p>
</div>
<div class="media"><div class="back"></div><div class="frame">${media}</div></div>
</body></html>`;
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
for (const card of CARDS.filter((c) => !only || only.includes(c.id))) {
  await page.setContent(html(card), { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const file = join(out, `${card.id}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
  const overflow = await page.evaluate(() => {
    const left = document.querySelector('.left');
    return left.scrollHeight > left.clientHeight + 1;
  });
  console.log(`${card.id}.jpg${overflow ? '  WARNING: the headline overflows' : ''}`);
}
await browser.close();
