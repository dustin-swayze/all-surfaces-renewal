// QA sweep: every route at six widths. Reports console errors, CSP violations, failed requests,
// sideways overflow, broken images, heading and link problems, link arrows split from their words,
// "Tri-Cities" split across lines, and axe violations; can save screenshots.
//
//   PORT=3000 node scripts/serve-dist.mjs --api=stub
//   PLAYWRIGHT=file:///…/node_modules/playwright/index.mjs AXE=C:/…/node_modules/axe-core/axe.min.js \
//     node scripts/qa-sweep.mjs [--base=http://localhost:3000] [--routes=/,/gallery] [--shots] [--label=local]
//
// Read-only: it loads and scrolls pages and never submits a form, so it is safe on the live site.
// Results go to docs/review/media/qa/<label>/ (git-ignored): report.json, plus shots/ with --shots.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? fallback;
const flag = (name) => process.argv.includes(`--${name}`);
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = arg('base', 'http://localhost:3000').replace(/\/$/, '');
const LABEL = arg('label', BASE.includes('localhost') ? 'local' : 'live');
const ROUTES = arg('routes', '/,/services,/before-you-book,/gallery,/about,/service-area,/reviews,/quote,/leave-review,/no-such-page').split(',');
const SHOTS = flag('shots');
const out = join(root, 'docs', 'review', 'media', 'qa', LABEL);
mkdirSync(join(out, 'shots'), { recursive: true });

// Width, height, pixel ratio, phone-like. 430 is the widest phones, where a line can end in a new place.
const SIZES = [[360, 780, 2, true], [390, 844, 2, true], [430, 932, 2, true], [768, 1024, 1, true], [1024, 768, 1, false], [1440, 900, 1, false]];
const AXE_AT = new Set([390, 1440]);
const PHONE = '14238637041';
const EMAIL = 'allsurfacesrenewal@gmail.com';

const slug = (p) => (p === '/' ? 'home' : p.replace(/^\//, '').replace(/[^\w-]+/g, '-'));

/**
 * In the page: text that must not wrap apart. A link's trailing arrow must sit right after its
 * last word, on the same line (not alone on the next line, not off at the right edge), and
 * "Tri-Cities" must not break after its hyphen.
 */
const wrapFacts = () => {
  const arrows = [];
  for (const el of document.querySelectorAll('a, button')) {
    const arr = [...el.querySelectorAll('span')].find((s) => s.textContent.trim() === '→' && !s.querySelector('span'));
    const ar = arr?.getBoundingClientRect();
    if (!ar?.width) continue;
    let last = null; // the last character before the arrow
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (arr.contains(n)) break;
      for (let i = n.textContent.length - 1; i >= 0; i--) {
        if (!/[\s\u00a0]/.test(n.textContent[i])) {
          last = [n, i];
          break;
        }
      }
    }
    if (!last) continue;
    const r = document.createRange();
    r.setStart(last[0], last[1]);
    r.setEnd(last[0], last[1] + 1);
    const cr = r.getBoundingClientRect();
    const overlap = Math.min(cr.bottom, ar.bottom) - Math.max(cr.top, ar.top);
    const gap = Math.round(ar.left - cr.right);
    if (overlap < 0.5 * Math.min(cr.height, ar.height) || gap < -2 || gap > 20) {
      arrows.push(`"${el.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)}": ${overlap > 0 ? `${gap}px after the words` : 'on a line of its own'}`);
    }
  }
  const names = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (let i = n.textContent.indexOf('Tri-Cities'); i >= 0; i = n.textContent.indexOf('Tri-Cities', i + 1)) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + 'Tri-Cities'.length);
      const rects = [...r.getClientRects()].filter((x) => x.width > 0);
      if (rects.length > 1 && Math.abs(rects[0].top - rects.at(-1).top) > 2) names.push(`"${n.parentElement.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)}"`);
    }
  }
  return { arrows, names };
};
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];
const links = new Map(); // href -> Set of pages it appears on

for (const [w, h, dpr, mobile] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: mobile && w < 700, hasTouch: mobile });
  // axe goes in as an init script: the site's CSP (rightly) blocks injected script tags.
  if (process.env.AXE && AXE_AT.has(w)) await ctx.addInitScript({ path: process.env.AXE });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI || 'inline'}`));
  });
  for (const route of ROUTES) {
    const page = await ctx.newPage();
    const issues = [];
    // The not-found page answers 404 on purpose; Chrome repeats that in the console.
    const expected404 = (m) => route.includes('no-such') && /status of 404/.test(m.text()) && m.location()?.url === BASE + route;
    page.on('console', (m) => { if (m.type() === 'error' && !expected404(m)) issues.push(`console: ${m.text().slice(0, 200)}`); });
    page.on('pageerror', (e) => issues.push(`script error: ${String(e).slice(0, 200)}`));
    page.on('requestfailed', (r) => issues.push(`request failed: ${r.url().slice(0, 140)} (${r.failure()?.errorText})`));
    page.on('response', (r) => {
      const isDoc = r.request().resourceType() === 'document';
      if (r.status() >= 400 && !(isDoc && route.includes('no-such'))) issues.push(`HTTP ${r.status()}: ${r.url().slice(0, 140)}`);
    });
    const res = await page.goto(BASE + route, { waitUntil: 'load' }).catch((e) => { issues.push(`load failed: ${e.message}`); return null; });
    await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    // Scroll through so lazy images load, then back to the top. Instantly: the site scrolls
    // smoothly (html { scroll-behavior: smooth }), and smooth 90 ms steps never reach the lower
    // photos, which then count as "never finished loading".
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += Math.round(innerHeight * 0.8)) {
        scrollTo({ top: y, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 90));
      }
      scrollTo({ top: 0, behavior: 'instant' });
    });
    // "networkidle" fired once already, so waiting for it again returns at once: wait for the photos.
    await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(250);
    const facts = await page.evaluate(() => {
      const de = document.documentElement;
      const cw = de.clientWidth;
      const wide = [];
      if (de.scrollWidth > cw + 1) {
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (r.right > cw + 1 && r.width > 0 && getComputedStyle(el).position !== 'fixed') {
            wide.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''} right=${Math.round(r.right)}`);
            if (wide.length >= 4) break;
          }
        }
      }
      const imgs = [...document.images];
      return {
        title: document.title,
        lang: de.lang,
        h1: document.querySelectorAll('h1').length,
        scrollW: de.scrollWidth,
        clientW: cw,
        wide,
        brokenImages: imgs.filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.currentSrc || i.getAttribute('src')),
        pendingImages: imgs.filter((i) => !i.complete).length,
        noAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
        links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
        emptyLinks: [...document.querySelectorAll('a[href],button')].filter((a) => !(a.textContent.trim() || a.getAttribute('aria-label') || a.querySelector('img[alt]:not([alt=""])'))).length,
        csp: window.__csp,
      };
    });
    if (facts.scrollW > facts.clientW + 1) issues.push(`sideways scroll: ${facts.scrollW} > ${facts.clientW}; ${facts.wide.join('; ')}`);
    for (const src of facts.brokenImages) issues.push(`broken image: ${src.slice(0, 140)}`);
    if (facts.pendingImages) issues.push(`${facts.pendingImages} images never finished loading`);
    if (facts.noAlt) issues.push(`${facts.noAlt} images without alt`);
    if (facts.h1 !== 1) issues.push(`${facts.h1} h1 elements`);
    if (facts.emptyLinks) issues.push(`${facts.emptyLinks} links or buttons with no accessible name`);
    for (const c of facts.csp) issues.push(`CSP: ${c}`);
    // With and without reduced motion: the arrow links' layout once depended on the motion setting.
    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      const wrap = await page.evaluate(wrapFacts);
      for (const a of wrap.arrows) issues.push(`arrow apart from its words (${reducedMotion} motion): ${a}`);
      for (const n of wrap.names) issues.push(`"Tri-Cities" split across two lines: ${n}`);
    }
    await page.emulateMedia({ reducedMotion: null });
    for (const href of facts.links) {
      if (!links.has(href)) links.set(href, new Set());
      links.get(href).add(route);
    }
    let axe = null;
    if (process.env.AXE && AXE_AT.has(w)) {
      axe = await page.evaluate(async () => {
        const r = await window.axe.run(document, { resultTypes: ['violations'] });
        return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, first: v.nodes[0]?.target?.join(' '), summary: v.nodes[0]?.failureSummary?.split('\n')[1]?.trim() }));
      });
      for (const v of axe) issues.push(`axe ${v.impact} ${v.id} x${v.nodes}: ${v.first} (${v.summary ?? ''})`.slice(0, 260));
    }
    if (SHOTS) {
      await page.screenshot({ path: join(out, 'shots', `${slug(route)}-${w}.jpg`), type: 'jpeg', quality: 72 });
      if (w === 390 || w === 1440) await page.screenshot({ path: join(out, 'shots', `${slug(route)}-${w}-full.jpg`), type: 'jpeg', quality: 72, fullPage: true });
    }
    results.push({ route, width: w, status: res?.status() ?? null, title: facts.title, issues: [...new Set(issues)] });
    await page.close();
  }
  await ctx.close();
}
await browser.close();

// Links: internal pages must answer 200 (or a known redirect), anchors must exist, tel/mailto must be right.
const linkIssues = [];
const htmlCache = new Map();
const fetchPage = async (p) => {
  if (!htmlCache.has(p)) {
    try {
      const r = await fetch(BASE + p, { redirect: 'manual' });
      htmlCache.set(p, { status: r.status, location: r.headers.get('location'), html: r.status === 200 ? await r.text() : '' });
    } catch (e) {
      htmlCache.set(p, { status: `fetch failed (${e.cause?.code ?? e.message})`, location: null, html: '' });
    }
  }
  return htmlCache.get(p);
};
for (const [href, pages] of links) {
  const where = [...pages].join(' ');
  if (href.startsWith('tel:')) {
    if (href.replace(/\D/g, '') !== PHONE) linkIssues.push(`${href} on ${where}: not the business number`);
  } else if (href.startsWith('mailto:')) {
    if (href.slice(7).split('?')[0].toLowerCase() !== EMAIL) linkIssues.push(`${href} on ${where}: not the business email`);
  } else if (href.startsWith('/') && !href.startsWith('//')) {
    const [path, hash] = href.split('#');
    const r = await fetchPage(path || '/');
    if (r.status !== 200) linkIssues.push(`${href} on ${where}: HTTP ${r.status}${r.location ? ' -> ' + r.location : ''}`);
    else if (hash && !new RegExp(`id="${hash}"`).test(r.html)) linkIssues.push(`${href} on ${where}: no #${hash} on that page (may be added by script)`);
  } else if (href.startsWith('#')) {
    // same-page anchors are checked by eye in the shots
  } else if (!/^https?:\/\//.test(href)) {
    linkIssues.push(`${href} on ${where}: unusual link`);
  }
}

const report = { base: BASE, when: new Date().toString(), results, links: [...links.keys()].sort(), linkIssues };
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
let n = 0;
for (const r of results) for (const i of r.issues) { n++; console.log(`${r.route} @${r.width}: ${i}`); }
for (const i of linkIssues) { n++; console.log(`link: ${i}`); }
console.log(`\n${results.length} page loads on ${BASE}: ${n} issues. External links: ${report.links.filter((l) => /^https?:/.test(l)).join(', ') || 'none'}`);
